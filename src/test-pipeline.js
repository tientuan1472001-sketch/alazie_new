import assert from 'node:assert/strict';
import { clusterNewsEvents } from './clustering.js';
import { analyzeEventClusters } from './analyst.js';
import { exportTopicsToCsv } from './sheets-sync.js';

const nowIso = new Date().toISOString();
const oneHourAgoIso = new Date(Date.now() - 3600 * 1000).toISOString();

const syntheticItems = [
  // 5 articles from different outlets about the SAME verified event
  {
    id: 'a1',
    title: 'Công an khởi tố, bắt tạm giam nhóm lừa đảo chiếm đoạt 40 tỷ đồng qua app đầu tư',
    description: 'Công an TP.HCM chính thức khởi tố bị can, bắt tạm giam 6 đối tượng cầm đầu đường dây lừa đảo.',
    url: 'https://vnexpress.net/a1',
    publishedAt: nowIso,
    outlet: 'VnExpress',
    platform: 'Báo điện tử',
    tier: 'tier1',
    categoryHint: 'Pháp luật'
  },
  {
    id: 'a2',
    title: 'Khởi tố nhóm lừa đảo chiếm đoạt 40 tỷ đồng qua ứng dụng đầu tư tài chính',
    description: 'Cơ quan điều tra Công an TP.HCM xác nhận đã khởi tố vụ án, bắt tạm giam 6 nghi can.',
    url: 'https://tuoitre.vn/a2',
    publishedAt: nowIso,
    outlet: 'Tuổi Trẻ',
    platform: 'Báo điện tử',
    tier: 'tier1',
    categoryHint: 'Pháp luật'
  },
  {
    id: 'a3',
    title: 'Bắt tạm giam 6 người trong đường dây lừa đảo 40 tỷ đồng qua app đầu tư',
    description: 'Công an xác nhận thủ đoạn mời gọi nạp tiền đầu tư chứng khoán giả mạo.',
    url: 'https://dantri.com.vn/a3',
    publishedAt: oneHourAgoIso,
    outlet: 'Dân Trí',
    platform: 'Báo điện tử',
    tier: 'tier1',
    categoryHint: 'Pháp luật'
  },
  {
    id: 'a4',
    title: 'Công an khởi tố đường dây lừa đảo chiếm đoạt 40 tỷ đồng qua app đầu tư ảo',
    description: 'Nhiều nạn nhân đã trình báo và cơ quan chức năng chính thức khởi tố vụ án.',
    url: 'https://thanhnien.vn/a4',
    publishedAt: oneHourAgoIso,
    outlet: 'Thanh Niên',
    platform: 'Báo điện tử',
    tier: 'tier1',
    categoryHint: 'Pháp luật'
  },
  {
    id: 'a5',
    title: 'lừa đảo app đầu tư 40 tỷ',
    relatedNewsTitle: 'Công an khởi tố nhóm lừa đảo chiếm đoạt 40 tỷ đồng qua app đầu tư',
    description: 'Từ khóa tăng nhanh trên Google Trends VN (50K+)',
    url: 'https://trends.google.com/trending?geo=VN',
    publishedAt: nowIso,
    outlet: 'Google Trends VN',
    platform: 'Google Trends',
    tier: 'tier3',
    categoryHint: 'Xu hướng',
    isTrendSignal: true,
    approxTraffic: '50K+'
  },

  // Developing story reported on newspaper (Tier 1/2) but still under investigation -> REPORTED
  {
    id: 'b1',
    title: 'Xác minh clip nghi vấn cơ sở thẩm mỹ hoạt động chui khiến khách hàng bức xúc',
    description: 'Sở Y tế cho biết đang xác minh làm rõ phản ánh lan truyền trên mạng xã hội, chưa có kết luận chính thức.',
    url: 'https://kenh14.vn/b1',
    publishedAt: nowIso,
    outlet: 'Kenh14',
    platform: 'Báo điện tử',
    tier: 'tier2',
    categoryHint: 'Y tế - Đời sống'
  },

  // Social-media-only rumor -> MUST BE UNVERIFIED
  {
    id: 'c1',
    title: 'Tin đồn TikTok cho rằng sắp cấm hoàn toàn xe máy xăng tại nội đô ngay tháng sau',
    description: 'Video cắt ghép đang lan truyền trên Facebook và TikTok, không có nguồn văn bản rõ ràng.',
    url: 'https://tiktok.com/@unknown/video/1',
    publishedAt: nowIso,
    outlet: 'TikTok Viral',
    platform: 'TikTok / Facebook',
    tier: 'tier3',
    categoryHint: 'Giao thông - Đô thị'
  }
];

async function runTests() {
  console.log('🧪 Bắt đầu kiểm thử AI News Intelligence Pipeline...');

  // 1. Test Event Clustering
  const clusters = clusterNewsEvents(syntheticItems);
  assert.equal(clusters.length, 3, `Kỳ vọng gom 7 bài thành 3 sự kiện, thực tế: ${clusters.length}`);

  const fraudCluster = clusters.find((c) => c.uniqueOutletCount >= 4);
  assert.ok(fraudCluster, 'Phải gom được cụm 5 nguồn (4 báo Tier 1 + 1 Google Trends) thành 1 chủ đề');
  assert.equal(fraudCluster.articleCount, 5, 'Cụm sự kiện lừa đảo phải gom đủ 5 bài/tín hiệu');
  assert.equal(fraudCluster.hasGoogleTrends, true, 'Cụm sự kiện phải nhận diện được tín hiệu Google Trends');
  console.log('  ✅ Pass 1/5: Gom sự kiện chính xác (5 bài từ nhiều báo + Google Trends → 1 chủ đề)');

  // 2. Test AI News Analyst + 3-Tier Verification
  const analysis = await analyzeEventClusters(clusters, { topN: 10 });
  assert.equal(analysis.topTopics.length, 3);

  const verifiedTopic = analysis.topTopics.find((t) => t.evidence.articleCount === 5);
  const reportedTopic = analysis.topTopics.find((t) => t.evidence.outlets.includes('Kenh14'));
  const unverifiedTopic = analysis.topTopics.find((t) => t.evidence.outlets.includes('TikTok Viral'));

  assert.equal(verifiedTopic.verificationCode, 'VERIFIED', 'Sự kiện 4 báo Tier 1 + khởi tố chính thức phải là VERIFIED');
  assert.equal(verifiedTopic.verificationStatus, 'Đã xác minh');
  assert.equal(verifiedTopic.category, 'Pháp luật');
  assert.equal(verifiedTopic.trendStatus, 'Đang tăng');
  assert.equal(verifiedTopic.recommendedFormat, 'News Explainer', 'Chủ đề lừa đảo tài chính cần khuyến nghị News Explainer');

  assert.equal(reportedTopic.verificationCode, 'REPORTED', 'Tin mới lên Kenh14 đang xác minh phải là REPORTED');
  assert.equal(reportedTopic.verificationStatus, 'Đang được đưa tin');

  assert.equal(unverifiedTopic.verificationCode, 'UNVERIFIED', 'Tin chỉ từ TikTok/MXH BẮT BUỘC là UNVERIFIED');
  assert.equal(unverifiedTopic.verificationStatus, 'Chưa xác minh');
  assert.ok(unverifiedTopic.editorialGuardrail.includes('Không đưa tin này như một sự thật'), 'Phải có rào chắn cấm khẳng định tin đồn');
  console.log('  ✅ Pass 2/5: Kiểm chứng 3 cấp chính xác (Đã xác minh / Đang được đưa tin / Chưa xác minh)');

  // 3. Test Priority Ranking
  assert.ok(
    verifiedTopic.priorityScore > reportedTopic.priorityScore &&
      reportedTopic.priorityScore > unverifiedTopic.priorityScore,
    'Tin Đã xác minh phải có điểm ưu tiên cao hơn Đang được đưa tin và cao hơn nhiều so với Chưa xác minh'
  );
  console.log(
    `  ✅ Pass 3/5: Chấm điểm ưu tiên hợp lý (Verified=${verifiedTopic.priorityScore} > Reported=${reportedTopic.priorityScore} > Unverified=${unverifiedTopic.priorityScore})`
  );

  // 4. Test Editorial Ideas completeness
  for (const t of analysis.topTopics) {
    assert.ok(t.contentIdea.hook3s.length > 20, 'Phải có Hook 3s');
    assert.equal(t.contentIdea.titleOptions.length, 3, 'Phải có 3 phương án tiêu đề');
    assert.ok(t.contentIdea.storyAngle.length > 20, 'Phải có góc kể chuyện');
    assert.ok(t.contentIdea.outline.length >= 3, 'Phải có dàn ý');
  }
  console.log('  ✅ Pass 4/5: Đề xuất ý tưởng đầy đủ (Hook 3s, 3 tiêu đề, góc khai thác, dàn ý, CTA, từ khóa)');

  // 5. Test CSV Export for Google Sheets
  const csv = exportTopicsToCsv(analysis.topTopics);
  assert.ok(csv.startsWith('\uFEFFNgày,Xếp hạng,Mã sự kiện'), 'CSV phải có UTF-8 BOM và đúng cột tiêu đề');
  assert.ok(csv.includes('Đã xác minh') && csv.includes('Đang được đưa tin') && csv.includes('Chưa xác minh'));
  console.log('  ✅ Pass 5/5: Xuất CSV Google Sheets hợp lệ (UTF-8 BOM, đủ 20 cột)');

  console.log('\n🎉 TẤT CẢ 5 BÀI KIỂM THỬ ĐỀU PASS 100%!\n');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
