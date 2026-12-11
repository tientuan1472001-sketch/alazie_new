import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, '../config/sources.json');

const TIER1_OUTLETS = [
  'vnexpress',
  'tuổi trẻ',
  'tuoi tre',
  'thanh niên',
  'thanh nien',
  'dân trí',
  'dan tri',
  'lao động',
  'lao dong',
  'vietnamnet',
  'vtv',
  'ttxvn',
  'vietnam+',
  'vietnamplus',
  'chính phủ',
  'chinh phu',
  'công an nhân dân',
  'cand',
  'pháp luật tp.hcm',
  'plo',
  'nhân dân',
  'nhan dan',
  'vov',
  'sài gòn giải phóng',
  'sggp',
  'tiền phong',
  'tien phong',
  'người lao động',
  'nguoi lao dong',
  'báo tin tức',
  'quân đội nhân dân'
];

const TIER2_OUTLETS = [
  'kenh14',
  'cafef',
  'cafebiz',
  'soha',
  'znews',
  'zing',
  'saostar',
  '24h',
  'vietnamfinance',
  'vtc news',
  'vtcnews',
  'báo mới',
  'baomoi',
  'eva',
  'afamily',
  'genk',
  'báo giao thông',
  'baogiaothong',
  'báo đầu tư',
  'baodautu',
  'thương trường'
];

export function loadSourcesConfig() {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  return JSON.parse(raw);
}

export function classifyOutletTier(outletName = '', fallbackTier = 'tier3') {
  const lower = outletName.toLowerCase().trim();
  if (!lower) return fallbackTier;
  if (TIER1_OUTLETS.some((name) => lower.includes(name))) return 'tier1';
  if (TIER2_OUTLETS.some((name) => lower.includes(name))) return 'tier2';
  return fallbackTier;
}

const NAMED_HTML_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  agrave: 'à', aacute: 'á', acirc: 'â', atilde: 'ã', auml: 'ä', aring: 'å',
  Agrave: 'À', Aacute: 'Á', Acirc: 'Â', Atilde: 'Ã', Auml: 'Ä',
  egrave: 'è', eacute: 'é', ecirc: 'ê', euml: 'ë',
  Egrave: 'È', Eacute: 'É', Ecirc: 'Ê', Euml: 'Ë',
  igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï',
  Igrave: 'Ì', Iacute: 'Í', Icirc: 'Î', Iuml: 'Ï',
  ograve: 'ò', oacute: 'ó', ocirc: 'ô', otilde: 'õ', ouml: 'ö',
  Ograve: 'Ò', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Ouml: 'Ö',
  ugrave: 'ù', uacute: 'ú', ucirc: 'û', uuml: 'ü',
  Ugrave: 'Ù', Uacute: 'Ú', Ucirc: 'Û', Uuml: 'Ü',
  yacute: 'ý', Yacute: 'Ý', yuml: 'ÿ',
  ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ', Ntilde: 'Ñ',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·',
  laquo: '«', raquo: '»', copy: '©', reg: '®', deg: '°', sup2: '²', sup3: '³'
};

function decodeEntitiesOnce(s) {
  return s
    .replace(/&([a-zA-Z0-9]+);/g, (full, name) => NAMED_HTML_ENTITIES[name] ?? full)
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function decodeHtmlEntities(str = '') {
  if (!str) return '';
  let out = String(str).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Decode twice to handle double-encoded RSS feeds (e.g. &amp;agrave; -> &agrave; -> à)
  out = decodeEntitiesOnce(decodeEntitiesOnce(out));
  return out
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractAttr(block, tagName, attrName) {
  const regex = new RegExp(`<${tagName}[^>]*\\s${attrName}=["']([^"']+)["'][^>]*>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractImageFromBlock(block, rawDescription = '') {
  const enclosure = extractAttr(block, 'enclosure', 'url');
  if (enclosure) return enclosure;
  const mediaThumb = extractAttr(block, 'media:thumbnail', 'url') || extractAttr(block, 'media:content', 'url');
  if (mediaThumb) return mediaThumb;
  const htPic = decodeHtmlEntities(extractTag(block, 'ht:picture'));
  if (htPic) return htPic;
  const imgMatch = rawDescription.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch) return imgMatch[1];
  return '';
}

function parseDateSafe(dateStr) {
  if (!dateStr) return new Date().toISOString();
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return new Date().toISOString();
  return new Date(parsed).toISOString();
}

function parseRssItems(xml, source, maxItems) {
  const items = [];
  const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);

  if (isAtom) {
    const entryMatches = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    for (const block of entryMatches.slice(0, maxItems)) {
      const title = decodeHtmlEntities(extractTag(block, 'title'));
      const link = extractAttr(block, 'link', 'href') || decodeHtmlEntities(extractTag(block, 'link'));
      const rawDesc = extractTag(block, 'media:description') || extractTag(block, 'summary') || extractTag(block, 'content');
      const description = decodeHtmlEntities(rawDesc).slice(0, 360);
      const publishedAt = parseDateSafe(extractTag(block, 'published') || extractTag(block, 'updated'));
      const imageUrl = extractImageFromBlock(block, rawDesc);

      if (!title) continue;
      items.push({
        id: `${source.id}-${Buffer.from(link || title).toString('base64url').slice(0, 14)}`,
        title,
        description,
        url: link,
        publishedAt,
        outlet: source.outlet,
        sourceId: source.id,
        sourceName: source.name,
        platform: source.platform,
        tier: source.tier,
        categoryHint: source.categoryHint,
        imageUrl,
        approxTraffic: null
      });
    }
    return items;
  }

  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches.slice(0, maxItems)) {
    const rawTitle = extractTag(block, 'title');
    let title = decodeHtmlEntities(rawTitle);
    const link = decodeHtmlEntities(extractTag(block, 'link'));
    const rawDesc = extractTag(block, 'description');
    let description = decodeHtmlEntities(rawDesc).slice(0, 400);
    const publishedAt = parseDateSafe(extractTag(block, 'pubDate') || extractTag(block, 'dc:date'));
    const imageUrl = extractImageFromBlock(block, rawDesc);

    let outlet = source.outlet;
    let tier = source.tier;
    let approxTraffic = null;

    if (source.type === 'google-news-rss') {
      const sourceTag = decodeHtmlEntities(extractTag(block, 'source'));
      if (sourceTag) {
        outlet = sourceTag;
        // Strip trailing " - Outlet" from Google News title
        const suffix = ` - ${sourceTag}`;
        if (title.endsWith(suffix)) {
          title = title.slice(0, -suffix.length).trim();
        }
        tier = classifyOutletTier(sourceTag, source.tier === 'tier3' ? 'tier3' : 'tier2');
      }
    }

    if (source.type === 'google-trends-rss') {
      approxTraffic = decodeHtmlEntities(extractTag(block, 'ht:approx_traffic')) || null;
      const relatedTitle = decodeHtmlEntities(extractTag(block, 'ht:news_item_title'));
      const relatedSource = decodeHtmlEntities(extractTag(block, 'ht:news_item_source'));
      const relatedUrl = decodeHtmlEntities(extractTag(block, 'ht:news_item_url'));
      if (relatedTitle) {
        description = `Từ khóa Google Trends VN (${approxTraffic || 'đang tăng'} lượt tìm). Tin liên quan: ${relatedTitle}${relatedSource ? ` (${relatedSource})` : ''}.`;
      } else {
        description = `Từ khóa đang tăng tìm kiếm trên Google Trends Việt Nam (${approxTraffic || 'đang tăng'}).`;
      }
      items.push({
        id: `${source.id}-${Buffer.from(title).toString('base64url').slice(0, 14)}`,
        title,
        relatedNewsTitle: relatedTitle || '',
        description,
        url: relatedUrl || link || `https://trends.google.com/trending?geo=VN`,
        publishedAt,
        outlet: 'Google Trends VN',
        sourceId: source.id,
        sourceName: source.name,
        platform: 'Google Trends',
        tier: 'tier3',
        categoryHint: 'Xu hướng',
        imageUrl,
        approxTraffic,
        isTrendSignal: true
      });
      continue;
    }

    if (!title) continue;
    items.push({
      id: `${source.id}-${Buffer.from(link || title).toString('base64url').slice(0, 14)}`,
      title,
      description,
      url: link,
      publishedAt,
      outlet,
      sourceId: source.id,
      sourceName: source.name,
      platform: source.platform,
      tier,
      categoryHint: source.categoryHint,
      imageUrl,
      approxTraffic
    });
  }

  return items;
}

async function fetchSingleSource(source, maxItems, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const res = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AI-News-Intelligence/1.0',
        'Accept': 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*'
      }
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const xml = await res.text();
    const items = parseRssItems(xml, source, maxItems);

    return {
      sourceId: source.id,
      sourceName: source.name,
      platform: source.platform,
      tier: source.tier,
      ok: true,
      count: items.length,
      durationMs: Date.now() - startedAt,
      items
    };
  } catch (err) {
    return {
      sourceId: source.id,
      sourceName: source.name,
      platform: source.platform,
      tier: source.tier,
      ok: false,
      count: 0,
      durationMs: Date.now() - startedAt,
      error: err?.name === 'AbortError' ? 'Timeout' : String(err?.message || err),
      items: []
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTikTokOEmbed(rawUrl = '') {
  const url = String(rawUrl || '').trim();
  if (!url || !/tiktok\.com/i.test(url)) {
    throw new Error('Link không phải URL TikTok hợp lệ.');
  }

  // Follow short links like vt.tiktok.com or vm.tiktok.com first if needed
  let targetUrl = url;
  if (/https?:\/\/(vt|vm)\.tiktok\.com\//i.test(url)) {
    try {
      const headRes = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AI-News-Intelligence/1.0' }
      });
      if (headRes.url && /tiktok\.com/i.test(headRes.url)) {
        targetUrl = headRes.url.split('?')[0];
      }
    } catch {
      // Fallback to original URL
    }
  }

  const endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AI-News-Intelligence/1.0',
        Accept: 'application/json'
      }
    });
    if (!res.ok) {
      throw new Error(`TikTok oEmbed trả về HTTP ${res.status}`);
    }
    const data = await res.json();
    return {
      ok: true,
      url: targetUrl,
      title: decodeHtmlEntities(data.title || ''),
      authorName: decodeHtmlEntities(data.author_name || 'Tài khoản TikTok'),
      authorUrl: data.author_url || '',
      thumbnailUrl: data.thumbnail_url || '',
      provider: 'TikTok'
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function collectAllNews(options = {}) {
  const config = loadSourcesConfig();
  const maxItems = options.maxItemsPerSource || config.settings.maxItemsPerSource || 18;
  const lookbackHours = options.lookbackHours || config.settings.lookbackHours || 48;
  const enabledSources = (options.sources || config.sources).filter((s) => s.enabled !== false);

  const results = await Promise.all(
    enabledSources.map((source) => fetchSingleSource(source, maxItems))
  );

  const cutoffMs = Date.now() - lookbackHours * 60 * 60 * 1000;
  const allItems = [];
  const seenUrls = new Set();

  for (const res of results) {
    for (const item of res.items) {
      const pubMs = Date.parse(item.publishedAt);
      if (!Number.isNaN(pubMs) && pubMs < cutoffMs && !item.isTrendSignal) {
        continue;
      }
      const dedupeKey = item.url ? item.url.split('?')[0].toLowerCase() : item.title.toLowerCase();
      if (seenUrls.has(dedupeKey)) continue;
      seenUrls.add(dedupeKey);
      allItems.push(item);
    }
  }

  // Merge optional external/social signals (from n8n webhook or manual entry)
  if (Array.isArray(options.extraItems)) {
    for (const extra of options.extraItems) {
      if (!extra?.title) continue;
      allItems.push({
        id: extra.id || `ext-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: String(extra.title).trim(),
        description: String(extra.description || '').trim(),
        url: String(extra.url || '').trim(),
        publishedAt: parseDateSafe(extra.publishedAt),
        outlet: extra.outlet || extra.platform || 'Mạng xã hội',
        sourceId: extra.sourceId || 'external-signal',
        sourceName: extra.sourceName || extra.platform || 'External Signal',
        platform: extra.platform || 'TikTok / Facebook',
        tier: classifyOutletTier(extra.outlet || '', extra.tier || 'tier3'),
        categoryHint: extra.categoryHint || 'Xã hội',
        imageUrl: extra.imageUrl || '',
        approxTraffic: extra.approxTraffic || null
      });
    }
  }

  const sourceReport = results.map(({ items, ...meta }) => meta);
  const succeededSources = sourceReport.filter((s) => s.ok).length;

  return {
    collectedAt: new Date().toISOString(),
    totalSources: enabledSources.length,
    succeededSources,
    failedSources: enabledSources.length - succeededSources,
    totalRawItems: allItems.length,
    sourceReport,
    items: allItems
  };
}
