import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeText, extractTokens } from './clustering.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROMPT_PATH = path.resolve(__dirname, '../prompts/ai-news-analyst-prompt.md');

const SYSTEM_PROMPT = fs.existsSync(PROMPT_PATH)
  ? fs.readFileSync(PROMPT_PATH, 'utf8')
  : 'You are an expert Vietnamese News Editor AI. Return strict JSON.';

const CATEGORY_RULES = [
  {
    name: 'Pháp luật',
    keywords: [
      'khoi to', 'bat tam giam', 'cong an', 'dieu tra', 'lua dao', 'chiem doat',
      'toa an', 'tuyen an', 'phap luat', 'truy na', 'xet xu', 'tham nhung', 'ma tuy',
      'hanh hung', 'bao luc', 'xu phat', 'hinh su', 'bi can', 'bi cao', 'thu giu'
    ]
  },
  {
    name: 'Giao thông - Đô thị',
    keywords: [
      'giao thong', 'tai nan', 'den do', 'duong sat', 'cao toc', 'csgt', 'nong do con',
      'xe bon', 'xe tai', 'xe khach', 'un tac', 'metro', 'san bay', 'oto', 'xe may',
      'vuot den', 'chay xe', 'va cham', 'cau vuot', 'ngap lut', 'chay nha', 'pccc'
    ]
  },
  {
    name: 'Kinh tế - Tiêu dùng',
    keywords: [
      'gia vang', 'gia xang', 'chung khoan', 'ngan hang', 'lai suat', 'thue', 'bat dong san',
      'kinh te', 'doanh nghiep', 'tieu dung', 'thi truong', 'hang gia', 'luong toi thieu',
      'ti gia', 'usd', 'xuat khau', 'chinh sach', 'giam thue', 'tien dien', 'bhxh'
    ]
  },
  {
    name: 'Giải trí - Văn hóa',
    keywords: [
      'ca si', 'dien vien', 'hoa hau', 'showbiz', 'phim', 'concert', 'am nhac', 'nghe si',
      'rapper', 'tiktoker', 'kol', 'youtuber', 'dam cuoi', 'tranh cai', 'giai tri',
      'bong da', 'doi tuyen', 'the thao', 'u23', 'sea games', 'v-league'
    ]
  },
  {
    name: 'Công nghệ - AI',
    keywords: [
      'tri tue nhan tao', 'openai', 'gemini', 'chatgpt', 'apple', 'iphone', 'tesla',
      'an ninh mang', 'tan cong mang', 'lo du lieu', 'cong nghe', 'chip', 'ban dan',
      'mang xa hoi', 'facebook', 'tiktok', 'youtube', 'deepfake', 'robot'
    ]
  },
  {
    name: 'Y tế - Đời sống',
    keywords: [
      'benh vien', 'bac si', 'ngo doc', 'tham my', 'thuc pham', 'y te', 'dich benh',
      'suc khoe', 'thuoc gia', 'cap cuu', 'giao duc', 'hoc sinh', 'giao vien', 'truong hoc',
      'thi tot nghiep', 'tuyen sinh', 'hoc phi', 'bao', 'lu lut', 'thoi tiet', 'sat lo'
    ]
  },
  {
    name: 'Quốc tế',
    keywords: [
      'my', 'trung quoc', 'nga', 'ukraine', 'nhat ban', 'han quoc', 'thai lan', 'cairo',
      'ai cap', 'chau au', 'lien hop quoc', 'tong thong', 'thu tuong nuoc ngoai', 'israel',
      'dong dat', 'quoc te', 'the gioi'
    ]
  }
];

const OFFICIAL_VERIFIED_SIGNALS = [
  'khoi to', 'bat tam giam', 'tuyen an', 'ban hanh', 'chinh thuc', 'xac nhan',
  'cong bo', 'thong bao chinh thuc', 'quyet dinh xu phat', 'ket luan dieu tra',
  'ubnd', 'bo y te', 'bo giao thong', 'bo cong an', 'bo giao duc', 'bo tai chinh',
  'cuc csgt', 'so y te', 'so giao duc', 'chinh phu', 'quoc hoi', 'toa an nhan dan',
  'vien kiem sat', 'da xu ly', 'thong tin chinh thuc'
];

const UNCERTAIN_REPORTING_SIGNALS = [
  'nghi van', 'nghi pham', 'nghi ngo', 'dang dieu tra', 'dang xac minh',
  'xac minh lam ro', 'buoc dau', 'chua ro nguyen nhan', 'chua ro', 'lan truyen',
  'xon xao', 'tin don', 'tranh cai', 'to cao', 'phan anh', 'cho rang', 'nghi',
  'clip ghi lai', 'mang xa hoi', 'thong tin ban dau', 'dang lam ro', 'duoc cho la'
];

const SOCIAL_STORY_SIGNALS = [
  'cuu nguoi', 'can ngan', 'hanh dong dep', 'xuc dong', 'nhan van', 'tranh cai',
  'dam cuoi', 'gia dinh', 'hoc sinh', 'giao vien', 'cong dong mang', 'cau chuyen',
  'nghe si', 'ca si', 'nguoi dan', 'tu thien', 'tam long', 'bat ngo', 'khoanh khac'
];

const EXPLAINER_SIGNALS = [
  'quy dinh moi', 'chinh sach', 'luat', 'nghi dinh', 'muc phat', 'thue', 'lai suat',
  'gia vang', 'gia xang', 'bhxh', 'tuyen sinh', 'lua dao', 'thu doan', 'canh bao',
  'vi sao', 'nguyen nhan', 'tac dong', 'anh huong', 'tri tue nhan tao', 'an ninh mang',
  'bien dong', 'tang gia', 'giam gia', 'kinh te', 'tham my'
];

const HIGH_IMPACT_SIGNALS = [
  'nguoi dan', 'muc phat', 'den do', 'giao thong', 'lua dao', 'canh bao', 'chay',
  'ngo doc', 'suc khoe', 'gia xang', 'gia vang', 'luong', 'thue', 'hoc sinh', 'an toan',
  'dien', 'bao', 'ngap', 'khoi to', 'cuu nguoi', 'tham my', 'thuc pham', 'duong sat'
];

const HIGH_VISUAL_SIGNALS = [
  'clip', 'camera', 'hien truong', 'chay', 'tai nan', 'cuu nguoi', 'duong sat',
  'giao thong', 'khoanh khac', 'bat giu', 'kham xet', 'bieu do', 'tang manh',
  'thu giu', 'cong truong', 'ngap', 'bao', 'video', 'hinh anh'
];

function countMatches(normText, list) {
  let count = 0;
  const matched = [];
  for (const kw of list) {
    if (normText.includes(kw)) {
      count++;
      matched.push(kw);
    }
  }
  return { count, matched };
}

function detectCategory(cluster, normAll) {
  let bestCat = cluster.categoryHint && cluster.categoryHint !== 'Xu hướng' ? cluster.categoryHint : 'Xã hội';
  let bestScore = 0;

  for (const rule of CATEGORY_RULES) {
    const { count } = countMatches(normAll, rule.keywords);
    const hintBonus = cluster.categoryHint === rule.name ? 0.6 : 0;
    const score = count + hintBonus;
    if (score > bestScore && count > 0) {
      bestScore = score;
      bestCat = rule.name;
    }
  }

  return bestCat;
}

function assessTrend(cluster) {
  const now = Date.now();
  const lastSeenMs = Date.parse(cluster.lastSeenAt) || now;
  const hoursSinceLast = Math.max(0, (now - lastSeenMs) / 3600000);
  const recent6hCount = cluster.articles.filter((a) => {
    const ms = Date.parse(a.publishedAt);
    return !Number.isNaN(ms) && now - ms <= 6 * 3600000;
  }).length;

  if (
    cluster.hasGoogleTrends ||
    (cluster.uniqueOutletCount >= 3 && hoursSinceLast <= 6) ||
    recent6hCount >= 3 ||
    (cluster.uniqueOutletCount >= 2 && hoursSinceLast <= 3)
  ) {
    const reasons = [];
    if (cluster.uniqueOutletCount >= 2) reasons.push(`${cluster.uniqueOutletCount} nguồn cùng đưa tin`);
    if (recent6hCount >= 2) reasons.push(`${recent6hCount} bài mới trong 6 giờ qua`);
    if (cluster.hasGoogleTrends) {
      reasons.push(`đang lọt Google Trends VN${cluster.approxTraffic ? ` (${cluster.approxTraffic})` : ''}`);
    }
    return {
      trendStatus: 'Đang tăng',
      trendReason: reasons.length ? reasons.join(', ') + '.' : 'Tin mới phát sinh trong vài giờ gần nhất, tốc độ lan truyền tăng nhanh.'
    };
  }

  if (hoursSinceLast <= 18) {
    return {
      trendStatus: 'Ổn định',
      trendReason: `Độ phủ duy trì ổn định từ ${cluster.uniqueOutletCount} nguồn trong 18 giờ qua, vẫn còn dư địa khai thác góc phân tích.`
    };
  }

  return {
    trendStatus: 'Giảm quan tâm',
    trendReason: `Bài cập nhật gần nhất đã cách đây ${Math.round(hoursSinceLast)} giờ, phù hợp góc tổng hợp hoặc nhìn lại thay vì đưa tin nóng.`
  };
}

/**
 * HARD 3-TIER VERIFICATION GATE
 * Luôn chạy để đảm bảo tuyệt đối không biến thông tin lan truyền thành sự thật.
 */
export function evaluateVerificationRules(cluster, normAll) {
  const tier1Count = cluster.tier1Outlets.length;
  const tier2Count = cluster.tier2Outlets.length;
  const tier3Count = cluster.tier3Outlets.length;

  const officialHits = countMatches(normAll, OFFICIAL_VERIFIED_SIGNALS);
  const uncertainHits = countMatches(normAll, UNCERTAIN_REPORTING_SIGNALS);

  // Rule 1: Chỉ có nguồn Tier 3 (MXH / Google Trends / nguồn không rõ) -> CHƯA XÁC MINH
  if (tier1Count === 0 && tier2Count === 0) {
    return {
      verificationStatus: 'Chưa xác minh',
      verificationCode: 'UNVERIFIED',
      verifiedFacts: [
        `Tín hiệu mới chỉ ghi nhận từ ${cluster.outlets.join(', ')} (nhóm mạng xã hội/xu hướng, chưa có báo chí chính thống kiểm chứng).`
      ],
      unconfirmedDetails: [
        'Chưa có xác nhận từ cơ quan chức năng hoặc cơ quan báo chí chính thống.',
        'Tính xác thực của diễn biến, bối cảnh và nhân vật liên quan vẫn chưa được kiểm chứng độc lập.'
      ],
      editorialGuardrail:
        'CẢNH BÁO NGHIÊM NGẶT: Không đưa tin này như một sự thật đã xảy ra. Chỉ theo dõi chờ báo chính thống xác nhận, hoặc nếu làm video phân tích hiện tượng mạng thì PHẢI nhấn mạnh rõ "thông tin lan truyền, chưa được kiểm chứng".'
    };
  }

  // Rule 2: Đã xác minh -> Có >= 2 báo Tier 1 xác nhận cùng sự kiện (không nặng yếu tố tin đồn/nghi vấn)
  //         HOẶC >= 1 báo Tier 1 trích dẫn quyết định/phát ngôn chính thức của cơ quan chức năng và không bị chi phối bởi nghi vấn
  const isStronglyVerified =
    (tier1Count >= 2 && uncertainHits.count <= 1) ||
    (tier1Count >= 1 && officialHits.count >= 2 && uncertainHits.count === 0) ||
    (tier1Count >= 3 && officialHits.count >= 1);

  if (isStronglyVerified) {
    const verifiedFacts = [
      `Sự kiện được xác nhận đồng thời bởi ${tier1Count} nguồn báo chính thống: ${cluster.tier1Outlets.slice(0, 4).join(', ')}.`
    ];
    if (officialHits.count > 0) {
      verifiedFacts.push(`Có dữ kiện từ nguồn/cơ quan chức năng hoặc thông báo chính thức (${officialHits.matched.slice(0, 3).join(', ')}).`);
    }

    const unconfirmedDetails = [];
    if (uncertainHits.count > 0) {
      unconfirmedDetails.push(`Một số chi tiết liên quan (${uncertainHits.matched.slice(0, 2).join(', ')}) vẫn cần bám sát cập nhật tiếp theo từ cơ quan chức năng.`);
    } else {
      unconfirmedDetails.push('Các diễn biến phát sinh tiếp theo (nếu có) vẫn cần kiểm tra lại trước giờ lên sóng.');
    }

    return {
      verificationStatus: 'Đã xác minh',
      verificationCode: 'VERIFIED',
      verifiedFacts,
      unconfirmedDetails,
      editorialGuardrail:
        'Có thể sản xuất video ngay. Dẫn rõ nguồn báo chính thống/cơ quan chức năng cho mọi số liệu và quyết định; không suy diễn vượt quá dữ kiện đã công bố.'
    };
  }

  // Rule 3: Đang được đưa tin -> Đã lên báo (Tier 1 hoặc Tier 2) nhưng đang điều tra / mới 1 nguồn / còn nghi vấn
  const newsOutlets = [...cluster.tier1Outlets, ...cluster.tier2Outlets];
  const verifiedFacts = [
    `Sự việc đã xuất hiện trên báo điện tử (${newsOutlets.slice(0, 4).join(', ')}).`
  ];
  if (officialHits.count > 0) {
    verifiedFacts.push(`Đã ghi nhận một phần thông tin ban đầu liên quan tới: ${officialHits.matched.slice(0, 3).join(', ')}.`);
  }

  const unconfirmedDetails = [];
  if (uncertainHits.count > 0) {
    unconfirmedDetails.push(`Bài viết có dấu hiệu sự việc đang diễn biến hoặc chưa có kết luận cuối (${uncertainHits.matched.slice(0, 3).join(', ')}).`);
  }
  if (tier1Count < 2) {
    unconfirmedDetails.push(`Mới chỉ ghi nhận ${tier1Count} báo chính thống Tier 1 đưa tin — cần đối chiếu thêm nguồn độc lập trước khi khẳng định chi tiết nhạy cảm.`);
  }
  if (tier3Count > 0) {
    unconfirmedDetails.push('Có kèm tín hiệu bàn tán từ mạng xã hội — tuyệt đối tách bạch dữ kiện báo chí và lời đồn trên mạng.');
  }

  return {
    verificationStatus: 'Đang được đưa tin',
    verificationCode: 'REPORTED',
    verifiedFacts,
    unconfirmedDetails,
    editorialGuardrail:
      'BẮT BUỘC DÙNG NGÔN NGỮ DẪN NGUỒN: "Theo thông tin ban đầu từ báo...", "Cơ quan chức năng đang xác minh làm rõ...". Không kết luận nguyên nhân, không quy kết lỗi hay tội danh khi chưa có thông báo chính thức.'
  };
}

function recommendFormat(cluster, category, normAll, verification) {
  const storyScore = countMatches(normAll, SOCIAL_STORY_SIGNALS).count;
  const explainerScore = countMatches(normAll, EXPLAINER_SIGNALS).count;

  if (
    category === 'Kinh tế - Tiêu dùng' ||
    category === 'Công nghệ - AI' ||
    explainerScore >= 2 ||
    (category === 'Pháp luật' && normAll.includes('lua dao'))
  ) {
    return {
      recommendedFormat: 'News Explainer',
      formatReason:
        'Chủ đề có nhiều lớp thông tin (chính sách, nguyên nhân, tác động hoặc thủ đoạn cảnh báo) — làm dạng Explainer 1.5–3 phút giúp khán giả hiểu bản chất và tăng tỷ lệ lưu/chia sẻ.'
    };
  }

  if (
    storyScore >= 2 ||
    category === 'Giải trí - Văn hóa' ||
    (verification.verificationCode === 'UNVERIFIED')
  ) {
    return {
      recommendedFormat: 'Social Storytelling',
      formatReason:
        verification.verificationCode === 'UNVERIFIED'
          ? 'Thông tin chưa được xác minh nên không làm tin cứng; nếu khai thác chỉ nên kể góc nhìn hiện tượng mạng xã hội & cách kiểm chứng.'
          : 'Sự việc giàu cảm xúc, yếu tố con người hoặc góc nhìn xã hội đa chiều — phù hợp dạng kể chuyện 60–120 giây để tạo đồng cảm và thảo luận.'
    };
  }

  return {
    recommendedFormat: 'News Shorts',
    formatReason:
      'Sự kiện thời sự nóng, diễn biến rõ ràng, dễ truyền tải trong 35–60 giây để bắt kịp tốc độ cập nhật tin tức trong ngày.'
  };
}

function computePriorityScore(cluster, category, normAll, trend, verification) {
  // 1. Heat & Coverage (max 25)
  let heat = Math.min(16, cluster.uniqueOutletCount * 4 + (cluster.articleCount > cluster.uniqueOutletCount ? 2 : 0));
  if (cluster.hasGoogleTrends) heat += 6;
  if (trend.trendStatus === 'Đang tăng') heat += 5;
  else if (trend.trendStatus === 'Ổn định') heat += 2;
  heat = Math.min(25, Math.max(4, Math.round(heat)));

  // 2. Public Impact (max 25)
  const impactHits = countMatches(normAll, HIGH_IMPACT_SIGNALS).count;
  let impact = 10 + impactHits * 3.5;
  if (['Xã hội', 'Pháp luật', 'Giao thông - Đô thị', 'Kinh tế - Tiêu dùng', 'Y tế - Đời sống'].includes(category)) {
    impact += 3;
  }
  impact = Math.min(25, Math.max(8, Math.round(impact)));

  // 3. Engagement & Retention (max 20)
  const storyHits = countMatches(normAll, SOCIAL_STORY_SIGNALS).count;
  const explainerHits = countMatches(normAll, EXPLAINER_SIGNALS).count;
  let engagement = 9 + Math.min(6, (storyHits + explainerHits) * 2) + (cluster.platforms.length >= 2 ? 3 : 0);
  if (cluster.hasGoogleTrends) engagement += 2;
  engagement = Math.min(20, Math.max(7, Math.round(engagement)));

  // 4. Verification Confidence (max 15) — penalize unverified heavily so rumors don't top the list!
  let credibility = 4;
  if (verification.verificationCode === 'VERIFIED') {
    credibility = Math.min(15, 12 + Math.min(3, cluster.tier1Outlets.length));
  } else if (verification.verificationCode === 'REPORTED') {
    credibility = cluster.tier1Outlets.length >= 1 ? 10 : 8;
  } else {
    credibility = 3;
  }

  // 5. Visual Potential (max 15)
  const visualHits = countMatches(normAll, HIGH_VISUAL_SIGNALS).count;
  let visualPotential = 7 + Math.min(6, visualHits * 2) + (cluster.imageUrl ? 2 : 0);
  visualPotential = Math.min(15, Math.max(6, Math.round(visualPotential)));

  // Demote routine daily weather forecasts (unless severe storm/flood) so genuine hot stories lead Top 10!
  const lowerTitleOnly = (cluster.representativeTitle || '').toLowerCase();
  const isRoutineWeather =
    (lowerTitleOnly.includes('dự báo thời tiết') || lowerTitleOnly.includes('thời tiết hôm nay')) &&
    !/(cơn bão|áp thấp|lũ lụt|lũ quét|sạt lở|siêu bão)/i.test(lowerTitleOnly);
  if (isRoutineWeather) {
    impact = Math.max(6, impact - 14);
    engagement = Math.max(5, engagement - 10);
  }

  const priorityScore = heat + impact + engagement + credibility + visualPotential;

  const reasons = [];
  if (cluster.uniqueOutletCount >= 2) reasons.push(`được ${cluster.uniqueOutletCount} nguồn cùng đưa tin`);
  if (cluster.hasGoogleTrends) reasons.push('đang nằm trong nhóm tìm kiếm nổi bật Google Trends');
  if (verification.verificationCode === 'VERIFIED') reasons.push('độ tin cậy xác minh cao, an toàn lên sóng ngay');
  else if (verification.verificationCode === 'REPORTED') reasons.push('cần dẫn nguồn cẩn trọng vì sự việc đang tiếp tục diễn biến');
  else reasons.push('điểm bị hạ do chưa có nguồn báo chính thống xác nhận');

  return {
    scoreBreakdown: { heat, impact, engagement, credibility, visualPotential },
    priorityScore,
    priorityReason: `Đạt ${priorityScore}/100 điểm vì ${reasons.join('; ')}.`
  };
}

function buildEditorialIdeas(cluster, category, verification, formatInfo) {
  const cleanTitle = cluster.representativeTitle.replace(/\s+/g, ' ').trim();
  const shortTopic = cleanTitle.length > 82 ? `${cleanTitle.slice(0, 79)}...` : cleanTitle;
  const primarySource = cluster.tier1Outlets[0] || cluster.outlets[0] || 'báo chí';

  const keywords = extractTokens(cleanTitle).slice(0, 5);
  const searchKeywords = [
    keywords.slice(0, 3).join(' '),
    `${keywords.slice(0, 2).join(' ')} ${category.toLowerCase()}`,
    `${cleanTitle.split(/[.,:–-]/)[0].trim().slice(0, 42)}`
  ].filter(Boolean);

  if (verification.verificationCode === 'UNVERIFIED') {
    return {
      hook3s: `Mạng xã hội đang lan truyền rầm rộ chuyện "${shortTopic}" — nhưng khoan tin vội, thực hư đến giờ đã có nguồn nào xác nhận chưa?`,
      titleOptions: [
        `Thực hư thông tin đang lan truyền: ${shortTopic}`,
        `Khoan chia sẻ vội vụ "${shortTopic}" khi chưa rõ 2 điểm này`,
        `Kiểm chứng tin nóng MXH hôm nay: ${shortTopic}`
      ],
      storyAngle:
        'Không chạy theo tin đồn. Đứng ở góc nhìn kiểm chứng (Fact-check / Media Literacy): chỉ ra thông tin xuất phát từ đâu, vì sao dễ gây hiểu lầm và đang thiếu xác nhận nào từ cơ quan chức năng.',
      outline: [
        '0-4s (Hook cảnh tỉnh): Nêu chủ đề đang lan truyền và đặt dấu hỏi về độ xác thực.',
        '4-20s (Hiện trạng thông tin): Nói rõ tín hiệu mới chỉ xuất hiện trên MXH/xu hướng tìm kiếm, chưa có báo chính thống xác nhận.',
        '20-45s (Điểm còn bỏ ngỏ): Liệt kê 2-3 câu hỏi chưa có căn cứ cần chờ cơ quan chức năng làm rõ.',
        '45-60s (Kết): Nhắc khán giả kiểm chứng trước khi chia sẻ & hẹn cập nhật ngay khi có thông tin chính thức.'
      ],
      ctaQuestion: 'Bạn đã thấy thông tin này trên mạng chưa? Theo bạn nên chờ xác minh chính thức thế nào trước khi chia sẻ?',
      searchKeywords
    };
  }

  if (verification.verificationCode === 'REPORTED') {
    return {
      hook3s: `Theo thông tin mới nhất từ ${primarySource}, sự việc "${shortTopic}" đang được cơ quan chức năng làm rõ — đây là những gì đã biết tính đến lúc này.`,
      titleOptions: [
        `Diễn biến mới nhất: ${shortTopic}`,
        `Vụ "${shortTopic}": Điều gì đã rõ và điều gì đang chờ xác minh?`,
        `Toàn cảnh ban đầu vụ ${shortTopic} (Cập nhật từ ${primarySource})`
      ],
      storyAngle:
        'Tách bạch cực rõ 2 phần "Đã ghi nhận trên báo chí" và "Đang chờ cơ quan chức năng kết luận" — giúp kênh xây uy tín biên tập sắc sảo, không giật tít cảm tính.',
      outline: [
        `0-3s (Hook dẫn nguồn): Mở thẳng vào sự việc đang gây chú ý theo ghi nhận của ${primarySource}.`,
        '3-22s (Dữ kiện ban đầu): Tóm gọn 3 mốc thông tin chính đã được báo chí đưa tin (ai, ở đâu, diễn biến gì).',
        '22-45s (Ranh giới kiểm chứng): Nói rõ điểm nào chưa có kết luận chính thức & góc ảnh hưởng tới người dân/khán giả.',
        '45-60s (Kết mở): Đặt câu hỏi góc nhìn và hẹn cập nhật khi có kết luận chính thức.'
      ],
      ctaQuestion: 'Bạn nhìn nhận thế nào về sự việc này và mong cơ quan chức năng sớm làm rõ chi tiết nào nhất?',
      searchKeywords
    };
  }

  // VERIFIED
  const formatHooks = {
    'News Shorts': `Chính thức xác nhận hôm nay: ${shortTopic} — tóm gọn trong 45 giây những điểm quan trọng nhất bạn cần biết.`,
    'News Explainer': `Vì sao vụ "${shortTopic}" đang được ${cluster.uniqueOutletCount} tờ báo đồng loạt đưa tin, và nó ảnh hưởng trực tiếp gì đến chúng ta?`,
    'Social Storytelling': `Đằng sau câu chuyện "${shortTopic}" đang khiến nhiều người bàn tán hôm nay là một chi tiết rất đáng suy ngẫm...`
  };

  return {
    hook3s: formatHooks[formatInfo.recommendedFormat] || formatHooks['News Shorts'],
    titleOptions: [
      `${shortTopic}: Toàn bộ diễn biến đã xác nhận`,
      `Vì sao "${shortTopic}" đang gây chú ý lớn hôm nay?`,
      `Bài học & điểm đáng chú ý từ vụ ${shortTopic}`
    ],
    storyAngle:
      formatInfo.recommendedFormat === 'News Explainer'
        ? 'Đi sâu vào "Nguyên nhân → Hệ quả → Người xem cần làm gì", biến tin thời sự thành kiến thức thiết thực dễ lưu lại.'
        : formatInfo.recommendedFormat === 'Social Storytelling'
          ? 'Tập trung vào khoảnh khắc đắt giá nhất của câu chuyện và góc nhìn đời sống gần gũi để khán giả thấy mình trong đó.'
          : 'Kể gọn theo cấu trúc 3 nhịp nhanh (Chuyện gì vừa xảy ra → Chi tiết đắt giá đã xác nhận → Tác động / Bài học rút ra).',
    outline: [
      '0-3s (Hook): Chốt ngay thông tin đã xác nhận kèm điểm gây chú ý mạnh nhất.',
      `3-20s (Dữ kiện xác thực): Trình bày diễn biến cốt lõi trích dẫn ${cluster.tier1Outlets.slice(0, 2).join(' & ')}.`,
      '20-45s (Góc khai thác riêng): Giải thích bối cảnh, tác động thực tế hoặc bài học cảnh giác cho người xem.',
      '45-60s (CTA): Đặt câu hỏi mở kéo bình luận văn minh.'
    ],
    ctaQuestion: 'Góc nhìn của bạn về câu chuyện này là gì? Để lại bình luận bên dưới để cùng trao đổi nhé!',
    searchKeywords
  };
}

function cleanSentence(text = '') {
  return String(text)
    .replace(/\s+/g, ' ')
    .replace(/^[-–—•·:\s]+/, '')
    .trim();
}

function ensurePeriod(text = '') {
  const s = cleanSentence(text);
  if (!s) return '';
  return /[.!?…]$/.test(s) ? s : `${s}.`;
}

function sentenceSimilarity(a = '', b = '') {
  const ta = new Set(extractTokens(a));
  const tb = new Set(extractTokens(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter++;
  return (2 * inter) / (ta.size + tb.size);
}

const TRAILING_OUTLET_REGEX = /\s+(?:Báo\s+[A-ZÀ-Ỹ][^\n,.!?]{1,35}|VnExpress|Tuổi Trẻ|Thanh Niên|Dân trí|Dân Trí|VietNamNet|Lao Động|CafeBiz|CafeF|Kenh14|Soha|Znews|Tiền Phong|Người Lao Động|VTV24|VTV)\s*$/i;

function cleanNewsText(raw = '') {
  return cleanSentence(
    String(raw)
      .replace(/^\([^)]{2,28}\)\s*[-–—:]\s*/i, '')
      .replace(/^(TTO|VNE|NLĐO|Dân trí|Thanh Niên|VietNamNet|Lao Động|Video|Ảnh|Clip)\s*[-–—:]\s*/i, '')
      .replace(/^(Video|Clip|Ảnh)\s*:\s*/i, '')
      .replace(/\s*\|\s*VTV24\s*$/i, '')
      .replace(TRAILING_OUTLET_REGEX, '')
  );
}

function extractGroundedFacts(cluster, mainTitle = '') {
  const facts = [];
  const acceptedTexts = [];
  if (mainTitle) acceptedTexts.push(cleanNewsText(mainTitle));
  const articles = cluster?.articles || [];

  const rawCandidates = [];
  for (const a of articles) {
    if (a.description && a.description.length >= 25) {
      const cleaned = cleanNewsText(a.description);
      // Skip mashed Google News multi-headline descriptions that contain multiple "Báo ..." names inside
      const outletMentions = (cleaned.match(/Báo\s+[A-ZÀ-Ỹ]/g) || []).length;
      if (outletMentions >= 2) continue;

      const parts = cleaned.split(/(?<=[.!?])\s+/);
      for (const p of parts) {
        const s = cleanNewsText(p);
        if (s.length >= 24 && !s.startsWith('Từ khóa Google Trends') && !s.startsWith('Từ khóa đang tăng')) {
          rawCandidates.push({ text: s, outlet: a.outlet, tier: a.tier, isDesc: true });
        }
      }
    }
  }
  for (const a of articles) {
    if (a.title && a.title.length >= 22) {
      const cleanT = cleanNewsText(a.title);
      rawCandidates.push({ text: cleanT, outlet: a.outlet, tier: a.tier, isDesc: false });
    }
  }

  for (const c of rawCandidates) {
    const isDuplicate = acceptedTexts.some((prev) => sentenceSimilarity(prev, c.text) >= 0.52);
    if (isDuplicate) continue;
    acceptedTexts.push(c.text);
    facts.push(c);
    if (facts.length >= 5) break;
  }

  return facts;
}

function hasAnyPhrase(lowerText, phrases) {
  return phrases.some((p) => lowerText.includes(p));
}

function trimToHookClause(text = '', maxLen = 96) {
  const s = cleanNewsText(text).replace(/[.!?]+$/, '');
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return lastSpace > 45 ? cut.slice(0, lastSpace) : cut;
}

/**
 * Concrete Visual Hook (0-3s):
 * KHÔNG BAO GIỜ mở bằng câu chung chung kiểu "Một vụ việc...", "Một sự việc...".
 * Luôn kéo HÌNH ẢNH / HÀNH ĐỘNG / CON SỐ CỤ THỂ của chính bài viết ra ngay 2 giây đầu + cú bẻ lái giữ chân!
 */
function craftRetentionHook(cleanTitle, grounded, verificationCode) {
  const titleCore = cleanNewsText(cleanTitle).replace(/[.!?]+$/, '');
  const lt = titleCore.toLowerCase();
  const firstDetail = grounded[0]?.text ? cleanNewsText(grounded[0].text) : '';

  if (verificationCode === 'UNVERIFIED') {
    const core = trimToHookClause(titleCore, 72);
    return `"${core}" đang lan truyền chóng mặt trên mạng xã hội — nhưng sự thật phía sau đã có nguồn nào kiểm chứng chưa?`;
  }

  // Pattern 1: "Danh tính đối tượng [HÀNH ĐỘNG]..." -> Đưa thẳng hành động ra 2 giây đầu!
  const identityMatch = titleCore.match(/^(?:Danh tính|Chân dung|Lộ diện)\s+(?:đối tượng|nghi phạm|nam thanh niên|người đàn ông|tài xế|kẻ)\s+(.+)$/i);
  if (identityMatch && identityMatch[1]) {
    const action = identityMatch[1].trim();
    const capAction = action.charAt(0).toUpperCase() + action.slice(1);
    return `${capAction} — và không lâu sau, danh tính thật sự của kẻ gây án đã bị công an lần ra.`;
  }

  // Pattern 2: "Công an xác minh clip [HÀNH ĐỘNG]..." -> Đưa thẳng hình ảnh trong clip ra đầu!
  const clipMatch = titleCore.match(/^(?:Công an|Cơ quan chức năng)?\s*(?:xác minh|vào cuộc làm rõ|điều tra)\s+(?:clip|vụ)\s+(.+)$/i);
  if (clipMatch && clipMatch[1]) {
    const action = clipMatch[1].trim();
    const capAction = action.charAt(0).toUpperCase() + action.slice(1);
    return `${capAction} — đoạn clip đang khiến mạng xã hội xôn xao và công an đã chính thức vào cuộc xác minh.`;
  }

  // Pattern 3: "Tạm giữ / Khởi tố / Bắt [AI + HÀNH ĐỘNG]" -> Đưa thẳng hành vi gây sốc ra trước, kết cục pháp lý làm cú chốt!
  const arrestMatch = titleCore.match(/^(?:Tạm giữ(?:\s+hình sự)?|Khởi tố|Bắt(?:\s+tạm giam)?)\s+(.+)$/i);
  if (arrestMatch && arrestMatch[1]) {
    const subjectAction = trimToHookClause(arrestMatch[1], 88);
    const cap = subjectAction.charAt(0).toUpperCase() + subjectAction.slice(1);
    return `${cap} — và cái kết pháp lý đã ập đến ngay sau khi cơ quan công an vào cuộc.`;
  }

  // Pattern 4: Tiêu đề đã có câu hỏi sẵn (VD: "Shark Thủy khai..., luật sư nói gì?")
  if (cleanTitle.includes('?')) {
    return `${cleanNewsText(cleanTitle)} Câu trả lời ngay sau đó đang khiến rất nhiều người phải chú ý.`;
  }

  // Pattern 5: Có dấu phẩy tách [Hành động cụ thể], [Hệ quả/Con số] (chỉ áp dụng khi vế 2 không phải câu hỏi)
  const commaParts = titleCore.split(/,\s+/);
  if (commaParts.length === 2 && commaParts[0].length >= 18 && commaParts[1].length >= 14 && !/\b(nói gì|ra sao|thế nào|vì sao)\b/i.test(commaParts[1])) {
    return `${commaParts[0]} — và điều xảy ra ngay sau đó là ${commaParts[1].charAt(0).toLowerCase() + commaParts[1].slice(1)}.`;
  }

  // Pattern 6: Cứu người / Đường sắt -> Kéo ngay khoảnh khắc cứu người + chi tiết mới nhất
  if (hasAnyPhrase(lt, ['cứu người', 'đường sắt', 'tàu hỏa'])) {
    return `Lao vào đường ray cứu người bất tỉnh ngay trước mũi tàu hỏa — và phần thưởng đặc biệt dành cho người đàn ông này vừa được công bố.`;
  }

  // Pattern 7: Gậy bóng chày / hành hung / va chạm
  if (hasAnyPhrase(lt, ['gậy bóng chày', 'đuổi đánh', 'đấm liên tiếp', 'đánh người'])) {
    return `${trimToHookClause(titleCore, 84)} — chỉ từ một va chạm trên đường, hành động mất kiểm soát này đã phải trả giá đắt.`;
  }

  // Pattern 8: Nổ khí gas / Cháy lớn
  if (hasAnyPhrase(lt, ['nổ khí gas', 'cháy lớn', 'cháy nhà', 'cháy kho', 'cháy công ty', 'cháy xưởng'])) {
    return `${trimToHookClause(titleCore, 88)} — hiện trường tan hoang ngay giữa khu dân cư khiến cả khu vực bàng hoàng.`;
  }

  // Pattern 9: Giá vàng / Kinh tế / Bitcoin
  if (hasAnyPhrase(lt, ['giá vàng', 'giá xăng', 'giá btc', 'bitcoin', 'lãi suất'])) {
    return `${trimToHookClause(titleCore, 88)} — đà biến động này đang tác động trực tiếp thế nào đến túi tiền của bạn?`;
  }

  // Pattern 10: Fallback cụ thể — luôn bắt đầu bằng CHÍNH HÌNH ẢNH / SỰ KIỆN CỦA BÀI VIẾT + cú giữ chân!
  const concrete = trimToHookClause(firstDetail && firstDetail.length <= 92 ? firstDetail : titleCore, 88);
  if (verificationCode === 'REPORTED') {
    return `${concrete} — nhưng điều nhiều người chưa biết là vụ việc đến lúc này đã được xác minh đến đâu?`;
  }
  return `${concrete} — và chi tiết đáng chú ý nhất lại nằm ở diễn biến phía sau câu chuyện này.`;
}

function craftEditorialAngle(lowerTitle, category, verificationCode) {
  if (verificationCode === 'UNVERIFIED') {
    return 'Khi một câu chuyện chưa có căn cứ rõ ràng lan truyền quá nhanh, việc vội vàng tin hoặc chia sẻ tiếp rất dễ vô tình làm sai lệch sự thật và ảnh hưởng đến những người liên quan.';
  }
  if (hasAnyPhrase(lowerTitle, ['cứu người', 'đường sắt', 'tàu hỏa'])) {
    return 'Đằng sau hành động dũng cảm kịp thời ấy, câu chuyện cũng nhắc lại một thực tế rất rõ: chỉ một phút bất cẩn khi qua đường sắt có thể đổi bằng ranh giới sinh tử.';
  }
  if (hasAnyPhrase(lowerTitle, ['cướp', 'cầm dao', 'sát hại', 'chém'])) {
    return 'Sự việc một lần nữa gióng lên hồi chuông cảnh giác về an toàn tại các cửa hàng, khu dân cư — đồng thời cho thấy mọi hành vi manh động đều khó thoát khỏi sự xử lý nghiêm minh của pháp luật.';
  }
  if (hasAnyPhrase(lowerTitle, ['lạng lách', 'bốc đầu', 'đăng tiktok'])) {
    return 'Chạy theo lượt xem trên mạng xã hội bằng những hành vi nguy hiểm giữa đường phố không chỉ đe dọa tính mạng người xung quanh mà còn tự để lại bằng chứng để cơ quan chức năng xử phạt.';
  }
  if (hasAnyPhrase(lowerTitle, ['gậy bóng chày', 'đuổi đánh', 'đấm liên tiếp', 'tông ngã', 'csgt'])) {
    return 'Dù mâu thuẫn ban đầu xuất phát từ đâu, việc mất kiểm soát hành vi khi tham gia giao thông không chỉ gây nguy hiểm cho người xung quanh mà còn đẩy chính người trong cuộc vào vòng lao lý.';
  }
  if (hasAnyPhrase(lowerTitle, ['lừa đảo', 'lừa bán', 'giả mạo', 'hóa đơn'])) {
    return 'Nhìn rộng hơn, những vụ việc kiểu này thường đánh trúng tâm lý chuộng hàng gắn mác cao cấp hoặc lợi nhuận nhanh — khiến người trong cuộc rất dễ sập bẫy nếu thiếu bước kiểm tra độc lập.';
  }
  if (hasAnyPhrase(lowerTitle, ['nổ khí gas', 'cháy lớn', 'cháy nhà', 'cháy kho', 'cháy công ty', 'cháy xưởng', 'hỏa hoạn'])) {
    return 'Dù nguyên nhân cụ thể vẫn cần kết luận từ cơ quan chuyên môn, mỗi sự cố cháy nổ tại khu dân cư hay nhà xưởng đều là lời nhắc rõ ràng về an toàn thiết bị, phòng cháy và lối thoát hiểm tại chỗ.';
  }
  if (hasAnyPhrase(lowerTitle, ['giá vàng', 'giá xăng', 'giá btc']) || category === 'Kinh tế - Tiêu dùng') {
    return 'Với những biến động nhanh của thị trường, việc chạy theo tâm lý đám đông thường tiềm ẩn rủi ro lớn hơn nhiều so với việc theo dõi sát chênh lệch mua vào – bán ra và nhu cầu thực tế.';
  }
  if (hasAnyPhrase(lowerTitle, ['sai sự thật', 'kỳ thị', 'tin giả'])) {
    return 'Không gian mạng có thể lan truyền một câu chuyện trong vài giây, nhưng trách nhiệm pháp lý của người đăng tải luôn là thật — đặc biệt với những nội dung chưa được kiểm chứng hoặc gây kích động.';
  }
  if (verificationCode === 'REPORTED') {
    return 'Ở thời điểm thông tin vẫn đang tiếp tục được bổ sung, việc quan sát đa chiều và chờ kết luận chính thức giúp chúng ta tránh rơi vào những phán xét cảm tính quá sớm.';
  }
  return 'Dù nhìn từ góc độ nào, sự việc lần này cũng đặt ra một bài học thực tế về sự cẩn trọng và ý thức trách nhiệm của mỗi người trong đời sống hằng ngày.';
}

function craftClosingLine(lowerTitle, verificationCode) {
  if (verificationCode === 'UNVERIFIED') {
    return 'Và có lẽ điều quan trọng nhất lúc này không phải là vội vàng tin theo một đoạn thông tin cắt ghép, mà là chờ thêm xác nhận chính thức để nhìn nhận sự việc một cách đầy đủ.';
  }
  if (verificationCode === 'REPORTED') {
    return 'Và có lẽ điều quan trọng nhất lúc này không phải là vội vàng quy trách nhiệm cho một phía, mà là cần thêm thông tin từ cơ quan chức năng để nhìn nhận câu chuyện một cách trọn vẹn.';
  }
  if (hasAnyPhrase(lowerTitle, ['cứu người', 'khen thưởng', 'bằng khen'])) {
    return 'Giữa nhịp sống vội vã, đôi khi một quyết định dứt khoát đúng lúc có thể thay đổi hoàn toàn số phận của một con người — và đó cũng là lý do câu chuyện này đáng được nhắc lại.';
  }
  if (hasAnyPhrase(lowerTitle, ['lừa đảo', 'lừa bán', 'giả mạo'])) {
    return 'Vì vậy, trước khi xuống tiền cho bất kỳ lời chào mời hấp dẫn nào, dành thêm vài phút kiểm tra nguồn gốc luôn là cách đơn giản nhất để tự bảo vệ mình.';
  }
  return 'Có lẽ điều đáng nhớ nhất sau sự việc này không chỉ nằm ở diễn biến vừa qua, mà là cách mỗi chúng ta rút ra sự tỉnh táo cho những tình huống tương tự ngoài đời thực.';
}

function pickAdaptiveStyle(cluster, category, verificationCode, grounded) {
  // Short, straightforward updates (weather, single-beat fire/traffic with <=1 extra fact) -> compact 35-40s!
  const normTitle = normalizeText(cluster?.representativeTitle || '');
  if (
    normTitle.includes('du bao thoi tiet') ||
    (grounded.length <= 1 && (cluster?.uniqueOutletCount || 1) <= 2 && verificationCode === 'VERIFIED')
  ) {
    return 'short-35';
  }
  // Multi-layer topics (economy, policy, scam, complex legal) -> deep 65-80s!
  if (
    category === 'Kinh tế - Tiêu dùng' ||
    category === 'Công nghệ - AI' ||
    normTitle.includes('lua dao') ||
    normTitle.includes('lua ban') ||
    normTitle.includes('chinh sach') ||
    normTitle.includes('quy dinh')
  ) {
    return 'deep-75';
  }
  // Default sweet spot: 45-55s 5-6 beat structure matching the user's benchmark!
  return 'standard-50';
}

export function buildVideoScript(cluster, fields, requestedStyle = null) {
  const {
    topicTitle,
    category,
    verificationCode
  } = fields;

  const tier1Outlets = cluster?.tier1Outlets || [];
  const allOutlets = cluster?.outlets || [];
  const primarySource = tier1Outlets[0] || allOutlets[0] || 'báo chí';
  const sourceListText =
    tier1Outlets.length >= 2
      ? `${tier1Outlets[0]} và ${tier1Outlets[1]}`
      : primarySource;

  const cleanTitle = cleanSentence(topicTitle || cluster?.representativeTitle || '');
  const grounded = extractGroundedFacts(cluster, cleanTitle);
  const lowerTitle = cleanTitle.toLowerCase();
  const lowerAll = `${cleanTitle} ${grounded.map((g) => g.text).join(' ')}`.toLowerCase();

  // Normalize legacy style keys gracefully
  let style = requestedStyle;
  if (!style || style === 'auto') {
    style = pickAdaptiveStyle(cluster, category, verificationCode, grounded);
  } else if (style === 'news-fast') {
    style = 'short-35';
  } else if (style === 'storytelling') {
    style = 'standard-50';
  } else if (style === 'explainer-deep') {
    style = 'deep-75';
  }

  const shortTag = cleanTitle.split(/[:–—,-]/)[0].trim().slice(0, 44).toUpperCase();
  const hook = craftRetentionHook(cleanTitle, grounded, verificationCode);
  const angle = craftEditorialAngle(lowerTitle, category, verificationCode);
  const closing = craftClosingLine(lowerTitle, verificationCode);

  const fact1 = grounded[0]?.text ? ensurePeriod(grounded[0].text) : ensurePeriod(cleanTitle);
  const fact2 = grounded[1]?.text ? ensurePeriod(grounded[1].text) : '';
  const fact3 = grounded[2]?.text ? ensurePeriod(grounded[2].text) : '';

  const lowercaseFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');

  let scenes = [];
  let estimatedDuration = '';
  let pacingNote = '';
  const tone =
    verificationCode === 'UNVERIFIED'
      ? 'Điềm tĩnh, khách quan, tuyệt đối không khẳng định thông tin chưa kiểm chứng'
      : 'Điềm tĩnh, mạch lạc, giữ nhịp tò mò tự nhiên đến câu kết — không giật tít sáo rỗng';

  // MODE 1: UNVERIFIED (Always keeps strict editorial verification pacing)
  if (verificationCode === 'UNVERIFIED') {
    estimatedDuration = '40–50 giây';
    pacingNote = 'Cấu trúc 5 nhịp kiểm chứng — tách rõ phần đang lan truyền và khoảng trống xác thực';
    scenes = [
      {
        timecode: '00:00 - 00:03',
        section: 'HOOK',
        voiceover: hook,
        visual: 'Cận cảnh hình ảnh minh họa trung tính + nhãn nhỏ "CHƯA XÁC MINH".',
        onScreenText: 'THÔNG TIN ĐANG LAN TRUYỀN',
        sfx: 'Whoosh nhẹ'
      },
      {
        timecode: '00:03 - 00:12',
        section: 'BỐI CẢNH',
        voiceover: `Theo các bài đăng đang lan truyền trên ${allOutlets.join(', ') || 'mạng xã hội'}, nhiều tài khoản chia sẻ nội dung liên quan đến việc ${lowercaseFirst(cleanTitle)}.`,
        visual: 'Hiển thị bối cảnh bài đăng đã làm mờ danh tính cá nhân.',
        onScreenText: 'XUẤT HIỆN TRÊN MẠNG XÃ HỘI',
        sfx: 'Nhạc nền điềm tĩnh, tiết tấu chậm'
      },
      {
        timecode: '00:12 - 00:26',
        section: 'ĐIỂM CẦN LƯU Ý',
        voiceover: 'Tuy nhiên, điều cần lưu ý là tính đến hiện tại, hoàn toàn chưa có cơ quan chức năng hay báo chí chính thống nào xác nhận sự việc. Những nội dung đang chia sẻ mới chỉ dừng ở thông tin một chiều, chưa đủ căn cứ để kết luận.',
        visual: 'Khung đối chiếu: "Đang lan truyền" vs "Nguồn chính thống: Chưa có xác nhận".',
        onScreenText: 'CHƯA CÓ NGUỒN CHÍNH THỐNG XÁC NHẬN',
        sfx: 'Transition mềm'
      },
      {
        timecode: '00:26 - 00:36',
        section: 'GÓC NHÌN',
        voiceover: angle,
        visual: 'Hình ảnh minh họa người dùng kiểm tra nguồn tin trên điện thoại.',
        onScreenText: 'TỈNH TÁO TRƯỚC KHI CHIA SẺ',
        sfx: 'Nhạc nền dịu xuống'
      },
      {
        timecode: '00:36 - 00:46',
        section: 'KẾT',
        voiceover: closing,
        visual: 'Chữ nổi 1 dòng đọng lại ở giữa khung hình (có thể nối Outro 2-3s tùy chọn).',
        onScreenText: 'CHỜ THÊM THÔNG TIN CHÍNH THỨC',
        sfx: 'Fade out mượt'
      }
    ];
  }
  // MODE 2: COMPACT SHORT (30–40 giây · 4 nhịp cho tin gọn)
  else if (style === 'short-35') {
    estimatedDuration = '32–40 giây';
    pacingNote = 'Cấu trúc rút gọn 4 nhịp — tối ưu cho tin nhanh, không kéo dài lê thê';
    scenes = [
      {
        timecode: '00:00 - 00:03',
        section: 'HOOK',
        voiceover: hook,
        visual: 'Hình ảnh/clip hiện trường nổi bật nhất ngay khung đầu tiên.',
        onScreenText: shortTag || 'TIN ĐÁNG CHÚ Ý',
        sfx: 'Whoosh gọn'
      },
      {
        timecode: '00:03 - 00:17',
        section: 'BỐI CẢNH & DIỄN BIẾN',
        voiceover: `Theo ghi nhận từ ${sourceListText}, ${fact1.includes(cleanTitle) ? lowercaseFirst(fact1) : `${lowercaseFirst(ensurePeriod(cleanTitle))} ${fact1}`}`,
        visual: `Cắt nhanh 2-3 khung ảnh hiện trường kèm trích dẫn góc trên (${primarySource}).`,
        onScreenText: `NGUỒN: ${primarySource.toUpperCase()}`,
        sfx: 'Nhạc nền thời sự nhẹ'
      },
      {
        timecode: '00:17 - 00:29',
        section: 'ĐIỂM ĐÁNG LƯU Ý',
        voiceover: fact2
          ? `Đáng chú ý, ${lowercaseFirst(fact2)} ${angle}`
          : angle,
        visual: 'Highlight thông số / chi tiết quan trọng nhất trên nền tối dễ đọc.',
        onScreenText: 'ĐIỂM CẦN LƯU Ý',
        sfx: 'Pop nhẹ'
      },
      {
        timecode: '00:29 - 00:37',
        section: 'KẾT',
        voiceover: closing,
        visual: 'Khung hình chậm lại 1 nhịp với câu chốt ngắn (có thể ghép Outro tùy chọn).',
        onScreenText: 'NHÌN NHẬN ĐẦY ĐỦ',
        sfx: 'Fade out gọn'
      }
    ];
  }
  // MODE 3: DEEP ANALYSIS (65–80 giây · 6 nhịp cho tin nhiều lớp thông tin)
  else if (style === 'deep-75') {
    estimatedDuration = '65–80 giây';
    pacingNote = 'Cấu trúc 6 nhịp phân tích sâu — đi từ sự việc sang nguyên nhân, tác động và lưu ý thực tế';
    scenes = [
      {
        timecode: '00:00 - 00:03',
        section: 'HOOK',
        voiceover: hook,
        visual: 'Mở bằng khung hình giàu tương phản hoặc số liệu gây chú ý.',
        onScreenText: shortTag || 'PHÂN TÍCH TIN NÓNG',
        sfx: 'Sub hit nhẹ + Whoosh'
      },
      {
        timecode: '00:03 - 00:13',
        section: 'BỐI CẢNH',
        voiceover: `Theo thông tin từ ${sourceListText}${cluster?.uniqueOutletCount >= 3 ? ` cùng ${cluster.uniqueOutletCount} nguồn tin khác` : ''}, sự việc xoay quanh việc ${lowercaseFirst(ensurePeriod(cleanTitle))}`,
        visual: `Trích tiêu đề báo ${primarySource} highlight mốc thời gian và bối cảnh.`,
        onScreenText: `THEO ${primarySource.toUpperCase()}`,
        sfx: 'Nhạc nền Explainer trầm, đều nhịp'
      },
      {
        timecode: '00:13 - 00:28',
        section: 'DIỄN BIẾN CHÍNH',
        voiceover: `Đáng chú ý, ${lowercaseFirst(fact1)}${fact2 ? ` ${fact2}` : ''}`,
        visual: 'Tư liệu hiện trường / biểu đồ minh họa cắt nhịp mỗi 3-4 giây.',
        onScreenText: 'DIỄN BIẾN ĐÁNG CHÚ Ý',
        sfx: 'Text pop nhẹ'
      },
      {
        timecode: '00:28 - 00:44',
        section: verificationCode === 'REPORTED' ? 'PHẦN ĐANG LÀM RÕ' : 'BẢN CHẤT & TÁC ĐỘNG',
        voiceover:
          verificationCode === 'REPORTED'
            ? `Tuy nhiên, điều cần lưu ý là sự việc vẫn đang trong quá trình xác minh và chưa có kết luận cuối cùng từ cơ quan chức năng. ${fact3 || 'Những tình tiết mới vẫn cần được theo dõi tiếp từ nguồn chính thống.'}`
            : fact3
              ? `Tuy nhiên, câu chuyện không chỉ dừng ở đó. ${fact3} Điều này cho thấy tác động thực tế đã lan sang rất nhiều người trong nhóm ${category.toLowerCase()}.`
              : `Tuy nhiên, điều khiến nhiều người quan tâm không chỉ là diễn biến bề nổi, mà là tác động trực tiếp đến túi tiền, thói quen và sự an toàn của số đông trong nhóm ${category.toLowerCase()}.`,
        visual: 'Đồ họa 2 ý chính ngắn gọn giúp người xem nắm bản chất chỉ trong 10 giây.',
        onScreenText: verificationCode === 'REPORTED' ? 'ĐANG CHỜ LÀM RÕ' : 'TÁC ĐỘNG THỰC TẾ',
        sfx: 'Transition mượt'
      },
      {
        timecode: '00:44 - 00:60',
        section: 'GÓC NHÌN',
        voiceover: angle,
        visual: 'Cảnh minh họa đời sống gần gũi + 1 câu key-takeaway trên màn hình.',
        onScreenText: 'ĐIỀU CẦN LƯU Ý',
        sfx: 'Nhạc nền dịu nhẹ'
      },
      {
        timecode: '00:60 - 00:72',
        section: 'KẾT',
        voiceover: closing,
        visual: 'Khung kết sâu lắng, để khoảng thở 1 giây trước khi chuyển Outro.',
        onScreenText: 'TỈNH TÁO & CHỦ ĐỘNG',
        sfx: 'Fade out êm'
      }
    ];
  }
  // MODE 4: STANDARD 45–55s (5–6 nhịp chuẩn mẫu của bạn — giữ chân cực tốt!)
  else {
    estimatedDuration = '45–55 giây';
    pacingNote = 'Cấu trúc 6 nhịp chuẩn giữ chân (Hook → Bối cảnh → Diễn biến 1 → Diễn biến 2 / Lưu ý → Góc nhìn → Kết)';
    scenes = [
      {
        timecode: '00:00 - 00:03',
        section: 'HOOK',
        voiceover: hook,
        visual: 'Mở thẳng vào khung hình/hành động gây tò mò nhất của sự việc (0–3s).',
        onScreenText: shortTag || 'DIỄN BIẾN ĐÁNG CHÚ Ý',
        sfx: 'Whoosh mở nhẹ'
      },
      {
        timecode: '00:03 - 00:11',
        section: 'BỐI CẢNH',
        voiceover:
          verificationCode === 'REPORTED'
            ? `Theo thông tin ban đầu từ ${sourceListText}, ${lowercaseFirst(fact1)}`
            : `Theo ghi nhận từ ${sourceListText}, ${lowercaseFirst(fact1)}`,
        visual: `Bối cảnh chung + trích nguồn báo ${primarySource} ở góc khung hình.`,
        onScreenText: `NGUỒN: ${primarySource.toUpperCase()}`,
        sfx: 'Nhạc nền điềm tĩnh, giữ nhịp đều'
      },
      {
        timecode: '00:11 - 00:22',
        section: 'DIỄN BIẾN 1',
        voiceover: fact2
          ? `Đáng chú ý, ${lowercaseFirst(fact2)}`
          : `Đáng chú ý, sự việc hiện đã được ${cluster?.uniqueOutletCount || 2} cơ quan báo chí đồng loạt cập nhật với nhiều tình tiết mới đáng quan tâm.`,
        visual: 'Cận cảnh chi tiết mấu chốt hoặc câu nói/hành động tạo điểm nhấn.',
        onScreenText: 'CHI TIẾT ĐÁNG CHÚ Ý',
        sfx: 'Text pop nhẹ'
      },
      {
        timecode: '00:22 - 00:33',
        section: 'DIỄN BIẾN 2',
        voiceover:
          verificationCode === 'REPORTED'
            ? `Tuy nhiên, điều cần lưu ý là đây mới chỉ là thông tin ban đầu được ghi nhận. ${fact3 ? `${fact3} ` : ''}Mọi kết luận cụ thể vẫn cần chờ cơ quan chức năng xác minh đầy đủ.`
            : fact3
              ? `Không dừng lại ở đó, ${lowercaseFirst(fact3)}`
              : `Tuy nhiên, nhìn kỹ hơn vào toàn bộ diễn biến được ${cluster?.uniqueOutletCount || 2} cơ quan báo chí cập nhật, có thể thấy vụ việc không đơn giản chỉ là một tình huống nhất thời.`,
        visual:
          verificationCode === 'REPORTED'
            ? 'Thẻ minh họa ranh giới kiểm chứng: "Thông tin ban đầu · Đang làm rõ".'
            : 'Chuyển góc cảnh thứ 2 (phản hồi cơ quan chức năng hoặc kết quả xử lý).',
        onScreenText: verificationCode === 'REPORTED' ? 'CHỜ XÁC MINH ĐẦY ĐỦ' : 'DIỄN BIẾN TIẾP THEO',
        sfx: 'Whoosh chuyển nhịp giữa video'
      },
      {
        timecode: '00:33 - 00:44',
        section: 'GÓC NHÌN',
        voiceover: angle,
        visual: 'Hình ảnh đời sống/bối cảnh mở rộng, nhịp cắt chậm lại 1 chút để tạo chiều sâu.',
        onScreenText: 'GÓC NHÌN THỰC TẾ',
        sfx: 'Nhạc nền dịu nhẹ'
      },
      {
        timecode: '00:44 - 00:54',
        section: 'KẾT',
        voiceover: closing,
        visual: 'Khung hình đọng lại với 1 dòng thông điệp ngắn (nối Outro riêng nếu cần).',
        onScreenText: 'NHÌN NHẬN TOÀN DIỆN',
        sfx: 'Fade out mượt'
      }
    ];
  }

  const fullVoiceover = scenes
    .map((s) => `[${s.section} – ${s.timecode}]\n${s.voiceover}`)
    .join('\n\n');
  const cleanSpokenOnly = scenes.map((s) => s.voiceover).join('\n\n');
  const wordCount = cleanSpokenOnly.split(/\s+/).filter(Boolean).length;

  const styleLabels = {
    'short-35': 'Gọn nhanh (35–40s)',
    'standard-50': 'Chuẩn giữ chân (45–55s)',
    'deep-75': 'Phân tích sâu (65–80s)'
  };

  return {
    style,
    styleLabel: styleLabels[style] || 'Chuẩn giữ chân (45–55s)',
    pacingNote,
    estimatedDuration,
    wordCount,
    tone,
    fullVoiceover: cleanSpokenOnly,
    structuredScript: fullVoiceover,
    scenes
  };
}

export function analyzeClusterLocally(cluster) {
  const combinedText = [
    cluster.representativeTitle,
    cluster.representativeSummary,
    ...cluster.articles.slice(0, 6).map((a) => `${a.title} ${a.description}`)
  ].join(' ');
  const normAll = normalizeText(combinedText);

  const category = detectCategory(cluster, normAll);
  const trend = assessTrend(cluster);
  const verification = evaluateVerificationRules(cluster, normAll);
  const formatInfo = recommendFormat(cluster, category, normAll, verification);
  const scoring = computePriorityScore(cluster, category, normAll, trend, verification);
  const contentIdea = buildEditorialIdeas(cluster, category, verification, formatInfo);
  const videoScript = buildVideoScript(cluster, {
    topicTitle: cluster.representativeTitle,
    category,
    verificationCode: verification.verificationCode,
    recommendedFormat: formatInfo.recommendedFormat,
    contentIdea
  });

  const summary =
    cluster.representativeSummary && cluster.representativeSummary.length >= 40
      ? cluster.representativeSummary
      : `Sự kiện "${cluster.representativeTitle}" đang được ${cluster.uniqueOutletCount} nguồn (${cluster.outlets.slice(0, 3).join(', ')}) đề cập trong nhóm ${category}.`;

  return {
    id: cluster.clusterId,
    topicTitle: cluster.representativeTitle,
    category,
    summary,
    trendStatus: trend.trendStatus,
    trendReason: trend.trendReason,
    verificationStatus: verification.verificationStatus,
    verificationCode: verification.verificationCode,
    verifiedFacts: verification.verifiedFacts,
    unconfirmedDetails: verification.unconfirmedDetails,
    editorialGuardrail: verification.editorialGuardrail,
    scoreBreakdown: scoring.scoreBreakdown,
    priorityScore: scoring.priorityScore,
    priorityReason: scoring.priorityReason,
    recommendedFormat: formatInfo.recommendedFormat,
    formatReason: formatInfo.formatReason,
    contentIdea,
    videoScript,
    analysisEngine: 'Local Editorial Engine (Rule + NLP)',
    productionStatus: 'Chờ duyệt',
    evidence: {
      articleCount: cluster.articleCount,
      uniqueOutletCount: cluster.uniqueOutletCount,
      outlets: cluster.outlets,
      platforms: cluster.platforms,
      tier1Outlets: cluster.tier1Outlets,
      tier2Outlets: cluster.tier2Outlets,
      tier3Outlets: cluster.tier3Outlets,
      hasGoogleTrends: cluster.hasGoogleTrends,
      hasTikTokSignal: Boolean(cluster.hasTikTokSignal),
      approxTraffic: cluster.approxTraffic,
      firstSeenAt: cluster.firstSeenAt,
      lastSeenAt: cluster.lastSeenAt,
      imageUrl: cluster.imageUrl,
      articles: cluster.articles.slice(0, 8)
    }
  };
}

function buildClusterUserPrompt(cluster) {
  const articlesBlock = cluster.articles
    .slice(0, 6)
    .map(
      (a, i) =>
        `${i + 1}. [${a.tier.toUpperCase()} | ${a.outlet} | ${a.platform} | ${a.publishedAt}] ${a.title}\n   Tóm tắt: ${a.description || '(không có)'}\n   Link: ${a.url || '(không có)'}`
    )
    .join('\n');

  return `Hãy phân tích cụm sự kiện sau theo đúng vai trò AI News Analyst và trả về JSON theo schema đã quy định:

- Số bài gom được: ${cluster.articleCount} bài từ ${cluster.uniqueOutletCount} nguồn khác nhau
- Báo chính thống Tier 1 (${cluster.tier1Outlets.length}): ${cluster.tier1Outlets.join(', ') || 'Không có'}
- Báo tổng hợp Tier 2 (${cluster.tier2Outlets.length}): ${cluster.tier2Outlets.join(', ') || 'Không có'}
- MXH / Xu hướng Tier 3 (${cluster.tier3Outlets.length}): ${cluster.tier3Outlets.join(', ') || 'Không có'}
- Xuất hiện trên Google Trends VN: ${cluster.hasGoogleTrends ? `CÓ (${cluster.approxTraffic || 'đang tăng'})` : 'KHÔNG'}
- Thời điểm xuất hiện đầu tiên: ${cluster.firstSeenAt}
- Thời điểm cập nhật gần nhất: ${cluster.lastSeenAt}

DANH SÁCH BÀI VIẾT TRONG CỤM:
${articlesBlock}

NHẮC LẠI NGUYÊN TẮC CỨNG:
- Nếu Tier 1 = 0 và Tier 2 = 0 (chỉ có Tier 3/MXH), verificationStatus BẮT BUỘC là "Chưa xác minh" (verificationCode: "UNVERIFIED").
- Không bao giờ khẳng định tin đồn là sự thật.`;
}

function parseJsonSafe(rawText) {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGeminiAnalyst(cluster, apiKey, model = 'gemini-2.5-flash') {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }]
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: buildClusterUserPrompt(cluster) }]
        }
      ],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return parseJsonSafe(text);
}

async function callOpenAiAnalyst(cluster, apiKey, model = 'gpt-4o-mini') {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0.25,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildClusterUserPrompt(cluster) }
      ]
    })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI API ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  return parseJsonSafe(text);
}

/**
 * Post-verification safety guard: even if LLM hallucinates "Đã xác minh" for a Tier-3-only rumor,
 * hard-enforce the 3-tier verification boundary!
 */
function mergeAiWithSafetyGuard(cluster, localBaseline, aiResult, engineLabel) {
  if (!aiResult || typeof aiResult !== 'object') return localBaseline;

  const hasNewsOutlet = cluster.tier1Outlets.length > 0 || cluster.tier2Outlets.length > 0;
  let verificationStatus = aiResult.verificationStatus || localBaseline.verificationStatus;
  let verificationCode = aiResult.verificationCode || localBaseline.verificationCode;

  if (!hasNewsOutlet) {
    verificationStatus = 'Chưa xác minh';
    verificationCode = 'UNVERIFIED';
  } else if (cluster.tier1Outlets.length === 0 && verificationCode === 'VERIFIED') {
    verificationStatus = 'Đang được đưa tin';
    verificationCode = 'REPORTED';
  }

  const breakdown = aiResult.scoreBreakdown || localBaseline.scoreBreakdown;
  const credibilityCap = verificationCode === 'UNVERIFIED' ? 5 : verificationCode === 'REPORTED' ? 11 : 15;
  const safeBreakdown = {
    heat: Math.min(25, Math.max(0, Number(breakdown.heat ?? localBaseline.scoreBreakdown.heat))),
    impact: Math.min(25, Math.max(0, Number(breakdown.impact ?? localBaseline.scoreBreakdown.impact))),
    engagement: Math.min(20, Math.max(0, Number(breakdown.engagement ?? localBaseline.scoreBreakdown.engagement))),
    credibility: Math.min(credibilityCap, Math.max(0, Number(breakdown.credibility ?? localBaseline.scoreBreakdown.credibility))),
    visualPotential: Math.min(15, Math.max(0, Number(breakdown.visualPotential ?? localBaseline.scoreBreakdown.visualPotential)))
  };
  const priorityScore =
    safeBreakdown.heat +
    safeBreakdown.impact +
    safeBreakdown.engagement +
    safeBreakdown.credibility +
    safeBreakdown.visualPotential;

  return {
    ...localBaseline,
    topicTitle: aiResult.topicTitle || localBaseline.topicTitle,
    category: aiResult.category || localBaseline.category,
    summary: aiResult.summary || localBaseline.summary,
    trendStatus: aiResult.trendStatus || localBaseline.trendStatus,
    trendReason: aiResult.trendReason || localBaseline.trendReason,
    verificationStatus,
    verificationCode,
    verifiedFacts: Array.isArray(aiResult.verifiedFacts) && aiResult.verifiedFacts.length ? aiResult.verifiedFacts : localBaseline.verifiedFacts,
    unconfirmedDetails: Array.isArray(aiResult.unconfirmedDetails) && aiResult.unconfirmedDetails.length ? aiResult.unconfirmedDetails : localBaseline.unconfirmedDetails,
    editorialGuardrail: aiResult.editorialGuardrail || localBaseline.editorialGuardrail,
    scoreBreakdown: safeBreakdown,
    priorityScore,
    priorityReason: aiResult.priorityReason || localBaseline.priorityReason,
    recommendedFormat: aiResult.recommendedFormat || localBaseline.recommendedFormat,
    formatReason: aiResult.formatReason || localBaseline.formatReason,
    contentIdea: {
      hook3s: aiResult.contentIdea?.hook3s || localBaseline.contentIdea.hook3s,
      titleOptions: Array.isArray(aiResult.contentIdea?.titleOptions) && aiResult.contentIdea.titleOptions.length
        ? aiResult.contentIdea.titleOptions
        : localBaseline.contentIdea.titleOptions,
      storyAngle: aiResult.contentIdea?.storyAngle || localBaseline.contentIdea.storyAngle,
      outline: Array.isArray(aiResult.contentIdea?.outline) && aiResult.contentIdea.outline.length
        ? aiResult.contentIdea.outline
        : localBaseline.contentIdea.outline,
      ctaQuestion: aiResult.contentIdea?.ctaQuestion || localBaseline.contentIdea.ctaQuestion,
      searchKeywords: Array.isArray(aiResult.contentIdea?.searchKeywords) && aiResult.contentIdea.searchKeywords.length
        ? aiResult.contentIdea.searchKeywords
        : localBaseline.contentIdea.searchKeywords
    },
    videoScript:
      aiResult.videoScript?.fullVoiceover && Array.isArray(aiResult.videoScript?.scenes) && aiResult.videoScript.scenes.length >= 3
        ? {
            style: aiResult.videoScript.style || localBaseline.videoScript.style,
            styleLabel:
              aiResult.videoScript.style === 'deep-75'
                ? 'Phân tích sâu (65–80s)'
                : aiResult.videoScript.style === 'short-35'
                  ? 'Gọn nhanh (35–40s)'
                  : 'Chuẩn giữ chân (45–55s)',
            estimatedDuration: aiResult.videoScript.estimatedDuration || localBaseline.videoScript.estimatedDuration,
            wordCount: String(aiResult.videoScript.fullVoiceover).split(/\s+/).filter(Boolean).length,
            tone: aiResult.videoScript.tone || localBaseline.videoScript.tone,
            fullVoiceover: aiResult.videoScript.fullVoiceover,
            scenes: aiResult.videoScript.scenes
          }
        : localBaseline.videoScript,
    analysisEngine: engineLabel
  };
}

export function ensureTopicVideoScript(topic, style = null) {
  if (!topic) return topic;
  if (!style && topic.videoScript?.fullVoiceover && Array.isArray(topic.videoScript?.scenes) && topic.videoScript.scenes.length) {
    return topic;
  }
  const pseudoCluster = {
    representativeTitle: topic.topicTitle,
    representativeSummary: topic.summary,
    uniqueOutletCount: topic.evidence?.uniqueOutletCount || 1,
    outlets: topic.evidence?.outlets || [],
    tier1Outlets: topic.evidence?.tier1Outlets || [],
    tier2Outlets: topic.evidence?.tier2Outlets || [],
    tier3Outlets: topic.evidence?.tier3Outlets || [],
    articles: topic.evidence?.articles || []
  };
  topic.videoScript = buildVideoScript(
    pseudoCluster,
    {
      topicTitle: topic.topicTitle,
      category: topic.category,
      verificationCode: topic.verificationCode,
      recommendedFormat: topic.recommendedFormat,
      contentIdea: topic.contentIdea
    },
    style
  );
  return topic;
}

export async function checkOllamaStatus(baseUrl = 'http://127.0.0.1:11434') {
  const cleanBase = String(baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${cleanBase}/api/tags`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const models = (data.models || []).map((m) => ({
      name: m.name,
      sizeGb: m.size ? Number((m.size / (1024 ** 3)).toFixed(1)) : null,
      modifiedAt: m.modified_at || null
    }));
    // Prefer Vietnamese-strong models if multiple installed
    const preferred =
      models.find((m) => /qwen3|qwen2\.5|gemma3|llama3/i.test(m.name))?.name ||
      models[0]?.name ||
      '';
    return {
      running: true,
      baseUrl: cleanBase,
      models,
      recommendedModel: preferred
    };
  } catch (err) {
    return {
      running: false,
      baseUrl: cleanBase,
      models: [],
      recommendedModel: '',
      error: err?.name === 'AbortError' ? 'Ollama không phản hồi (timeout)' : String(err?.message || err)
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchArticleSnippet(url = '') {
  if (!url || !/^https?:\/\//i.test(url) || /news\.google\.com|tiktok\.com|youtube\.com/i.test(url)) {
    return '';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AI-News-Intelligence/1.0',
        Accept: 'text/html,application/xhtml+xml'
      }
    });
    if (!res.ok) return '';
    const html = await res.text();
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
    const pMatches = cleaned.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || [];
    const paragraphs = [];
    for (const p of pMatches) {
      const txt = p
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
      if (txt.length >= 45 && !/đăng nhập|bản quyền|quảng cáo|theo dõi|cookie|email/i.test(txt)) {
        paragraphs.push(txt);
      }
      if (paragraphs.join(' ').length >= 1600) break;
    }
    return paragraphs.slice(0, 7).join('\n').slice(0, 1700);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

async function callOllamaChat(messages, model, baseUrl = 'http://127.0.0.1:11434', jsonMode = true) {
  const cleanBase = String(baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  try {
    const res = await fetch(`${cleanBase}/api/chat`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        keep_alive: '15m',
        format: jsonMode ? 'json' : undefined,
        options: {
          temperature: 0.35,
          num_ctx: 3072,
          num_predict: 750
        },
        messages
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Ollama HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }
    const data = await res.json();
    const content = data?.message?.content || '';
    return jsonMode ? parseJsonSafe(content) : content;
  } finally {
    clearTimeout(timer);
  }
}

async function callOllamaAnalyst(cluster, model, baseUrl = 'http://127.0.0.1:11434') {
  return callOllamaChat(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildClusterUserPrompt(cluster) }
    ],
    model,
    baseUrl,
    true
  );
}

const SCRIPTWRITER_SYSTEM_PROMPT = `Bạn là Biên tập viên Video Short Thời sự hàng đầu tại Việt Nam.
Nhiệm vụ: Viết kịch bản đọc thu âm (voiceover) và phân cảnh cực kỳ tự nhiên, sắc sảo, giữ chân người xem từ giây thứ 1 đến giây cuối.

QUY TẮC BẮT BUỘC:
1. HOOK 0–3 GIÂY:
   - TUYỆT ĐỐI KHÔNG mở đầu chung chung kiểu "Một vụ việc...", "Hôm nay có tin...", "Chính thức xác nhận hôm nay...".
   - BẮT BUỘC đánh thẳng vào HÌNH ẢNH HÀNH ĐỘNG CỤ THỂ, NGHỊCH LÝ hoặc CON SỐ gây chú ý ngay từ 5 chữ đầu tiên.
   - Ví dụ phong cách chuẩn: "Một nhóm bạn trẻ bất ngờ xảy ra mâu thuẫn ngay giữa đường, nhưng điều khiến nhiều người chú ý lại là cách họ di chuyển giữa dòng phương tiện."
2. VĂN PHONG:
   - Điềm tĩnh, khách quan, súc tích, câu văn nói tự nhiên (đọc thành tiếng nghe mượt, không giống văn báo đọc lại).
   - Dùng cầu nối giữ nhịp giữa video: "Đáng chú ý,...", "Tuy nhiên, điều cần lưu ý là...", "Dù nguyên nhân là gì,...".
   - KHÔNG xin like/follow/subscribe sáo rỗng ở cuối; kết bằng 1 nhận định sâu sắc, đọng lại suy nghĩ.
3. KIỂM CHỨNG 3 CẤP (KHÔNG ĐƯỢC VI PHẠM):
   - Chỉ dùng dữ kiện có thật trong nguồn đầu vào, TUYỆT ĐỐI KHÔNG tự bịa tên người, số tiền, địa điểm hay nguyên nhân.
   - Nếu trạng thái là "Đang được đưa tin": phải dùng ngôn ngữ dẫn nguồn ("theo thông tin ban đầu", "cơ quan chức năng đang làm rõ"), không kết luận.
   - Nếu trạng thái là "Chưa xác minh": phải nhấn mạnh chưa có cơ quan chức năng hay báo chính thống xác nhận, tuyệt đối không kể như sự thật.

Trả về DUY NHẤT JSON hợp lệ theo schema:
{
  "estimatedDuration": "45–55 giây",
  "tone": "Giọng đọc gợi ý ngắn gọn",
  "pacingNote": "Mô tả ngắn cấu trúc nhịp đã chọn",
  "scenes": [
    {
      "timecode": "00:00 - 00:03",
      "section": "HOOK",
      "voiceover": "Lời đọc tiếng Việt tự nhiên của cảnh này",
      "visual": "Gợi ý hình ảnh / B-roll cụ thể",
      "onScreenText": "Chữ nổi ngắn <= 7 từ",
      "sfx": "Hiệu ứng âm thanh ngắn"
    }
  ]
}`;

const LOCAL_OLLAMA_SCRIPT_PROMPT = `Bạn là Biên tập viên Video Short Thời sự chuyên nghiệp tại Việt Nam.
Hãy viết kịch bản lời đọc (voiceover) tiếng Việt cực kỳ tự nhiên, sắc sảo, giữ chân người xem từ giây 1 đến giây cuối.

QUY TẮC BẮT BUỘC:
1. HOOK (0–3s): KHÔNG mở đầu chung chung kiểu "Một vụ việc...", "Hôm nay có tin...". Đánh thẳng vào HÌNH ẢNH HÀNH ĐỘNG CỤ THỂ, NGHỊCH LÝ hoặc CON SỐ gây tò mò ngay từ những chữ đầu tiên.
   Ví dụ mẫu hay: "Một nhóm bạn trẻ bất ngờ xảy ra mâu thuẫn ngay giữa đường, nhưng điều khiến nhiều người chú ý lại là cách họ di chuyển giữa dòng phương tiện."
2. VĂN PHONG: Điềm tĩnh, khách quan, văn nói tự nhiên (đọc thành tiếng nghe mượt, không copy y nguyên tiêu đề báo). Dùng cầu nối giữ nhịp: "Đáng chú ý,...", "Tuy nhiên, điều cần lưu ý là...", "Dù nguyên nhân là gì,...". KHÔNG xin like/follow ở cuối.
3. KIỂM CHỨNG 3 CẤP: Chỉ dùng dữ kiện có thật từ nguồn đã cho, không tự bịa chi tiết. Nếu tin đang điều tra/chưa xác minh thì phải nói rõ chưa có kết luận chính thức.

BẮT BUỘC xuất theo đúng định dạng từng khối sau (không thêm lời giải thích thừa ở đầu hay cuối):

[HOOK – 00:00 - 00:03]
(1 câu Hook cực cuốn, có hình ảnh cụ thể)

[BỐI CẢNH – 00:03 - 00:11]
(1-2 câu dẫn nguồn và bối cảnh ngắn gọn)

[DIỄN BIẾN 1 – 00:11 - 00:22]
(Chi tiết đắt giá nhất của sự việc)

[DIỄN BIẾN 2 – 00:22 - 00:34]
(Diễn biến tiếp theo hoặc điểm cần lưu ý về kiểm chứng)

[GÓC NHÌN – 00:34 - 00:45]
(Góc nhìn thực tế, tác động hoặc bài học đáng suy ngẫm)

[KẾT – 00:45 - 00:55]
(1 câu kết sâu sắc, đọng lại suy nghĩ)`;

function parseStructuredScriptText(rawText = '', topicTitle = '', primarySource = 'Báo chí') {
  const cleaned = String(rawText || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\*\*/g, '')
    .trim();

  const blockRegex = /\[([^\]–—-]+?)\s*[–—-]\s*([^\]]+)\]\s*([\s\S]*?)(?=\n\s*\[|$)/g;
  const scenes = [];
  let match;
  const visualDefaults = {
    HOOK: 'Mở thẳng vào khung hình/hành động gây chú ý nhất của sự việc (0–3s).',
    'BỐI CẢNH': `Cảnh bối cảnh chung kèm trích nguồn ${primarySource} ở góc trên.`,
    'DIỄN BIẾN 1': 'Cận cảnh chi tiết mấu chốt hoặc tư liệu hiện trường nổi bật.',
    'DIỄN BIẾN 2': 'Chuyển góc cảnh thứ 2 hoặc thẻ minh họa điểm cần lưu ý.',
    'GÓC NHÌN': 'B-roll đời sống mở rộng, nhịp cắt chậm lại tạo chiều sâu.',
    KẾT: 'Khung hình đọng lại 1 nhịp với câu chốt ngắn gọn.'
  };
  const sfxDefaults = {
    HOOK: 'Whoosh mở nhẹ',
    'BỐI CẢNH': 'Nhạc nền điềm tĩnh giữ nhịp',
    'DIỄN BIẾN 1': 'Text pop nhẹ',
    'DIỄN BIẾN 2': 'Whoosh chuyển nhịp',
    'GÓC NHÌN': 'Nhạc nền dịu xuống',
    KẾT: 'Fade out mượt'
  };

  while ((match = blockRegex.exec(cleaned)) !== null) {
    const section = match[1].trim().toUpperCase();
    const timecode = match[2].trim();
    const voiceover = match[3].replace(/\s+/g, ' ').trim();
    if (!voiceover) continue;
    const baseKey = Object.keys(visualDefaults).find((k) => section.includes(k)) || 'DIỄN BIẾN 1';
    const shortText =
      section.includes('HOOK')
        ? topicTitle.split(/[:–—,-]/)[0].trim().slice(0, 42).toUpperCase()
        : section;
    scenes.push({
      timecode,
      section,
      voiceover,
      visual: visualDefaults[baseKey],
      onScreenText: shortText,
      sfx: sfxDefaults[baseKey]
    });
  }

  // Fallback if model wrote plain paragraphs without bracket headers
  if (scenes.length < 3) {
    const paras = cleaned
      .split(/\n{2,}/)
      .map((p) => p.replace(/^\[[^\]]+\]\s*/, '').replace(/\s+/g, ' ').trim())
      .filter((p) => p.length >= 18);
    if (paras.length >= 3) {
      const labels = ['HOOK', 'BỐI CẢNH', 'DIỄN BIẾN 1', 'DIỄN BIẾN 2', 'GÓC NHÌN', 'KẾT'];
      const times = ['00:00 - 00:03', '00:03 - 00:11', '00:11 - 00:22', '00:22 - 00:34', '00:34 - 00:45', '00:45 - 00:55'];
      return paras.slice(0, 6).map((vo, i) => ({
        timecode: times[i] || `Cảnh ${i + 1}`,
        section: labels[i] || `PHẦN ${i + 1}`,
        voiceover: vo,
        visual: visualDefaults[labels[i]] || 'Hình ảnh minh họa tin tức.',
        onScreenText: labels[i] || `PHẦN ${i + 1}`,
        sfx: sfxDefaults[labels[i]] || 'Nhạc nền nhẹ'
      }));
    }
  }

  return scenes;
}

export async function generateAiScriptForTopic(topic, options = {}) {
  const style = options.style || topic.videoScript?.style || 'standard-50';
  const provider = options.provider || 'ollama';
  const ollamaBaseUrl = options.ollamaBaseUrl || 'http://127.0.0.1:11434';

  const styleGuide =
    style === 'short-35'
      ? 'Độ dài 32–40 giây (4 cảnh: HOOK, BỐI CẢNH, DIỄN BIẾN, KẾT). Khoảng 90–115 từ.'
      : style === 'deep-75'
        ? 'Độ dài 65–80 giây (6 cảnh: HOOK, BỐI CẢNH, DIỄN BIẾN 1, DIỄN BIẾN 2, GÓC NHÌN, KẾT). Khoảng 170–210 từ.'
        : 'Độ dài 45–55 giây (6 cảnh: HOOK, BỐI CẢNH, DIỄN BIẾN 1, DIỄN BIẾN 2, GÓC NHÌN, KẾT). Khoảng 125–160 từ.';

  // Fetch deeper real content from primary Tier 1 newspaper article so Local AI writes grounded, rich details!
  const primaryArticle =
    (topic.evidence?.articles || []).find((a) => a.tier === 'tier1' && a.url && !a.url.includes('news.google.com')) ||
    (topic.evidence?.articles || []).find((a) => a.url && !a.url.includes('news.google.com'));
  const articleSnippet = primaryArticle ? (await fetchArticleSnippet(primaryArticle.url)).slice(0, 1100) : '';

  const sourcesSummary = (topic.evidence?.articles || [])
    .slice(0, 4)
    .map((a, i) => `${i + 1}. [${a.outlet}] ${a.title} — ${a.description || ''}`)
    .join('\n');

  const userPrompt = `Viết kịch bản video short tiếng Việt cho chủ đề sau:

CHỦ ĐỀ: ${topic.topicTitle}
CHUYÊN MỤC: ${topic.category}
KIỂM CHỨNG: ${topic.verificationStatus} (${topic.verificationCode})
LƯU Ý BIÊN TẬP: ${topic.editorialGuardrail}
ĐỘ DÀI: ${styleGuide}

NGUỒN BÁO ĐÃ GOM:
${sourcesSummary}

${articleSnippet ? `TRÍCH ĐOẠN BÀI BÁO CHÍNH (${primaryArticle.outlet}):\n${articleSnippet}\n` : ''}`;

  let parsed = null;
  let cleanScenes = [];
  let engineLabel = '';

  if (provider === 'ollama') {
    const status = await checkOllamaStatus(ollamaBaseUrl);
    if (!status.running) {
      throw new Error(`Không kết nối được Ollama tại ${ollamaBaseUrl}. Hãy mở ứng dụng Ollama trên Windows trước.`);
    }
    const model = options.ollamaModel || status.recommendedModel;
    if (!model) {
      throw new Error('Ollama đang chạy nhưng chưa tải model nào. Chạy lệnh: ollama pull qwen2.5:7b');
    }
    const rawText = await callOllamaChat(
      [
        { role: 'system', content: LOCAL_OLLAMA_SCRIPT_PROMPT },
        { role: 'user', content: userPrompt }
      ],
      model,
      ollamaBaseUrl,
      false
    );
    cleanScenes = parseStructuredScriptText(rawText, topic.topicTitle, primaryArticle?.outlet || topic.evidence?.outlets?.[0] || 'Báo chí');
    engineLabel = `Ollama Local (${model})`;
  } else if (provider === 'gemini' && options.apiKey) {
    const model = options.model || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(options.apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SCRIPTWRITER_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.35, responseMimeType: 'application/json' }
      })
    });
    if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
    const data = await res.json();
    parsed = parseJsonSafe(data?.candidates?.[0]?.content?.parts?.[0]?.text || '');
    engineLabel = `Gemini (${model})`;
  } else if (provider === 'openai' && options.apiKey) {
    const model = options.model || 'gpt-4o-mini';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SCRIPTWRITER_SYSTEM_PROMPT },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    if (!res.ok) throw new Error(`OpenAI API HTTP ${res.status}`);
    const data = await res.json();
    parsed = parseJsonSafe(data?.choices?.[0]?.message?.content || '');
    engineLabel = `OpenAI (${model})`;
  } else {
    throw new Error('Chưa chọn AI provider hợp lệ (Ollama Local / Gemini / OpenAI).');
  }

  if (!cleanScenes.length && parsed && Array.isArray(parsed.scenes)) {
    cleanScenes = parsed.scenes
      .map((s, idx) => ({
        timecode: String(s.timecode || `Cảnh ${idx + 1}`).trim(),
        section: String(s.section || `PHẦN ${idx + 1}`).trim().toUpperCase(),
        voiceover: cleanSentence(s.voiceover || ''),
        visual: cleanSentence(s.visual || 'Hình ảnh hiện trường / minh họa tin tức.'),
        onScreenText: cleanSentence(s.onScreenText || '').slice(0, 60),
        sfx: cleanSentence(s.sfx || 'Nhạc nền nhẹ')
      }))
      .filter((s) => s.voiceover.length > 0);
  }

  if (cleanScenes.length < 3) {
    throw new Error(`AI (${engineLabel}) trả về định dạng chưa đủ cảnh. Thử bấm lại 1 lần nữa.`);
  }

  const fullVoiceover = cleanScenes.map((s) => s.voiceover).join('\n\n');
  const structuredScript = cleanScenes.map((s) => `[${s.section} – ${s.timecode}]\n${s.voiceover}`).join('\n\n');
  const wordCount = fullVoiceover.split(/\s+/).filter(Boolean).length;

  const styleLabels = {
    'short-35': 'Gọn nhanh (35–40s)',
    'standard-50': 'Chuẩn giữ chân (45–55s)',
    'deep-75': 'Phân tích sâu (65–80s)'
  };

  return {
    style,
    styleLabel: styleLabels[style] || 'Chuẩn giữ chân (45–55s)',
    pacingNote: parsed?.pacingNote || `Biên kịch trực tiếp bằng ${engineLabel}${articleSnippet ? ' (đã đọc bài báo gốc)' : ''}`,
    estimatedDuration: parsed?.estimatedDuration || (style === 'short-35' ? '32–40 giây' : style === 'deep-75' ? '65–80 giây' : '45–55 giây'),
    wordCount,
    tone: parsed?.tone || 'Điềm tĩnh, khách quan, giữ nhịp chặt',
    generatedBy: engineLabel,
    usedFullArticle: Boolean(articleSnippet),
    fullVoiceover,
    structuredScript,
    scenes: cleanScenes
  };
}

export async function analyzeEventClusters(clusters = [], options = {}) {
  const aiProvider = options.aiProvider || process.env.AI_PROVIDER || 'local';
  const apiKey =
    options.apiKey ||
    (aiProvider === 'gemini' ? process.env.GEMINI_API_KEY : aiProvider === 'openai' ? process.env.OPENAI_API_KEY : '');
  const ollamaBaseUrl = options.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
  const model =
    options.model ||
    (aiProvider === 'gemini'
      ? 'gemini-2.5-flash'
      : aiProvider === 'openai'
        ? 'gpt-4o-mini'
        : options.ollamaModel || 'qwen3-vl:4b-instruct');
  const maxClustersToAnalyze = options.maxClusters || 26;
  const topN = options.topN || 10;

  // Always include top mainstream clusters + top TikTok + Google Trends + Facebook radar clusters so social radar is never starved!
  const pickedMap = new Map();
  for (const c of clusters.slice(0, maxClustersToAnalyze)) {
    pickedMap.set(c.clusterId, c);
  }
  const addByPredicate = (pred, limit) => {
    let added = 0;
    for (const c of clusters) {
      if (added >= limit) break;
      if (pickedMap.has(c.clusterId)) continue;
      if (pred(c)) {
        pickedMap.set(c.clusterId, c);
        added++;
      }
    }
  };
  addByPredicate((c) => c.hasTikTokSignal || (c.platforms || []).includes('TikTok'), 12);
  addByPredicate((c) => c.hasGoogleTrends || (c.platforms || []).includes('Google Trends'), 8);
  addByPredicate((c) => (c.platforms || []).includes('Facebook') || (c.platforms || []).includes('YouTube'), 8);

  const candidateClusters = Array.from(pickedMap.values());
  const analyzed = [];
  const aiErrors = [];

  for (let i = 0; i < candidateClusters.length; i++) {
    const cluster = candidateClusters[i];
    const localBaseline = analyzeClusterLocally(cluster);

    // Use real LLM API for top candidates when API key or Ollama batch mode is explicitly enabled
    if ((aiProvider === 'gemini' || aiProvider === 'openai') && apiKey && i < Math.min(12, candidateClusters.length)) {
      try {
        const aiResult =
          aiProvider === 'gemini'
            ? await callGeminiAnalyst(cluster, apiKey, model)
            : await callOpenAiAnalyst(cluster, apiKey, model);

        analyzed.push(mergeAiWithSafetyGuard(cluster, localBaseline, aiResult, `${aiProvider.toUpperCase()} (${model})`));
        continue;
      } catch (err) {
        aiErrors.push({ clusterId: cluster.clusterId, error: String(err?.message || err) });
      }
    } else if (aiProvider === 'ollama-batch' && model && i < Math.min(5, candidateClusters.length)) {
      try {
        const aiResult = await callOllamaAnalyst(cluster, model, ollamaBaseUrl);
        analyzed.push(mergeAiWithSafetyGuard(cluster, localBaseline, aiResult, `Ollama Local (${model})`));
        continue;
      } catch (err) {
        aiErrors.push({ clusterId: cluster.clusterId, error: String(err?.message || err) });
      }
    }

    analyzed.push(localBaseline);
  }

  analyzed.sort((a, b) => b.priorityScore - a.priorityScore);

  const ranked = analyzed.map((topic, index) => ({
    rank: index + 1,
    ...topic
  }));

  const providerDisplay =
    aiProvider === 'ollama'
      ? `Local Fast + Ollama (${model})`
      : aiProvider === 'ollama-batch'
        ? `Ollama Batch (${model})`
        : apiKey && (aiProvider === 'gemini' || aiProvider === 'openai')
          ? `${aiProvider} (${model})`
          : 'Local Editorial Engine';

  return {
    analyzedAt: new Date().toISOString(),
    aiProviderUsed: providerDisplay,
    aiErrors,
    totalClustersAnalyzed: ranked.length,
    topTopics: ranked.slice(0, topN),
    allTopics: ranked
  };
}
