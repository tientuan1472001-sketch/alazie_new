# AI News Intelligence System (100% Local AI + n8n + Google Sheets)

Hệ thống AI tìm kiếm, gom sự kiện, kiểm chứng 3 cấp, chấm điểm ưu tiên và tự động dựng kịch bản video short mỗi ngày — chạy **100% Local miễn phí** với **Ollama** (hoặc cắm thêm Gemini/OpenAI API, n8n và Google Sheets tùy chọn).

---

## 1. Kiến trúc tổng thể 5 tầng

```
NGUỒN TIN (22 nguồn: Báo chính thống VN · TikTok Radar · Facebook Radar · Google Trends VN · YouTube VTV24)
        │
        ▼
BỘ ĐIỀU PHỐI (Local Collector / n8n Workflow 14 nodes)
(Thu thập định kỳ 07:00 · 12:00 · 18:00 · Lọc trùng · Gom cụm sự kiện tiếng Việt · Phân tầng nguồn Tier 1/2/3)
        │
        ▼
AI NEWS ANALYST (Ollama Local AI · Gemini API · OpenAI API · Local Editorial Engine)
(Phân loại 8 chuyên mục · Xu hướng · Kiểm chứng 3 cấp · Chấm điểm 100đ · Chọn Format · Đọc báo gốc & Viết kịch bản)
        │
        ▼
DATABASE (100% Local History data/history/YYYY-MM-DD.json + Google Sheets 20 cột + Xuất CSV UTF-8 BOM)
        │
        ▼
DAILY NEWS DASHBOARD (http://127.0.0.1:3200)
(Top 10 đáng làm nhất · Tab TikTok & MXH Viral · Google Trends · Kịch bản sẵn sàng thu âm · Tạo thư mục tư liệu)
```

---

## 2. Tính năng nổi bật

- **Thu thập đa nền tảng (22 nguồn):** VnExpress, Tuổi Trẻ, Thanh Niên, Dân Trí, Lao Động, VietNamNet, Kenh14, CafeF, Google News VN, Google Trends VN, YouTube VTV24, **TikTok Radar VN** và **Facebook Radar VN**.
- **Quét trực tiếp link video TikTok:** Dán URL TikTok (`tiktok.com/@.../video/...` hoặc `vt.tiktok.com/...`) → tự động lấy caption & tên kênh qua TikTok Official oEmbed API → đối chiếu chéo với báo chính thống trong ngày.
- **Nguyên tắc Kiểm chứng 3 cấp (Hard Verification Gate — chống biến tin đồn thành sự thật):**
  - `Đã xác minh` (`VERIFIED`): ≥ 2 báo chính thống Tier 1 xác nhận hoặc có phát ngôn/văn bản cơ quan chức năng.
  - `Đang được đưa tin` (`REPORTED`): Đã lên báo nhưng đang điều tra → bắt buộc rào chắn ngôn ngữ dẫn nguồn.
  - `Chưa xác minh` (`UNVERIFIED`): Chỉ xuất hiện trên TikTok/Facebook/Trends → khóa cứng, hạ điểm tin cậy, chuyển góc Fact-check cảnh báo.
- **Biên kịch tự động & AI Local (Ollama):**
  - Mỗi tin đều có sẵn lời đọc thu âm (voiceover) và bảng phân cảnh theo 3 nhịp linh hoạt (`Gọn nhanh 35–40s`, `Chuẩn giữ chân 45–55s`, `Phân tích sâu 65–80s`).
  - Nút **`AI Local viết kịch bản sắc nét`**: tự đọc nội dung chi tiết bài báo gốc và gọi **Ollama Local AI** trên máy (`qwen3-vl:4b-instruct`, `qwen2.5:7b`, `gemma3`...) để viết Hook 0–3s và kịch bản riêng trong ~12 giây (0đ mãi mãi).
- **Quản lý lịch sử & sản xuất:** Lưu lịch sử tin từng ngày trong `data/history/`, tạo thư mục tư liệu làm video kèm `brief-bien-tap.md` và `kich-ban-thu-am.txt`.

---

## 3. Hướng dẫn cài đặt & chạy nhanh (Zero npm dependencies!)

Yêu cầu: **Bun** (khuyên dùng) hoặc **Node.js 20+**, và tùy chọn **Ollama** nếu muốn dùng AI Local.

### Chạy trực tiếp trên máy
```bash
bun run start
# Hoặc bằng Node.js 20+:
node src/server.js
```
Mở trình duyệt tại: **http://127.0.0.1:3200**

### Chạy độc lập trên Windows (Tự khởi động cùng Windows)
- Chạy thử có cửa sổ dòng lệnh: click đúp `start-dashboard.bat`
- Cài **tự chạy ẩn cùng Windows + tạo Shortcut ngoài Desktop**: click đúp `install-windows-autostart.bat`
- Dừng server nền: click đúp `stop-dashboard.bat`

### Quét tin qua CLI & Chạy kiểm thử
```bash
bun run scan   # Quét 22 nguồn & xuất JSON + CSV
bun run test   # Chạy 5 bài kiểm thử pipeline (gom sự kiện, kiểm chứng 3 cấp, chấm điểm, CSV)
```

---

## 4. Tích hợp n8n & Google Sheets (Tùy chọn)

- **n8n Workflow:** Import file `n8n/ai-news-intelligence-workflow.json` (14 nodes) vào n8n, thiết lập `GEMINI_API_KEY` & `GOOGLE_SHEET_ID`.
- **Google Sheets:** Import `google-sheets/database-template.csv` hoặc dán `google-sheets/apps-script-sync.gs` vào **Extensions → Apps Script → Deploy → Web App**, rồi dán URL vào phần **Cài đặt & n8n** trên Dashboard.
