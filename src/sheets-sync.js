/**
 * Google Sheets Database Adapter
 * - Export chuẩn CSV UTF-8 BOM để mở trực tiếp trên Google Sheets / Excel không lỗi tiếng Việt
 * - Đẩy dữ liệu trực tiếp vào Google Sheets qua Apps Script Web App URL
 */

const SHEET_HEADERS = [
  'Ngày',
  'Xếp hạng',
  'Mã sự kiện',
  'Chủ đề',
  'Chuyên mục',
  'Trạng thái xác minh',
  'Xu hướng',
  'Điểm ưu tiên',
  'Số nguồn',
  'Nguồn dẫn chứng',
  'Định dạng video',
  'Hook 3s',
  'Tiêu đề đề xuất',
  'Góc kể chuyện',
  'Thông tin đã xác nhận',
  'Thông tin chưa rõ',
  'Cảnh báo biên tập',
  'Từ khóa tư liệu',
  'Link bài gốc',
  'Trạng thái sản xuất'
];

function csvCell(value) {
  const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function topicToSheetRow(topic, dateStr = new Date().toISOString().slice(0, 10)) {
  return [
    dateStr,
    topic.rank ?? '',
    topic.id ?? '',
    topic.topicTitle ?? '',
    topic.category ?? '',
    topic.verificationStatus ?? '',
    topic.trendStatus ?? '',
    topic.priorityScore ?? 0,
    topic.evidence?.uniqueOutletCount ?? 1,
    (topic.evidence?.outlets || []).join(', '),
    topic.recommendedFormat ?? '',
    topic.contentIdea?.hook3s ?? '',
    (topic.contentIdea?.titleOptions || []).join(' | '),
    topic.contentIdea?.storyAngle ?? '',
    (topic.verifiedFacts || []).join(' ; '),
    (topic.unconfirmedDetails || []).join(' ; '),
    topic.editorialGuardrail ?? '',
    (topic.contentIdea?.searchKeywords || []).join(', '),
    (topic.evidence?.articles || []).map((a) => a.url).filter(Boolean).slice(0, 3).join(' | '),
    topic.productionStatus || 'Chờ duyệt'
  ];
}

export function exportTopicsToCsv(topics = []) {
  const today = new Date().toISOString().slice(0, 10);
  const lines = [
    SHEET_HEADERS.map(csvCell).join(','),
    ...topics.map((t) => topicToSheetRow(t, today).map(csvCell).join(','))
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export async function pushTopicsToGoogleSheets(topics = [], webhookUrl = '') {
  if (!webhookUrl || !webhookUrl.startsWith('http')) {
    throw new Error('Chưa cấu hình Google Sheets Apps Script Web App URL hợp lệ.');
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: 'ai-news-intelligence-dashboard',
      syncedAt: new Date().toISOString(),
      topics
    })
  });

  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { ok: res.ok, raw: text.slice(0, 200) };
  }

  if (!res.ok || parsed.ok === false) {
    throw new Error(parsed.error || `Google Sheets sync failed (HTTP ${res.status})`);
  }

  return parsed;
}
