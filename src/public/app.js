const state = {
  brief: null,
  settings: null,
  ollama: null,
  historyDates: [],
  appsScriptCode: '',
  selectedId: null,
  activeTab: 'script',
  activeFeed: 'top10',
  filters: {
    verification: 'ALL',
    platform: 'ALL',
    format: 'ALL',
    category: 'ALL',
    query: ''
  }
};

const $ = (id) => document.getElementById(id);

function showToast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 3600);
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

function verificationBadgeClass(code) {
  if (code === 'VERIFIED') return 'pill-verified';
  if (code === 'REPORTED') return 'pill-reported';
  return 'pill-unverified';
}

function verificationIcon(code) {
  if (code === 'VERIFIED') return '●';
  if (code === 'REPORTED') return '◐';
  return '▲';
}

function getAllPool() {
  return state.brief?.allTopics?.length ? state.brief.allTopics : state.brief?.topTopics || [];
}

function isTikTokOrSocialTopic(t) {
  const plats = (t.evidence?.platforms || []).join(' ').toLowerCase();
  return Boolean(t.evidence?.hasTikTokSignal) || plats.includes('tiktok') || plats.includes('facebook');
}

function isTrendsTopic(t) {
  const plats = (t.evidence?.platforms || []).join(' ').toLowerCase();
  return Boolean(t.evidence?.hasGoogleTrends) || plats.includes('google trends');
}

function getFilteredTopics() {
  const allPool = getAllPool();
  const topPool = state.brief?.topTopics || allPool.slice(0, 10);

  // If user actively filters by platform / search / verification != ALL, search full pool so TikTok/Trends aren't hidden!
  const hasExplicitFilter =
    state.filters.platform !== 'ALL' ||
    state.filters.verification !== 'ALL' ||
    state.filters.category !== 'ALL' ||
    state.filters.format !== 'ALL' ||
    Boolean(state.filters.query);

  let base = topPool;
  if (state.activeFeed === 'tiktok') {
    base = allPool.filter(isTikTokOrSocialTopic);
  } else if (state.activeFeed === 'trends') {
    base = allPool.filter(isTrendsTopic);
  } else if (state.activeFeed === 'all' || hasExplicitFilter) {
    base = allPool;
  }

  return base.filter((t) => {
    if (state.filters.verification !== 'ALL' && t.verificationCode !== state.filters.verification) return false;
    if (state.filters.platform !== 'ALL') {
      const plats = (t.evidence?.platforms || []).join(' ').toLowerCase();
      const target = state.filters.platform.toLowerCase();
      const hasTikTok = Boolean(t.evidence?.hasTikTokSignal) || plats.includes('tiktok');
      if (target === 'tiktok' ? !hasTikTok : !plats.includes(target)) return false;
    }
    if (state.filters.format !== 'ALL' && t.recommendedFormat !== state.filters.format) return false;
    if (state.filters.category !== 'ALL' && t.category !== state.filters.category) return false;
    if (state.filters.query) {
      const q = state.filters.query.toLowerCase();
      const hay = `${t.topicTitle} ${t.category} ${t.summary} ${(t.evidence?.outlets || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderSummary() {
  const brief = state.brief;
  if (!brief) return;

  const stats = brief.stats || {};
  $('kpiRaw').textContent = stats.totalRawItems ?? 0;
  $('kpiSourcesSub').textContent = `${stats.succeededSources ?? 0}/${stats.totalSources ?? 20} nguồn phản hồi`;
  $('kpiClusters').textContent = stats.totalClusters ?? (brief.topTopics || []).length;
  $('kpiVerified').textContent = stats.verifiedCount ?? 0;
  $('kpiReported').textContent = stats.reportedCount ?? 0;
  $('kpiUnverified').textContent = stats.unverifiedCount ?? 0;

  const ollamaBadge = $('ollamaBadge');
  if (ollamaBadge) {
    if (state.ollama?.running) {
      const modelName = state.settings?.ollamaModel || state.ollama.recommendedModel || 'Chưa tải model';
      ollamaBadge.className = 'pill pill-verified';
      ollamaBadge.textContent = `● Ollama Local: ${modelName}`;
    } else {
      ollamaBadge.className = 'pill pill-reported';
      ollamaBadge.textContent = '◐ Ollama Local: Chưa bật';
    }
  }
  $('pipeSources').textContent = `${stats.totalSources ?? 22} nguồn (Báo · TikTok · Trends · YT)`;
  $('pipeClusters').textContent = `${stats.totalRawItems ?? 0} bài → ${stats.totalClusters ?? 0} sự kiện`;
  $('pipeSheets').textContent = state.settings?.googleSheetsWebhookUrl
    ? 'Local DB + Google Sheets'
    : 'Lưu 100% Local (data/history)';
  $('pipeUpdated').textContent = `Cập nhật: ${formatDateTime(brief.generatedAt)}`;

  const banner = $('alertBanner');
  if (brief.scanWarning) {
    banner.textContent = `⚠️ ${brief.scanWarning}`;
    banner.classList.remove('hidden');
  } else if (brief.mode === 'sample-editorial-brief') {
    banner.textContent =
      'ℹ️ Đang hiển thị Bộ dữ liệu Mẫu chuẩn biên tập 3 cấp xác minh. Bấm nút "Quét tin mới ngay" ở góc phải để thu thập và phân tích tin nóng trực tiếp hôm nay!';
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }

  // Populate category filter dynamically & update feed tab counts
  const pool = getAllPool();
  const ttCount = pool.filter(isTikTokOrSocialTopic).length;
  const trCount = pool.filter(isTrendsTopic).length;
  if ($('tabTikTokCount')) $('tabTikTokCount').textContent = `TikTok & MXH (${ttCount})`;
  if ($('tabTrendsCount')) $('tabTrendsCount').textContent = `Google Trends (${trCount})`;
  if ($('tabAllCount')) $('tabAllCount').textContent = `Tất cả tin nóng (${pool.length})`;

  const catSelect = $('categoryFilter');
  const currentCat = state.filters.category;
  const categories = [...new Set(pool.map((t) => t.category).filter(Boolean))];
  catSelect.innerHTML =
    '<option value="ALL">Tất cả chuyên mục</option>' +
    categories.map((c) => `<option value="${escapeHtml(c)}"${c === currentCat ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('');
}

function renderTopicsList() {
  const filtered = getFilteredTopics();
  $('visibleCount').textContent = `${filtered.length} chủ đề`;

  const container = $('topicsList');
  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">Không có chủ đề nào khớp bộ lọc hiện tại.</div>`;
    renderInspector(null);
    return;
  }

  if (!state.selectedId || !filtered.some((t) => t.id === state.selectedId)) {
    state.selectedId = filtered[0].id;
  }

  container.innerHTML = filtered
    .map((t) => {
      const isSelected = t.id === state.selectedId;
      const outletsPreview = (t.evidence?.outlets || []).slice(0, 3).join(', ');
      const extraCount = Math.max(0, (t.evidence?.uniqueOutletCount || 1) - 3);
      return `
        <article class="topic-card ${isSelected ? 'selected' : ''}" data-id="${escapeHtml(t.id)}">
          <div class="topic-top">
            <div class="rank-title">
              <div class="rank-badge">#${t.rank}</div>
              <div>
                <h3 class="topic-title">${escapeHtml(t.topicTitle)}</h3>
              </div>
            </div>
            <div class="score-pill">
              <strong>${t.priorityScore}</strong>
              <small>/100 đ</small>
            </div>
          </div>

          <div class="topic-badges">
            <span class="pill ${verificationBadgeClass(t.verificationCode)}">
              ${verificationIcon(t.verificationCode)} ${escapeHtml(t.verificationStatus)}
            </span>
            ${t.evidence?.hasTikTokSignal || (t.evidence?.platforms || []).includes('TikTok') ? '<span class="pill pill-tiktok">TikTok</span>' : ''}
            <span class="pill pill-script-ready">Có kịch bản sẵn</span>
            <span class="pill pill-format">${escapeHtml(t.recommendedFormat)}</span>
            <span class="pill pill-neutral">${escapeHtml(t.category)}</span>
            <span class="pill ${t.trendStatus === 'Đang tăng' ? 'pill-trend-up' : 'pill-neutral'}">
              ${t.trendStatus === 'Đang tăng' ? '↗' : t.trendStatus === 'Giảm quan tâm' ? '↘' : '→'} ${escapeHtml(t.trendStatus)}
            </span>
          </div>

          <p class="topic-hook-preview">"${escapeHtml(t.videoScript?.scenes?.[0]?.voiceover || t.contentIdea?.hook3s || t.summary)}"</p>

          <div class="topic-foot">
            <span>Gom <strong>${t.evidence?.articleCount || 1} bài</strong> từ <strong>${t.evidence?.uniqueOutletCount || 1} nguồn</strong> (${escapeHtml(outletsPreview)}${extraCount > 0 ? ` +${extraCount}` : ''})</span>
            <span>${escapeHtml(t.videoScript?.estimatedDuration || '45-60s')} · ${escapeHtml(t.productionStatus || 'Chờ duyệt')}</span>
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll('.topic-card').forEach((card) => {
    card.addEventListener('click', () => {
      state.selectedId = card.dataset.id;
      renderTopicsList();
    });
  });

  const selectedTopic = filtered.find((t) => t.id === state.selectedId) || filtered[0];
  renderInspector(selectedTopic);
}

function buildStoryboardClipboardText(t) {
  const vs = t.videoScript || {};
  const scenesText = (vs.scenes || [])
    .map(
      (s, i) =>
        `[Cảnh ${i + 1} | ${s.timecode} | ${s.section}]\n- Lời đọc: ${s.voiceover}\n- Hình ảnh: ${s.visual}\n- Chữ nổi: ${s.onScreenText}\n- SFX: ${s.sfx}`
    )
    .join('\n\n');

  return [
    `KỊCH BẢN VIDEO #${t.rank}: ${t.topicTitle}`,
    `Định dạng: ${t.recommendedFormat} | Phong cách: ${vs.styleLabel || ''} | Thời lượng: ${vs.estimatedDuration || ''}`,
    `Trạng thái xác minh: ${t.verificationStatus} (${t.verificationCode})`,
    `⚠️ Rào chắn biên tập: ${t.editorialGuardrail}`,
    ``,
    `=== LỜI ĐỌC THU ÂM HOÀN CHỈNH ===`,
    vs.fullVoiceover || '',
    ``,
    `=== BẢNG PHÂN CẢNH CHI TIẾT ===`,
    scenesText,
    ``,
    `=== TỪ KHÓA TÌM TƯ LIỆU ===`,
    (t.contentIdea?.searchKeywords || []).join(', ')
  ].join('\n');
}

function renderInspector(topic) {
  const panel = $('inspectorPanel');
  if (!topic) {
    panel.innerHTML = `<div class="empty-state">Chọn một chủ đề bên trái để mở ngay kịch bản dựng sẵn, kiểm chứng 3 cấp và nguồn báo gốc.</div>`;
    return;
  }

  const vs = topic.videoScript || {
    style: 'news-fast',
    styleLabel: 'Tin nhanh (45s)',
    estimatedDuration: '45–60 giây',
    wordCount: 0,
    tone: '',
    fullVoiceover: '',
    scenes: []
  };

  const sb = topic.scoreBreakdown || { heat: 0, impact: 0, engagement: 0, credibility: 0, visualPotential: 0 };
  const bars = [
    { label: 'Sức nóng & Độ phủ', val: sb.heat, max: 25 },
    { label: 'Tác động cộng đồng', val: sb.impact, max: 25 },
    { label: 'Thảo luận & Giữ chân', val: sb.engagement, max: 20 },
    { label: 'Độ tin cậy kiểm chứng', val: sb.credibility, max: 15 },
    { label: 'Tính trực quan dựng clip', val: sb.visualPotential, max: 15 }
  ];

  const aiModelDisplay = state.settings?.ollamaModel || state.ollama?.recommendedModel || 'Ollama Local';
  const scriptTabHtml = `
    <div class="script-toolbar">
      <div class="style-pills">
        <button class="style-pill" data-style="auto" title="Tự chọn 35s / 50s / 75s tùy độ dài từng tin">Tự động theo tin</button>
        <button class="style-pill ${vs.style === 'short-35' ? 'active' : ''}" data-style="short-35">Gọn nhanh (35–40s)</button>
        <button class="style-pill ${vs.style === 'standard-50' ? 'active' : ''}" data-style="standard-50">Chuẩn giữ chân (45–55s)</button>
        <button class="style-pill ${vs.style === 'deep-75' ? 'active' : ''}" data-style="deep-75">Phân tích sâu (65–80s)</button>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button id="btnAiLocalScript" class="btn btn-ai-local" style="padding:7px 12px; font-size:12.5px;" title="Dùng AI Local trên máy (Ollama) đọc bài báo gốc và viết lại Hook + kịch bản cực tự nhiên">
          AI Local viết kịch bản sắc nét
        </button>
        <button id="btnCopyStoryboard" class="btn btn-ghost" style="padding:6px 10px; font-size:12px;">Copy phân cảnh</button>
      </div>
    </div>

    <div class="script-meta">
      ${vs.generatedBy ? `<span class="ai-credit-badge">Đã viết bằng: ${escapeHtml(vs.generatedBy)}${vs.usedFullArticle ? ' · Đã đọc bài báo gốc' : ''}</span>` : ''}
      <span><strong>Thời lượng:</strong> ${escapeHtml(vs.estimatedDuration)}</span>
      <span>·</span>
      <span><strong>Độ dài:</strong> ${vs.wordCount || 0} từ</span>
      <span>·</span>
      <span><strong>Nhịp dựng:</strong> ${escapeHtml(vs.pacingNote || vs.tone)}</span>
      ${!vs.generatedBy ? `<span>· <em>Model sẵn sàng: ${escapeHtml(aiModelDisplay)}</em></span>` : ''}
    </div>

    <div class="voiceover-box">
      <div class="voiceover-head">
        <span class="idea-label" style="margin:0;">Lời đọc thu âm hoàn chỉnh (Sửa trực tiếp hoặc Copy đọc ngay)</span>
        <div style="display:flex; gap:6px;">
          <button id="btnSaveVoiceover" class="copy-mini">Lưu sửa</button>
          <button id="btnCopyVoiceover" class="btn btn-primary" style="padding:5px 11px; font-size:12px;">Copy lời đọc (Thu âm / TTS)</button>
        </div>
      </div>
      <textarea id="voiceoverInput" class="voiceover-textarea">${escapeHtml(vs.fullVoiceover)}</textarea>
    </div>

    <div class="detail-section" style="margin-top:14px; padding-top:14px;">
      <h3>Bảng phân cảnh từng giây (${(vs.scenes || []).length} cảnh)</h3>
      <div class="scenes-list">
        ${(vs.scenes || [])
          .map(
            (sc, idx) => `
          <div class="scene-card">
            <div class="scene-head">
              <span class="scene-tag">CẢNH ${idx + 1} · ${escapeHtml(sc.section)}</span>
              <span class="scene-time">${escapeHtml(sc.timecode)}</span>
            </div>
            <p class="scene-vo">${escapeHtml(sc.voiceover)}</p>
            <div class="scene-grid">
              <div><strong>Hình ảnh / B-roll:</strong> ${escapeHtml(sc.visual)}</div>
              <div><strong>Chữ nổi:</strong> <code>${escapeHtml(sc.onScreenText)}</code></div>
              <div style="grid-column: 1 / -1;"><strong>Âm thanh / SFX:</strong> ${escapeHtml(sc.sfx)}</div>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </div>

    <div class="detail-section">
      <h3>Tiêu đề &amp; Tư liệu đi kèm</h3>
      <div class="idea-box">
        <div class="idea-label">3 phương án tiêu đề</div>
        ${(topic.contentIdea?.titleOptions || [])
          .map(
            (opt) => `
          <div class="title-option">
            <span>${escapeHtml(opt)}</span>
            <button class="copy-mini" data-copy="${escapeHtml(opt)}">Copy</button>
          </div>
        `
          )
          .join('')}
      </div>
      <div class="idea-box" style="margin-bottom:0;">
        <div class="idea-label">Từ khóa tìm tư liệu ảnh / video</div>
        <div class="keyword-chips">
          ${(topic.contentIdea?.searchKeywords || []).map((kw) => `<span class="kw-chip">${escapeHtml(kw)}</span>`).join('')}
        </div>
      </div>
    </div>
  `;

  const verifyTabHtml = `
    <div class="verify-columns" style="margin-top:14px;">
      <div class="verify-box">
        <h4 style="color:#6ee7b7;">Thông tin đã xác nhận</h4>
        <ul>
          ${(topic.verifiedFacts || []).map((f) => `<li>${escapeHtml(f)}</li>`).join('') || '<li>Chưa có dữ kiện xác nhận.</li>'}
        </ul>
      </div>
      <div class="verify-box">
        <h4 style="color:#fcd34d;">Thông tin chưa rõ / Cần thận trọng</h4>
        <ul>
          ${(topic.unconfirmedDetails || []).map((u) => `<li>${escapeHtml(u)}</li>`).join('') || '<li>Không ghi nhận chi tiết mâu thuẫn.</li>'}
        </ul>
      </div>
    </div>

    <div class="detail-section">
      <h3>Góc khai thác &amp; Định dạng (${escapeHtml(topic.recommendedFormat)})</h3>
      <div class="idea-box">
        <div class="idea-label">Lý do chọn định dạng</div>
        <div>${escapeHtml(topic.formatReason)}</div>
      </div>
      <div class="idea-box" style="margin-bottom:0;">
        <div class="idea-label">Góc kể chuyện (Story Angle)</div>
        <div>${escapeHtml(topic.contentIdea?.storyAngle || '')}</div>
      </div>
    </div>

    <div class="detail-section">
      <h3>Chấm điểm ưu tiên (${topic.priorityScore}/100) · Xu hướng: ${escapeHtml(topic.trendStatus)}</h3>
      <p class="muted" style="margin:0 0 10px;">${escapeHtml(topic.priorityReason)} ${escapeHtml(topic.trendReason)}</p>
      <div class="score-bars">
        ${bars
          .map(
            (b) => `
          <div class="score-row">
            <span>${b.label}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((b.val / b.max) * 100)}%"></div></div>
            <strong style="text-align:right;">${b.val}/${b.max}</strong>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;

  const sourcesTabHtml = `
    <div class="detail-section" style="margin-top:10px; padding-top:10px; border-top:none;">
      <h3>Nguồn dẫn chứng đã gom (${topic.evidence?.articleCount || 1} bài · ${topic.evidence?.uniqueOutletCount || 1} nguồn)</h3>
      <div>
        ${(topic.evidence?.articles || [])
          .map(
            (a) => `
          <div class="evidence-item">
            <div>
              <a href="${escapeHtml(a.url || '#')}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.title)}</a>
              <div class="muted" style="font-size:11.5px; margin-top:2px;">
                ${escapeHtml(a.outlet)} · ${escapeHtml(a.platform || 'Báo điện tử')} · ${formatDateTime(a.publishedAt)}
              </div>
            </div>
            <span class="tier-tag tier-${escapeHtml(a.tier || 'tier3')}">${escapeHtml((a.tier || 'tier3').toUpperCase())}</span>
          </div>
        `
          )
          .join('')}
      </div>
    </div>
  `;

  panel.innerHTML = `
    <div class="inspector-header">
      <div class="topic-badges" style="margin-top:0;">
        <span class="pill ${verificationBadgeClass(topic.verificationCode)}">
          ${verificationIcon(topic.verificationCode)} ${escapeHtml(topic.verificationStatus)}
        </span>
        <span class="pill pill-format">${escapeHtml(topic.recommendedFormat)}</span>
        <span class="pill pill-neutral">${escapeHtml(topic.category)}</span>
        <span class="pill pill-neutral">Điểm ưu tiên: ${topic.priorityScore}/100</span>
      </div>

      <h2>${escapeHtml(topic.topicTitle)}</h2>

      <div class="inspector-actions">
        <button id="btnQuickCopyVoice" class="btn btn-primary">Copy lời đọc ngay</button>
        <button id="btnCreateFolder" class="btn btn-success">Tạo thư mục + File kịch bản</button>
        <select id="statusSelector" class="select-input">
          ${['Chờ duyệt', 'Đã duyệt làm video', 'Đang dựng', 'Đã đăng', 'Bỏ qua']
            .map((s) => `<option value="${s}"${(topic.productionStatus || 'Chờ duyệt') === s ? ' selected' : ''}>Trạng thái: ${s}</option>`)
            .join('')}
        </select>
      </div>
    </div>

    <!-- 3-TIER VERIFICATION GUARDRAIL -->
    <div class="guardrail-box guardrail-${escapeHtml(topic.verificationCode)}">
      <strong>RÀO CHẮN KIỂM CHỨNG (${escapeHtml(topic.verificationStatus.toUpperCase())})</strong>
      <div>${escapeHtml(topic.editorialGuardrail)}</div>
    </div>

    <!-- INSPECTOR TABS -->
    <div class="inspector-tabs">
      <button class="tab-btn ${state.activeTab === 'script' ? 'active' : ''}" data-tab="script">Kịch bản dựng sẵn</button>
      <button class="tab-btn ${state.activeTab === 'verify' ? 'active' : ''}" data-tab="verify">Kiểm chứng &amp; Điểm (${topic.priorityScore}đ)</button>
      <button class="tab-btn ${state.activeTab === 'sources' ? 'active' : ''}" data-tab="sources">Nguồn báo gốc (${topic.evidence?.articleCount || 1})</button>
    </div>

    <div id="tabBody">
      ${state.activeTab === 'script' ? scriptTabHtml : state.activeTab === 'verify' ? verifyTabHtml : sourcesTabHtml}
    </div>
  `;

  // Tab switching
  panel.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      renderInspector(topic);
    });
  });

  // Top quick copy voiceover
  $('btnQuickCopyVoice').addEventListener('click', async () => {
    const text = $('voiceoverInput')?.value || topic.videoScript?.fullVoiceover || '';
    await navigator.clipboard.writeText(text);
    showToast('Đã copy toàn bộ lời đọc thu âm vào clipboard!');
  });

  // Script tab specific events
  if (state.activeTab === 'script') {
    $('btnAiLocalScript').addEventListener('click', async () => {
      const btn = $('btnAiLocalScript');
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'AI Local đang đọc báo & viết kịch bản...';
      try {
        const res = await fetch(`/api/topics/${encodeURIComponent(topic.id)}/ai-script`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            style: topic.videoScript?.style || 'standard-50',
            ollamaModel: state.settings?.ollamaModel || state.ollama?.recommendedModel || ''
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'AI Local viết kịch bản thất bại');
        topic.videoScript = data.videoScript;
        renderTopicsList();
        showToast(`Xong! ${data.videoScript.generatedBy} đã viết kịch bản mới (${data.videoScript.wordCount} từ)!`);
      } catch (err) {
        showToast(`Lỗi AI Local: ${err.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    });

    $('btnCopyVoiceover').addEventListener('click', async () => {
      const text = $('voiceoverInput').value;
      await navigator.clipboard.writeText(text);
      showToast('Đã copy lời đọc sạch (sẵn sàng thu âm / TTS)!');
    });

    $('btnCopyStoryboard').addEventListener('click', async () => {
      await navigator.clipboard.writeText(buildStoryboardClipboardText(topic));
      showToast('Đã copy toàn bộ bảng phân cảnh & lời đọc!');
    });

    $('btnSaveVoiceover').addEventListener('click', async () => {
      const nextText = $('voiceoverInput').value;
      try {
        const res = await fetch(`/api/topics/${encodeURIComponent(topic.id)}/script`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullVoiceover: nextText })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Lưu thất bại');
        topic.videoScript = data.videoScript;
        renderInspector(topic);
        showToast('Đã lưu chỉnh sửa lời đọc kịch bản!');
      } catch (err) {
        showToast(`Lỗi lưu kịch bản: ${err.message}`);
      }
    });

    panel.querySelectorAll('.style-pill').forEach((pill) => {
      pill.addEventListener('click', async () => {
        const style = pill.dataset.style;
        try {
          const res = await fetch(`/api/topics/${encodeURIComponent(topic.id)}/script`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ style })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || 'Đổi phong cách thất bại');
          topic.videoScript = data.videoScript;
          renderTopicsList();
          showToast(`Đã dựng lại kịch bản theo kiểu: ${data.videoScript.styleLabel}!`);
        } catch (err) {
          showToast(`Lỗi đổi phong cách: ${err.message}`);
        }
      });
    });
  }

  $('btnCreateFolder').addEventListener('click', async () => {
    const btn = $('btnCreateFolder');
    btn.disabled = true;
    try {
      const res = await fetch(`/api/topics/${encodeURIComponent(topic.id)}/create-project-folder`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Tạo thư mục thất bại');
      topic.productionStatus = 'Đã duyệt làm video';
      renderTopicsList();
      showToast(`Đã tạo "${data.folderName}" kèm brief-bien-tap.md & kich-ban-thu-am.txt!`);
    } catch (err) {
      showToast(`Lỗi: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  $('statusSelector').addEventListener('change', async (e) => {
    const nextStatus = e.target.value;
    try {
      const res = await fetch(`/api/topics/${encodeURIComponent(topic.id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productionStatus: nextStatus })
      });
      const data = await res.json();
      if (data.ok) {
        topic.productionStatus = nextStatus;
        renderTopicsList();
        showToast(`Đã cập nhật trạng thái: ${nextStatus}`);
      }
    } catch (err) {
      showToast(`Không cập nhật được trạng thái: ${err.message}`);
    }
  });

  panel.querySelectorAll('.copy-mini').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await navigator.clipboard.writeText(btn.dataset.copy || '');
      showToast('Đã copy tiêu đề!');
    });
  });
}

function renderHistoryDropdown() {
  const sel = $('historySelect');
  if (!sel) return;
  const current = sel.value || 'LATEST';
  sel.innerHTML =
    '<option value="LATEST">Bản tin mới nhất</option>' +
    (state.historyDates || [])
      .map((d) => `<option value="${escapeHtml(d.date)}"${d.date === current ? ' selected' : ''}>Lịch sử: ${escapeHtml(d.date)} (${d.topicCount} tin)</option>`)
      .join('');
}

async function loadInitialData() {
  try {
    const res = await fetch('/api/brief');
    const data = await res.json();
    state.brief = data.brief;
    state.settings = data.settings;
    state.ollama = data.ollama || null;
    state.historyDates = data.historyDates || [];
    state.appsScriptCode = data.appsScriptCode || '';
    populateSettingsForm();
    renderHistoryDropdown();
    renderSummary();
    renderTopicsList();
  } catch (err) {
    showToast(`Lỗi tải dữ liệu: ${err.message}`);
  }
}

function populateSettingsForm() {
  const s = state.settings;
  if (!s) return;
  $('cfgAiProvider').value = s.aiProvider || 'ollama';
  $('cfgOllamaUrl').value = s.ollamaBaseUrl || 'http://127.0.0.1:11434';
  $('cfgAutoScan').checked = s.autoScanEnabled !== false;
  $('geminiKeyState').textContent = s.hasGeminiKey ? '(Đã lưu Key)' : '(Chưa nhập)';
  $('openaiKeyState').textContent = s.hasOpenaiKey ? '(Đã lưu Key)' : '(Chưa nhập)';
  $('cfgSheetsUrl').value = s.googleSheetsWebhookUrl || '';
  $('cfgAutoSync').checked = Boolean(s.autoSyncSheets);
  $('appsScriptPreview').textContent = state.appsScriptCode.slice(0, 2600);

  const modelSel = $('cfgOllamaModel');
  const statusEl = $('ollamaStatusText');
  if (modelSel) {
    const models = state.ollama?.models || [];
    const savedModel = s.ollamaModel || state.ollama?.recommendedModel || 'qwen3-vl:4b-instruct';
    const names = [...new Set([savedModel, ...models.map((m) => m.name)].filter(Boolean))];
    modelSel.innerHTML = names
      .map((name) => {
        const info = models.find((m) => m.name === name);
        const label = info?.sizeGb ? `${name} (${info.sizeGb} GB)` : name;
        return `<option value="${escapeHtml(name)}"${name === savedModel ? ' selected' : ''}>${escapeHtml(label)}</option>`;
      })
      .join('');
  }
  if (statusEl) {
    statusEl.textContent = state.ollama?.running
      ? `(Đang chạy · ${state.ollama.models.length} model)`
      : '(Chưa kết nối được Ollama)';
  }
}

async function triggerLiveScan() {
  const btn = $('btnScanNow');
  const origText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = 'Đang quét 20 nguồn &amp; phân tích AI...';
  try {
    const res = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Quét tin thất bại');
    state.brief = data.brief;
    state.selectedId = data.brief?.topTopics?.[0]?.id || null;
    renderSummary();
    renderTopicsList();
    if (data.brief.scanWarning) {
      showToast('Không thể kết nối RSS trực tuyến — đang giữ bản tin gần nhất.');
    } else {
      showToast(`Quét xong! Gom ${data.brief.stats.totalRawItems} bài → Top ${data.brief.topTopics.length} chủ đề hôm nay.`);
    }
  } catch (err) {
    showToast(`Lỗi quét tin: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.innerHTML = origText;
  }
}

function openModal(id) {
  $(id).classList.remove('hidden');
}

function closeModal(id) {
  $(id).classList.add('hidden');
}

function bindEvents() {
  $('btnScanNow').addEventListener('click', triggerLiveScan);
  $('btnAddSocial').addEventListener('click', () => openModal('socialModal'));
  $('btnSettings').addEventListener('click', () => openModal('settingsModal'));

  $('btnSyncSheets').addEventListener('click', async () => {
    if (!state.settings?.googleSheetsWebhookUrl) {
      openModal('settingsModal');
      showToast('Hãy dán Google Apps Script Web App URL vào phần Cài đặt trước khi đồng bộ!');
      return;
    }
    try {
      const res = await fetch('/api/sync/sheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Đồng bộ thất bại');
      showToast(`Đã đồng bộ Google Sheets thành công (Thêm mới: ${data.result?.inserted ?? 0}, Cập nhật: ${data.result?.updated ?? 0})!`);
    } catch (err) {
      showToast(`Lỗi đồng bộ Google Sheets: ${err.message}`);
    }
  });

  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.dataset.close));
  });

  $('feedTabs').querySelectorAll('.chip').forEach((tab) => {
    tab.addEventListener('click', () => {
      $('feedTabs').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      tab.classList.add('active');
      state.activeFeed = tab.dataset.feed;
      state.selectedId = null;
      renderTopicsList();
    });
  });

  $('verificationFilters').querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('verificationFilters').querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.filters.verification = chip.dataset.ver;
      renderTopicsList();
    });
  });

  $('platformFilter').addEventListener('change', (e) => {
    state.filters.platform = e.target.value;
    renderTopicsList();
  });

  $('formatFilter').addEventListener('change', (e) => {
    state.filters.format = e.target.value;
    renderTopicsList();
  });

  $('categoryFilter').addEventListener('change', (e) => {
    state.filters.category = e.target.value;
    renderTopicsList();
  });

  $('searchInput').addEventListener('input', (e) => {
    state.filters.query = e.target.value.trim();
    renderTopicsList();
  });

  $('btnInspectTikTok').addEventListener('click', async () => {
    const url = $('socialUrl').value.trim();
    if (!url) {
      showToast('Hãy dán đường link video TikTok vào ô trước nhé!');
      return;
    }
    const btn = $('btnInspectTikTok');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Đang lấy...';
    try {
      const res = await fetch('/api/tiktok/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Không đọc được link TikTok');
      $('socialPlatform').value = 'TikTok';
      if (data.meta?.title) $('socialTitle').value = data.meta.title;
      if (data.meta?.authorName) $('socialOutlet').value = `TikTok (${data.meta.authorName})`;
      showToast(`Đã lấy xong caption từ kênh ${data.meta?.authorName || 'TikTok'}!`);
    } catch (err) {
      showToast(`Không tự đọc được link: ${err.message} (bạn vẫn có thể tự nhập tiêu đề bên dưới)`);
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  $('socialForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = {
        platform: $('socialPlatform').value,
        title: $('socialTitle').value,
        outlet: $('socialOutlet').value,
        description: $('socialDesc').value,
        url: $('socialUrl').value
      };
      const res = await fetch('/api/social-signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gửi tín hiệu thất bại');
      state.brief = data.brief;
      state.selectedId = data.topic?.id || null;
      $('socialForm').reset();
      closeModal('socialModal');
      renderSummary();
      renderTopicsList();
      const matched = data.crossCheckedOutlets?.length
        ? `Khớp với ${data.crossCheckedOutlets.length} báo chính thống (${data.crossCheckedOutlets.slice(0, 2).join(', ')})!`
        : 'Chưa thấy báo chính thống đưa tin → đã gắn nhãn "Chưa xác minh" & dựng kịch bản kiểm chứng!';
      showToast(matched);
    } catch (err) {
      showToast(`Lỗi: ${err.message}`);
    }
  });

  $('historySelect')?.addEventListener('change', async (e) => {
    const val = e.target.value;
    try {
      if (val === 'LATEST') {
        await loadInitialData();
        showToast('Đã chuyển về bản tin mới nhất!');
        return;
      }
      const res = await fetch(`/api/history/${encodeURIComponent(val)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Không tải được lịch sử');
      state.brief = data.brief;
      state.selectedId = data.brief?.topTopics?.[0]?.id || null;
      renderSummary();
      renderTopicsList();
      showToast(`Đang xem lịch sử bản tin ngày ${val}!`);
    } catch (err) {
      showToast(`Lỗi tải lịch sử: ${err.message}`);
    }
  });

  $('btnCheckOllama')?.addEventListener('click', async () => {
    const btn = $('btnCheckOllama');
    btn.disabled = true;
    try {
      const res = await fetch('/api/ollama/status');
      const data = await res.json();
      state.ollama = data.ollama;
      populateSettingsForm();
      renderSummary();
      if (data.ollama?.running) {
        showToast(`Ollama Local đang chạy (${data.ollama.models.length} model sẵn sàng)!`);
      } else {
        showToast('Không kết nối được Ollama. Hãy mở ứng dụng Ollama trên Windows!');
      }
    } catch (err) {
      showToast(`Lỗi kiểm tra Ollama: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  $('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const payload = {
        aiProvider: $('cfgAiProvider').value,
        ollamaBaseUrl: $('cfgOllamaUrl').value,
        ollamaModel: $('cfgOllamaModel').value,
        autoScanEnabled: $('cfgAutoScan').checked,
        geminiApiKey: $('cfgGeminiKey').value,
        openaiApiKey: $('cfgOpenaiKey').value,
        googleSheetsWebhookUrl: $('cfgSheetsUrl').value,
        autoSyncSheets: $('cfgAutoSync').checked
      };
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Lưu thất bại');
      state.settings = data.settings;
      $('cfgGeminiKey').value = '';
      $('cfgOpenaiKey').value = '';
      populateSettingsForm();
      renderSummary();
      closeModal('settingsModal');
      showToast('Đã lưu cấu hình AI Local (Ollama) & tự động quét!');
    } catch (err) {
      showToast(`Lỗi lưu cài đặt: ${err.message}`);
    }
  });

  $('btnCopyWebhook').addEventListener('click', async () => {
    await navigator.clipboard.writeText('http://127.0.0.1:3200/api/webhook/n8n');
    showToast('Đã copy URL Webhook n8n!');
  });

  $('btnCopyAppsScript').addEventListener('click', async () => {
    await navigator.clipboard.writeText(state.appsScriptCode);
    showToast('Đã copy mã Google Apps Script (.gs)!');
  });
}

bindEvents();
loadInitialData();
