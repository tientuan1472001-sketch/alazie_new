import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectAllNews } from './collector.js';
import { clusterNewsEvents } from './clustering.js';
import { analyzeEventClusters } from './analyst.js';
import { exportTopicsToCsv } from './sheets-sync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');

async function main() {
  console.log('🔍 [1/4] Đang thu thập tin tức đa nguồn (Báo VN, Google Trends, YouTube, Social Radar)...');
  const collection = await collectAllNews();
  console.log(`   → Thành công ${collection.succeededSources}/${collection.totalSources} nguồn | Thu được ${collection.totalRawItems} bài viết.`);

  if (collection.totalRawItems === 0) {
    console.log('⚠️ Không tải được tin từ internet (có thể đang chạy trong môi trường không có mạng).');
    process.exit(0);
  }

  console.log('🧩 [2/4] Đang lọc trùng & gom sự kiện...');
  const clusters = clusterNewsEvents(collection.items);
  console.log(`   → Gom thành ${clusters.length} chủ đề sự kiện độc lập.`);

  console.log('🧠 [3/4] AI News Analyst đang phân loại, kiểm chứng 3 cấp & chấm điểm ưu tiên...');
  const analysis = await analyzeEventClusters(clusters, { topN: 10 });

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const brief = {
    generatedAt: new Date().toISOString(),
    mode: 'cli-scan',
    aiProviderUsed: analysis.aiProviderUsed,
    stats: {
      totalSources: collection.totalSources,
      succeededSources: collection.succeededSources,
      failedSources: collection.failedSources,
      totalRawItems: collection.totalRawItems,
      totalClusters: clusters.length,
      verifiedCount: analysis.topTopics.filter((t) => t.verificationCode === 'VERIFIED').length,
      reportedCount: analysis.topTopics.filter((t) => t.verificationCode === 'REPORTED').length,
      unverifiedCount: analysis.topTopics.filter((t) => t.verificationCode === 'UNVERIFIED').length
    },
    sourceReport: collection.sourceReport,
    topTopics: analysis.topTopics,
    allTopics: analysis.allTopics
  };

  const outJson = path.join(DATA_DIR, 'latest-daily-brief.json');
  const outCsv = path.join(DATA_DIR, `daily-news-${new Date().toISOString().slice(0, 10)}.csv`);
  fs.writeFileSync(outJson, JSON.stringify(brief, null, 2), 'utf8');
  fs.writeFileSync(outCsv, exportTopicsToCsv(analysis.topTopics), 'utf8');

  console.log(`✅ [4/4] Đã lưu Top ${analysis.topTopics.length} chủ đề hôm nay:`);
  console.log(`   - JSON: ${outJson}`);
  console.log(`   - CSV (Google Sheets): ${outCsv}\n`);

  for (const t of analysis.topTopics) {
    const icon = t.verificationCode === 'VERIFIED' ? '🟢' : t.verificationCode === 'REPORTED' ? '🟡' : '🔴';
    console.log(`#${t.rank} [${t.priorityScore}đ] ${icon} ${t.verificationStatus} | ${t.recommendedFormat} | (${t.evidence.uniqueOutletCount} nguồn)`);
    console.log(`   ${t.topicTitle}`);
    console.log(`   Hook: ${t.contentIdea.hook3s}\n`);
  }
}

main().catch((err) => {
  console.error('Lỗi chạy pipeline:', err);
  process.exit(1);
});
