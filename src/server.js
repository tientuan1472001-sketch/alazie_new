import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectAllNews, loadSourcesConfig, decodeHtmlEntities, fetchTikTokOEmbed } from './collector.js';
import { clusterNewsEvents, removeVietnameseAccents } from './clustering.js';
import { analyzeEventClusters, ensureTopicVideoScript, checkOllamaStatus, generateAiScriptForTopic } from './analyst.js';
import { exportTopicsToCsv, pushTopicsToGoogleSheets } from './sheets-sync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(ROOT_DIR, '..');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const HISTORY_DIR = path.join(DATA_DIR, 'history');
const LATEST_BRIEF_PATH = path.join(DATA_DIR, 'latest-daily-brief.json');
const SAMPLE_BRIEF_PATH = path.join(DATA_DIR, 'sample-daily-brief.json');
const SETTINGS_PATH = path.join(DATA_DIR, 'runtime-settings.json');
const SOCIAL_SIGNALS_PATH = path.join(DATA_DIR, 'manual-social-signals.json');
const N8N_WORKFLOW_PATH = path.join(ROOT_DIR, 'n8n', 'ai-news-intelligence-workflow.json');
const APPS_SCRIPT_PATH = path.join(ROOT_DIR, 'google-sheets', 'apps-script-sync.gs');

const PORT = Number(process.env.NEWS_DASHBOARD_PORT || 3200);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(HISTORY_DIR, { recursive: true });

function loadSettings() {
  const defaults = {
    aiProvider: process.env.AI_PROVIDER || 'ollama',
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    ollamaModel: process.env.OLLAMA_MODEL || 'qwen3-vl:4b-instruct',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    geminiModel: 'gemini-2.5-flash',
    openaiModel: 'gpt-4o-mini',
    googleSheetsWebhookUrl: process.env.GOOGLE_SHEETS_WEBHOOK_URL || '',
    autoSyncSheets: false,
    autoScanEnabled: true,
    autoScanHours: [7, 12, 18],
    topN: 10
  };
  if (!fs.existsSync(SETTINGS_PATH)) return defaults;
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8')) };
  } catch {
    return defaults;
  }
}

function saveSettings(patch) {
  const current = loadSettings();
  const next = { ...current, ...patch };
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function maskSettings(s) {
  return {
    aiProvider: s.aiProvider,
    ollamaBaseUrl: s.ollamaBaseUrl || 'http://127.0.0.1:11434',
    ollamaModel: s.ollamaModel || 'qwen3-vl:4b-instruct',
    geminiModel: s.geminiModel,
    openaiModel: s.openaiModel,
    hasGeminiKey: Boolean(s.geminiApiKey),
    hasOpenaiKey: Boolean(s.openaiApiKey),
    googleSheetsWebhookUrl: s.googleSheetsWebhookUrl || '',
    autoSyncSheets: Boolean(s.autoSyncSheets),
    autoScanEnabled: s.autoScanEnabled !== false,
    autoScanHours: Array.isArray(s.autoScanHours) ? s.autoScanHours : [7, 12, 18],
    topN: s.topN || 10
  };
}

function loadManualSignals() {
  if (!fs.existsSync(SOCIAL_SIGNALS_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(SOCIAL_SIGNALS_PATH, 'utf8'));
  } catch {
    return [];
  }
}

function saveManualSignals(signals) {
  fs.writeFileSync(SOCIAL_SIGNALS_PATH, JSON.stringify(signals.slice(0, 30), null, 2), 'utf8');
}

function deepDecodeStrings(val) {
  if (typeof val === 'string') {
    return val.includes('&') ? decodeHtmlEntities(val) : val;
  }
  if (Array.isArray(val)) return val.map(deepDecodeStrings);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = k === 'url' || k === 'imageUrl' ? v : deepDecodeStrings(v);
    }
    return out;
  }
  return val;
}

function loadBrief() {
  let brief = null;
  if (fs.existsSync(LATEST_BRIEF_PATH)) {
    try {
      brief = JSON.parse(fs.readFileSync(LATEST_BRIEF_PATH, 'utf8'));
    } catch {
      // fall through to sample
    }
  }
  if (!brief && fs.existsSync(SAMPLE_BRIEF_PATH)) {
    brief = JSON.parse(fs.readFileSync(SAMPLE_BRIEF_PATH, 'utf8'));
  }
  if (!brief) {
    return {
      generatedAt: new Date().toISOString(),
      mode: 'empty',
      stats: { totalSources: 0, succeededSources: 0, totalRawItems: 0, totalClusters: 0 },
      topTopics: []
    };
  }
  if (Array.isArray(brief.topTopics)) {
    brief.topTopics = brief.topTopics.map((t) => ensureTopicVideoScript(deepDecodeStrings(t)));
  }
  if (Array.isArray(brief.allTopics)) {
    brief.allTopics = brief.allTopics.map((t) => ensureTopicVideoScript(deepDecodeStrings(t)));
  }
  return brief;
}

function findTopicInBrief(brief, id) {
  const fromAll = (brief.allTopics || []).find((t) => t.id === id);
  const fromTop = (brief.topTopics || []).find((t) => t.id === id);
  return { target: fromTop || fromAll, mirror: fromTop && fromAll && fromTop !== fromAll ? fromAll : null };
}

function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function saveBrief(brief) {
  const json = JSON.stringify(brief, null, 2);
  fs.writeFileSync(LATEST_BRIEF_PATH, json, 'utf8');
  // Archive daily snapshot into 100% local database (data/history/YYYY-MM-DD.json)
  const dateKey = brief.dateKey || getLocalDateString();
  fs.writeFileSync(path.join(HISTORY_DIR, `${dateKey}.json`), json, 'utf8');
}

function listHistoryDates() {
  if (!fs.existsSync(HISTORY_DIR)) return [];
  const files = fs.readdirSync(HISTORY_DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse();
  return files.slice(0, 30).map((f) => {
    const date = f.replace('.json', '');
    try {
      const data = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, f), 'utf8'));
      const count = (data.allTopics || data.topTopics || []).length;
      return { date, topicCount: count, generatedAt: data.generatedAt || null };
    } catch {
      return { date, topicCount: 0, generatedAt: null };
    }
  });
}

function loadHistoryBrief(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const p = path.join(HISTORY_DIR, `${dateStr}.json`);
  if (!fs.existsSync(p)) return null;
  const brief = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (Array.isArray(brief.topTopics)) {
    brief.topTopics = brief.topTopics.map((t) => ensureTopicVideoScript(deepDecodeStrings(t)));
  }
  if (Array.isArray(brief.allTopics)) {
    brief.allTopics = brief.allTopics.map((t) => ensureTopicVideoScript(deepDecodeStrings(t)));
  }
  return brief;
}

function computeStats(topTopics, collectionMeta = null, totalClusters = null) {
  const verifiedCount = topTopics.filter((t) => t.verificationCode === 'VERIFIED').length;
  const reportedCount = topTopics.filter((t) => t.verificationCode === 'REPORTED').length;
  const unverifiedCount = topTopics.filter((t) => t.verificationCode === 'UNVERIFIED').length;
  return {
    totalSources: collectionMeta?.totalSources ?? 20,
    succeededSources: collectionMeta?.succeededSources ?? 0,
    failedSources: collectionMeta?.failedSources ?? 0,
    totalRawItems: collectionMeta?.totalRawItems ?? 0,
    totalClusters: totalClusters ?? topTopics.length,
    verifiedCount,
    reportedCount,
    unverifiedCount
  };
}

export async function runFullPipeline(overrides = {}) {
  const settings = loadSettings();
  const manualSignals = loadManualSignals();

  const collection = await collectAllNews({
    extraItems: [...manualSignals, ...(overrides.extraItems || [])],
    lookbackHours: overrides.lookbackHours || 48
  });

  // If offline (0 raw items collected from internet), inform clearly while keeping manual signals or sample
  if (collection.totalRawItems === 0) {
    const fallback = loadBrief();
    return {
      ...fallback,
      lastScanAttemptAt: new Date().toISOString(),
      scanWarning:
        'Không thể kết nối internet để tải RSS mới (0/20 nguồn phản hồi). Đang hiển thị bản tin gần nhất; hãy kiểm tra kết nối mạng hoặc đẩy dữ liệu từ n8n.',
      sourceReport: collection.sourceReport
    };
  }

  const clusters = clusterNewsEvents(collection.items);
  const aiProvider = overrides.aiProvider || settings.aiProvider || 'local';
  const apiKey =
    aiProvider === 'gemini'
      ? settings.geminiApiKey
      : aiProvider === 'openai'
        ? settings.openaiApiKey
        : '';
  const model = aiProvider === 'gemini' ? settings.geminiModel : settings.openaiModel;

  const analysis = await analyzeEventClusters(clusters, {
    aiProvider,
    apiKey,
    model,
    ollamaBaseUrl: settings.ollamaBaseUrl,
    ollamaModel: settings.ollamaModel,
    topN: settings.topN || 10,
    maxClusters: 26
  });

  const brief = {
    dateKey: getLocalDateString(),
    generatedAt: new Date().toISOString(),
    mode: 'live-scan',
    aiProviderUsed: analysis.aiProviderUsed,
    aiErrors: analysis.aiErrors,
    stats: computeStats(analysis.allTopics, collection, clusters.length),
    sourceReport: collection.sourceReport,
    topTopics: analysis.topTopics,
    allTopics: analysis.allTopics,
    allTopicsCount: analysis.allTopics.length
  };

  saveBrief(brief);

  if (settings.autoSyncSheets && settings.googleSheetsWebhookUrl) {
    try {
      brief.sheetsSyncResult = await pushTopicsToGoogleSheets(brief.topTopics, settings.googleSheetsWebhookUrl);
    } catch (err) {
      brief.sheetsSyncError = String(err?.message || err);
    }
  }

  return brief;
}

function createProjectFolderForTopic(topic) {
  const rawSlug = removeVietnameseAccents(topic.topicTitle || 'Chu de moi')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 6)
    .join(' ');

  const folderName = `${rawSlug || 'Tin moi'} - tu lieu dung`;
  const targetDir = path.join(WORKSPACE_ROOT, folderName);
  fs.mkdirSync(targetDir, { recursive: true });

  ensureTopicVideoScript(topic);
  const vs = topic.videoScript || {};
  const scenesMd = (vs.scenes || [])
    .map(
      (s, idx) =>
        `### Cảnh ${idx + 1}: ${s.section} (${s.timecode})\n- **Lời đọc:** ${s.voiceover}\n- **Hình ảnh / B-roll:** ${s.visual}\n- **Chữ nổi (On-screen):** \`${s.onScreenText}\`\n- **Âm thanh / SFX:** ${s.sfx}`
    )
    .join('\n\n');

  const briefMd = `# BRIEF BIÊN TẬP & KỊCH BẢN VIDEO: ${topic.topicTitle}

- **Ngày tạo:** ${new Date().toLocaleString('vi-VN')}
- **Chuyên mục:** ${topic.category}
- **Điểm ưu tiên:** ${topic.priorityScore}/100 (${topic.priorityReason})
- **Trạng thái xác minh:** ${topic.verificationStatus} (${topic.verificationCode})
- **Xu hướng:** ${topic.trendStatus} — ${topic.trendReason}
- **Định dạng đề xuất:** ${topic.recommendedFormat} (${topic.formatReason})
- **Thời lượng dự kiến:** ${vs.estimatedDuration || '45-60 giây'} (~${vs.wordCount || 130} từ) · **Giọng đọc:** ${vs.tone || ''}

---

## ⚠️ RÀO CHẮN BIÊN TẬP (BẮT BUỘC TUÂN THỦ)
> ${topic.editorialGuardrail}

### ✅ Thông tin đã xác nhận
${(topic.verifiedFacts || []).map((f) => `- ${f}`).join('\n')}

### ❓ Thông tin chưa rõ / Chưa xác minh
${(topic.unconfirmedDetails || []).map((u) => `- ${u}`).join('\n')}

---

## 🎙️ LỜI ĐỌC THU ÂM HOÀN CHỈNH (VOICEOVER)

${vs.fullVoiceover || ''}

---

## 🎬 BẢNG PHÂN CẢNH CHI TIẾT (SHOTLIST)

${scenesMd}

---

## 💡 TIÊU ĐỀ & TỪ KHÓA TÌM TƯ LIỆU

**Các phương án tiêu đề:**
${(topic.contentIdea?.titleOptions || []).map((t, i) => `${i + 1}. ${t}`).join('\n')}

**Góc kể chuyện (Story Angle):**
${topic.contentIdea?.storyAngle || ''}

**Từ khóa tìm tư liệu ảnh/video:**
${(topic.contentIdea?.searchKeywords || []).map((k) => `\`${k}\``).join(' · ')}

---

## 📰 NGUỒN DẪN CHỨNG (${topic.evidence?.uniqueOutletCount || 1} nguồn)
${(topic.evidence?.articles || []).map((a) => `- **[${(a.tier || '').toUpperCase()} | ${a.outlet}]** ${a.title} — ${a.url || '(không có link)'}`).join('\n')}
`;

  const briefPath = path.join(targetDir, 'brief-bien-tap.md');
  const scriptPath = path.join(targetDir, 'kich-ban-thu-am.txt');
  fs.writeFileSync(briefPath, briefMd, 'utf8');
  fs.writeFileSync(scriptPath, `${vs.fullVoiceover || ''}\n`, 'utf8');
  return { folderName, targetDir, briefPath, scriptPath };
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function serveStatic(reqPath, res) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = urlObj.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'ai-news-intelligence',
        version: '1.0.0',
        port: PORT,
        now: new Date().toISOString()
      });
    }

    if (req.method === 'GET' && pathname === '/api/brief') {
      const brief = loadBrief();
      const rawSettings = loadSettings();
      const settings = maskSettings(rawSettings);
      const sourcesConfig = loadSourcesConfig();
      const ollama = await checkOllamaStatus(rawSettings.ollamaBaseUrl);
      return sendJson(res, 200, {
        brief,
        settings,
        ollama,
        historyDates: listHistoryDates(),
        sourcesCount: sourcesConfig.sources.filter((s) => s.enabled !== false).length,
        manualSignalsCount: loadManualSignals().length,
        appsScriptCode: fs.existsSync(APPS_SCRIPT_PATH) ? fs.readFileSync(APPS_SCRIPT_PATH, 'utf8') : ''
      });
    }

    if (req.method === 'POST' && pathname === '/api/scan') {
      const body = await readJsonBody(req);
      const brief = await runFullPipeline(body || {});
      return sendJson(res, 200, { ok: true, brief });
    }

    if (req.method === 'POST' && pathname === '/api/tiktok/inspect') {
      const body = await readJsonBody(req);
      if (!body.url) {
        return sendJson(res, 400, { ok: false, error: 'Vui lòng dán đường link video TikTok.' });
      }
      const meta = await fetchTikTokOEmbed(body.url);
      return sendJson(res, 200, { ok: true, meta });
    }

    if (req.method === 'POST' && pathname === '/api/social-signal') {
      const body = await readJsonBody(req);
      let title = String(body.title || '').trim();
      let outlet = String(body.outlet || '').trim();
      let imageUrl = String(body.imageUrl || '').trim();
      let url = String(body.url || '').trim();
      const platform = body.platform || (url && /tiktok\.com/i.test(url) ? 'TikTok' : 'TikTok');

      // If user pasted a TikTok URL without typing a title, auto-fetch via official TikTok oEmbed API!
      if (!title && url && /tiktok\.com/i.test(url)) {
        try {
          const meta = await fetchTikTokOEmbed(url);
          title = meta.title || `Clip TikTok từ kênh ${meta.authorName}`;
          outlet = outlet || `TikTok (${meta.authorName})`;
          imageUrl = imageUrl || meta.thumbnailUrl || '';
          url = meta.url || url;
        } catch {
          // fall through to validation
        }
      }

      if (!title || title.length < 6) {
        return sendJson(res, 400, { ok: false, error: 'Vui lòng nhập tiêu đề/nội dung hoặc dán link video TikTok hợp lệ.' });
      }

      const signal = {
        id: `social-${Date.now().toString(36)}`,
        title,
        description: String(body.description || `Tín hiệu ghi nhận từ ${platform}, cần đối chiếu với báo chí chính thống trước khi khẳng định.`).trim(),
        url,
        imageUrl,
        platform,
        outlet: outlet || `${platform} (Tín hiệu MXH)`,
        tier: 'tier3',
        categoryHint: body.categoryHint || 'Xã hội',
        publishedAt: new Date().toISOString()
      };

      const signals = loadManualSignals();
      signals.unshift(signal);
      saveManualSignals(signals);

      // Cross-check against existing mainstream articles in today's brief!
      const brief = loadBrief();
      const existingArticles = (brief.topTopics || []).flatMap((t) => t.evidence?.articles || []);
      const combinedClusters = clusterNewsEvents([signal, ...existingArticles]);
      const matchedCluster = combinedClusters.find((c) =>
        c.articles.some((a) => a.title === signal.title && a.outlet === signal.outlet)
      );
      const targetCluster = matchedCluster || clusterNewsEvents([signal])[0];

      const analyzed = await analyzeEventClusters([targetCluster], { topN: 1 });
      const newTopic = analyzed.topTopics[0];
      if (newTopic) {
        const baseList = brief.allTopics?.length ? brief.allTopics : brief.topTopics || [];
        const filteredPrev = baseList.filter((t) => t.topicTitle !== newTopic.topicTitle);
        const merged = [newTopic, ...filteredPrev]
          .sort((a, b) => b.priorityScore - a.priorityScore)
          .map((t, idx) => ({ ...t, rank: idx + 1 }));
        brief.allTopics = merged;
        brief.topTopics = merged.slice(0, 10);
        brief.stats = computeStats(brief.allTopics, brief.stats, brief.stats?.totalClusters);
        brief.generatedAt = new Date().toISOString();
        saveBrief(brief);
      }

      return sendJson(res, 200, {
        ok: true,
        signal,
        crossCheckedOutlets: targetCluster.tier1Outlets || [],
        topic: newTopic,
        brief
      });
    }

    if (req.method === 'POST' && pathname === '/api/webhook/n8n') {
      const body = await readJsonBody(req);
      const topics = Array.isArray(body.topTopics) ? body.topTopics : Array.isArray(body.topics) ? body.topics : [];
      if (!topics.length) {
        return sendJson(res, 400, { ok: false, error: 'Webhook n8n cần mảng topTopics không rỗng.' });
      }

      const normalizedTopics = topics.map((t, idx) => ({
        rank: t.rank || idx + 1,
        productionStatus: t.productionStatus || 'Chờ duyệt',
        analysisEngine: t.analysisEngine || 'n8n + AI News Analyst',
        ...t
      }));

      const brief = {
        generatedAt: body.generatedAt || new Date().toISOString(),
        mode: 'n8n-webhook',
        aiProviderUsed: 'n8n Orchestrator + AI News Analyst',
        stats: computeStats(normalizedTopics, body.stats || null, normalizedTopics.length),
        topTopics: normalizedTopics
      };

      saveBrief(brief);
      return sendJson(res, 200, { ok: true, received: normalizedTopics.length });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/topics/') && pathname.endsWith('/status')) {
      const id = decodeURIComponent(pathname.slice('/api/topics/'.length, -'/status'.length));
      const body = await readJsonBody(req);
      const brief = loadBrief();
      const { target, mirror } = findTopicInBrief(brief, id);
      if (!target) {
        return sendJson(res, 404, { ok: false, error: 'Không tìm thấy chủ đề.' });
      }
      target.productionStatus = body.productionStatus || 'Chờ duyệt';
      if (mirror) mirror.productionStatus = target.productionStatus;
      saveBrief(brief);
      return sendJson(res, 200, { ok: true, topic: target });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/topics/') && pathname.endsWith('/script')) {
      const id = decodeURIComponent(pathname.slice('/api/topics/'.length, -'/script'.length));
      const body = await readJsonBody(req);
      const brief = loadBrief();
      const { target, mirror } = findTopicInBrief(brief, id);
      if (!target) {
        return sendJson(res, 404, { ok: false, error: 'Không tìm thấy chủ đề.' });
      }
      ensureTopicVideoScript(target, body.style || 'auto');
      if (mirror) mirror.videoScript = target.videoScript;
      saveBrief(brief);
      return sendJson(res, 200, { ok: true, videoScript: target.videoScript, topic: target });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/topics/') && pathname.endsWith('/script')) {
      const id = decodeURIComponent(pathname.slice('/api/topics/'.length, -'/script'.length));
      const body = await readJsonBody(req);
      const brief = loadBrief();
      const { target, mirror } = findTopicInBrief(brief, id);
      if (!target) {
        return sendJson(res, 404, { ok: false, error: 'Không tìm thấy chủ đề.' });
      }
      ensureTopicVideoScript(target);
      if (typeof body.fullVoiceover === 'string') {
        target.videoScript.fullVoiceover = body.fullVoiceover.trim();
        target.videoScript.wordCount = target.videoScript.fullVoiceover.split(/\s+/).filter(Boolean).length;
      }
      if (mirror) mirror.videoScript = target.videoScript;
      saveBrief(brief);
      return sendJson(res, 200, { ok: true, videoScript: target.videoScript, topic: target });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/topics/') && pathname.endsWith('/create-project-folder')) {
      const id = decodeURIComponent(pathname.slice('/api/topics/'.length, -'/create-project-folder'.length));
      const brief = loadBrief();
      const { target, mirror } = findTopicInBrief(brief, id);
      if (!target) {
        return sendJson(res, 404, { ok: false, error: 'Không tìm thấy chủ đề.' });
      }
      const created = createProjectFolderForTopic(target);
      target.productionStatus = 'Đã duyệt làm video';
      target.projectFolder = created.folderName;
      if (mirror) {
        mirror.productionStatus = target.productionStatus;
        mirror.projectFolder = created.folderName;
      }
      saveBrief(brief);
      return sendJson(res, 200, { ok: true, ...created, topic: target });
    }

    if (req.method === 'GET' && pathname === '/api/ollama/status') {
      const settings = loadSettings();
      const status = await checkOllamaStatus(settings.ollamaBaseUrl);
      return sendJson(res, 200, { ok: true, ollama: status });
    }

    if (req.method === 'GET' && pathname === '/api/history') {
      return sendJson(res, 200, { ok: true, dates: listHistoryDates() });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/history/')) {
      const dateStr = decodeURIComponent(pathname.slice('/api/history/'.length));
      const hist = loadHistoryBrief(dateStr);
      if (!hist) return sendJson(res, 404, { ok: false, error: `Không tìm thấy bản tin ngày ${dateStr}.` });
      return sendJson(res, 200, { ok: true, brief: hist });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/topics/') && pathname.endsWith('/ai-script')) {
      const id = decodeURIComponent(pathname.slice('/api/topics/'.length, -'/ai-script'.length));
      const body = await readJsonBody(req);
      const settings = loadSettings();
      const brief = loadBrief();
      const { target, mirror } = findTopicInBrief(brief, id);
      if (!target) {
        return sendJson(res, 404, { ok: false, error: 'Không tìm thấy chủ đề.' });
      }
      const reqProvider = body.provider || (settings.aiProvider === 'gemini' || settings.aiProvider === 'openai' ? settings.aiProvider : 'ollama');
      const apiKey = reqProvider === 'gemini' ? settings.geminiApiKey : reqProvider === 'openai' ? settings.openaiApiKey : '';
      const model = reqProvider === 'gemini' ? settings.geminiModel : reqProvider === 'openai' ? settings.openaiModel : settings.ollamaModel;

      const script = await generateAiScriptForTopic(target, {
        provider: reqProvider,
        style: body.style || target.videoScript?.style || 'standard-50',
        ollamaBaseUrl: settings.ollamaBaseUrl,
        ollamaModel: body.ollamaModel || settings.ollamaModel,
        apiKey,
        model
      });

      target.videoScript = script;
      if (mirror) mirror.videoScript = script;
      saveBrief(brief);
      return sendJson(res, 200, { ok: true, videoScript: script, topic: target });
    }

    if (req.method === 'GET' && pathname === '/api/settings') {
      return sendJson(res, 200, { ok: true, settings: maskSettings(loadSettings()) });
    }

    if (req.method === 'POST' && pathname === '/api/settings') {
      const body = await readJsonBody(req);
      const patch = {};
      if (body.aiProvider) patch.aiProvider = body.aiProvider;
      if (typeof body.ollamaBaseUrl === 'string' && body.ollamaBaseUrl.trim()) patch.ollamaBaseUrl = body.ollamaBaseUrl.trim();
      if (typeof body.ollamaModel === 'string' && body.ollamaModel.trim()) patch.ollamaModel = body.ollamaModel.trim();
      if (body.geminiModel) patch.geminiModel = body.geminiModel;
      if (body.openaiModel) patch.openaiModel = body.openaiModel;
      if (typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim()) patch.geminiApiKey = body.geminiApiKey.trim();
      if (typeof body.openaiApiKey === 'string' && body.openaiApiKey.trim()) patch.openaiApiKey = body.openaiApiKey.trim();
      if (typeof body.googleSheetsWebhookUrl === 'string') patch.googleSheetsWebhookUrl = body.googleSheetsWebhookUrl.trim();
      if (typeof body.autoSyncSheets === 'boolean') patch.autoSyncSheets = body.autoSyncSheets;
      if (typeof body.autoScanEnabled === 'boolean') patch.autoScanEnabled = body.autoScanEnabled;
      if (Array.isArray(body.autoScanHours)) {
        patch.autoScanHours = body.autoScanHours.map(Number).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23);
      }
      if (body.topN) patch.topN = Math.min(20, Math.max(5, Number(body.topN)));

      const updated = saveSettings(patch);
      return sendJson(res, 200, { ok: true, settings: maskSettings(updated) });
    }

    if (req.method === 'GET' && pathname === '/api/export/csv') {
      const brief = loadBrief();
      const csv = exportTopicsToCsv(brief.topTopics || []);
      const today = new Date().toISOString().slice(0, 10);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="daily-news-intelligence-${today}.csv"`
      });
      return res.end(csv);
    }

    if (req.method === 'GET' && pathname === '/api/export/n8n') {
      const json = fs.readFileSync(N8N_WORKFLOW_PATH, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="ai-news-intelligence-workflow.json"'
      });
      return res.end(json);
    }

    if (req.method === 'POST' && pathname === '/api/sync/sheets') {
      const body = await readJsonBody(req);
      const settings = loadSettings();
      const webhookUrl = body.webhookUrl || settings.googleSheetsWebhookUrl;
      const brief = loadBrief();
      const result = await pushTopicsToGoogleSheets(brief.topTopics || [], webhookUrl);
      return sendJson(res, 200, { ok: true, result });
    }

    if (req.method === 'GET') {
      return serveStatic(pathname, res);
    }

    return sendJson(res, 404, { ok: false, error: 'Route not found' });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: String(err?.message || err) });
  }
});

// Built-in 100% Local Auto-Scheduler (runs daily at configured hours, e.g. 07:00, 12:00, 18:00)
let lastAutoScanSlot = '';
function startLocalAutoScheduler() {
  setInterval(async () => {
    try {
      const settings = loadSettings();
      if (!settings.autoScanEnabled) return;
      const now = new Date();
      const hour = now.getHours();
      const hours = Array.isArray(settings.autoScanHours) ? settings.autoScanHours : [7, 12, 18];
      if (!hours.includes(hour)) return;
      const slot = `${getLocalDateString(now)}-${hour}`;
      if (slot === lastAutoScanSlot) return;
      lastAutoScanSlot = slot;
      console.log(`⏰ [Auto-Scan Local] Đang tự động quét bản tin khung ${hour}:00...`);
      const brief = await runFullPipeline();
      console.log(`✅ [Auto-Scan Local] Xong! Đã lưu ${brief.allTopics?.length || brief.topTopics?.length || 0} chủ đề.`);
    } catch (err) {
      console.error('⚠️ [Auto-Scan Local] Lỗi:', err?.message || err);
    }
  }, 60 * 1000);
}

// Only auto-listen when executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n🚀 AI News Intelligence Dashboard (100% Local) đang chạy tại: http://127.0.0.1:${PORT}`);
    console.log(`🧠 Ollama Local AI Endpoint: http://127.0.0.1:11434`);
    console.log(`📡 n8n Webhook Endpoint: http://127.0.0.1:${PORT}/api/webhook/n8n\n`);
    startLocalAutoScheduler();
  });
}

export { server };
