/**
 * Google Apps Script — AI News Intelligence Database Connector
 * Cách cài đặt (2 phút):
 * 1. Mở Google Sheets -> Tạo trang tính tên "Daily_News_DB"
 * 2. Vào Tiện ích mở rộng (Extensions) -> Apps Script
 * 3. Dán toàn bộ code này -> Lưu -> Triển khai (Deploy) -> Ứng dụng web (Web App)
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy URL Web App dán vào mục "Kết nối Google Sheets" trong Daily News Dashboard hoặc n8n!
 */

const SHEET_NAME = 'Daily_News_DB';

const HEADERS = [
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

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#0f172a');
    headerRange.setFontColor('#f8fafc');
    sheet.setFrozenRows(1);
    applyVerificationFormatting(sheet);
  }
  return sheet;
}

function applyVerificationFormatting(sheet) {
  const range = sheet.getRange('F2:F2000');
  const rules = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Đã xác minh')
      .setBackground('#dcfce7')
      .setFontColor('#166534')
      .setRanges([range])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Đang được đưa tin')
      .setBackground('#fef3c7')
      .setFontColor('#92400e')
      .setRanges([range])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo('Chưa xác minh')
      .setBackground('#fee2e2')
      .setFontColor('#991b1b')
      .setRanges([range])
      .build()
  ];
  sheet.setConditionalFormatRules(rules);
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const topics = Array.isArray(payload.topics) ? payload.topics : [];
    const sheet = getOrCreateSheet();
    const today = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');

    // Index existing event IDs to avoid duplicates
    const lastRow = sheet.getLastRow();
    const existingIdToRow = {};
    if (lastRow > 1) {
      const ids = sheet.getRange(2, 3, lastRow - 1, 1).getValues();
      ids.forEach((row, idx) => {
        if (row[0]) existingIdToRow[String(row[0])] = idx + 2;
      });
    }

    let inserted = 0;
    let updated = 0;

    topics.forEach((t) => {
      const rowData = [
        t.date || today,
        t.rank || '',
        t.id || '',
        t.topicTitle || '',
        t.category || '',
        t.verificationStatus || 'Đang được đưa tin',
        t.trendStatus || '',
        t.priorityScore || 0,
        t.evidence?.uniqueOutletCount || 1,
        (t.evidence?.outlets || []).join(', '),
        t.recommendedFormat || '',
        t.contentIdea?.hook3s || '',
        (t.contentIdea?.titleOptions || []).join(' | '),
        t.contentIdea?.storyAngle || '',
        (t.verifiedFacts || []).join(' ; '),
        (t.unconfirmedDetails || []).join(' ; '),
        t.editorialGuardrail || '',
        (t.contentIdea?.searchKeywords || []).join(', '),
        (t.evidence?.articles || []).map((a) => a.url).filter(Boolean).slice(0, 3).join(' | '),
        t.productionStatus || 'Chờ duyệt'
      ];

      if (t.id && existingIdToRow[String(t.id)]) {
        sheet.getRange(existingIdToRow[String(t.id)], 1, 1, HEADERS.length).setValues([rowData]);
        updated++;
      } else {
        sheet.appendRow(rowData);
        inserted++;
      }
    });

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, inserted, updated, total: topics.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  try {
    const sheet = getOrCreateSheet();
    const values = sheet.getDataRange().getValues();
    if (values.length <= 1) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, rows: [] }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const headers = values[0];
    const rows = values.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, i) => {
        obj[h] = r[i];
      });
      return obj;
    });

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, count: rows.length, rows }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
