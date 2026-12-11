/**
 * Event Clustering & Deduplication Engine (Vietnamese-aware)
 * Gom nhiều bài báo / tín hiệu MXH cùng nói về một sự kiện thành một Chủ đề (Event Cluster)
 */

const VIETNAMESE_STOPWORDS = new Set([
  'va', 'cua', 'cho', 'trong', 'voi', 'tai', 'tu', 'den', 've', 'la', 'duoc', 'bi',
  'da', 'dang', 'se', 'khong', 'nhung', 'cac', 'mot', 'nhieu', 'nguoi', 'sau', 'khi',
  'tren', 'duoi', 'theo', 'qua', 'ra', 'vao', 'len', 'xuong', 'bi', 'do', 'vi', 'nhu',
  'de', 'ma', 'hay', 'hoac', 'nay', 'kia', 'ay', 'do', 'rat', 'hon', 'nhat', 'moi',
  'lai', 'cung', 'chi', 'can', 'phai', 'nen', 'co', 'khac', 'nhau', 'giua', 'truoc',
  'hom', 'nay', 'ngay', 'thang', 'nam', 'gio', 'phut', 'lan', 'su', 'viec', 'tin',
  'video', 'anh', 'clip', 'nong', 'moi', 'cap', 'nhat', 'thong', 'bao', 'chi', 'tiet',
  'chinh', 'thuc', 'tphcm', 'tp', 'hcm', 'viet', 'nam', 'ha', 'noi', 'bo', 'so', 'ban',
  'xem', 'them', 'doc', 'tiep', 'vi', 'sao', 'the', 'nao', 'bao', 'nhieu', 'ai', 'dau'
]);

export function removeVietnameseAccents(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeText(str = '') {
  return removeVietnameseAccents(String(str).toLowerCase())
    .replace(/^(video|anh|clip|nong|tin moi|truc tiep|infographic)\s*[:|-]\s*/gi, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractTokens(text = '') {
  const norm = normalizeText(text);
  if (!norm) return [];
  return norm
    .split(' ')
    .filter((w) => w.length >= 2 && !VIETNAMESE_STOPWORDS.has(w));
}

function extractBigrams(tokens) {
  const bigrams = new Set();
  for (let i = 0; i < tokens.length - 1; i++) {
    bigrams.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

function extractProperNouns(originalText = '') {
  // Match multi-word capitalized Vietnamese names / locations / acronyms (excluding sentence start alone)
  const matches = originalText.match(/(?:[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ][a-zàáâãèéêìíòóôõùúăđĩũơưạ-ỹ]{1,}(?:\s+[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯẠ-Ỹ][a-zàáâãèéêìíòóôõùúăđĩũơưạ-ỹ]{1,})+|\b[A-Z0-9]{2,6}\b)/g) || [];
  return new Set(
    matches
      .map((m) => normalizeText(m))
      .filter((m) => m.length >= 3 && !['viet nam', 'ha noi', 'tp hcm', 'cong an', 'ubnd'].includes(m))
  );
}

function setIntersectionCount(setA, setB) {
  let count = 0;
  const [smaller, larger] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  for (const val of smaller) {
    if (larger.has(val)) count++;
  }
  return count;
}

function computeSimilarity(sigA, sigB) {
  if (sigA.tokenSet.size === 0 || sigB.tokenSet.size === 0) return 0;

  const commonTokens = setIntersectionCount(sigA.tokenSet, sigB.tokenSet);
  if (commonTokens < 2) return 0;

  const diceTokens = (2 * commonTokens) / (sigA.tokenSet.size + sigB.tokenSet.size);

  const commonBigrams = setIntersectionCount(sigA.bigrams, sigB.bigrams);
  const diceBigrams =
    sigA.bigrams.size + sigB.bigrams.size > 0
      ? (2 * commonBigrams) / (sigA.bigrams.size + sigB.bigrams.size)
      : 0;

  const commonEntities = setIntersectionCount(sigA.entities, sigB.entities);
  const entityBoost = commonEntities > 0 ? Math.min(0.22, commonEntities * 0.12) : 0;

  // Substring containment for trend keywords (e.g., short Google Trends term inside full article title)
  let trendBonus = 0;
  if (sigA.isTrendSignal || sigB.isTrendSignal) {
    const shortSig = sigA.normTitle.length <= sigB.normTitle.length ? sigA : sigB;
    const longSig = shortSig === sigA ? sigB : sigA;
    if (shortSig.normTitle.length >= 5 && longSig.normFull.includes(shortSig.normTitle)) {
      trendBonus = 0.55;
    }
  }

  return Math.min(1, diceTokens * 0.58 + diceBigrams * 0.42 + entityBoost + trendBonus);
}

function buildSignature(item) {
  const titleText = `${item.title || ''} ${item.relatedNewsTitle || ''}`.trim();
  const titleTokens = extractTokens(titleText);
  const descTokens = extractTokens((item.description || '').slice(0, 180));
  const combinedTokens = [...titleTokens, ...descTokens.slice(0, 14)];

  return {
    normTitle: normalizeText(titleText),
    normFull: normalizeText(`${titleText} ${item.description || ''}`),
    tokenSet: new Set(titleTokens.length >= 4 ? titleTokens : combinedTokens),
    bigrams: extractBigrams(titleTokens),
    entities: extractProperNouns(titleText),
    isTrendSignal: Boolean(item.isTrendSignal)
  };
}

function pickRepresentativeItem(items) {
  const tierWeight = { tier1: 3, tier2: 2, tier3: 1 };
  return [...items].sort((a, b) => {
    const tDiff = (tierWeight[b.tier] || 0) - (tierWeight[a.tier] || 0);
    if (tDiff !== 0) return tDiff;
    const trendPenalty = (a.isTrendSignal ? 1 : 0) - (b.isTrendSignal ? 1 : 0);
    if (trendPenalty !== 0) return trendPenalty;
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  })[0];
}

export function clusterNewsEvents(items = [], options = {}) {
  const threshold = options.similarityThreshold ?? 0.36;

  // Process regular news articles first (Tier 1 -> Tier 2 -> Tier 3), then Google Trends signals so trends attach to matching news clusters!
  const tierOrder = { tier1: 1, tier2: 2, tier3: 3 };
  const sortedItems = [...items].sort((a, b) => {
    const trendDiff = (a.isTrendSignal ? 1 : 0) - (b.isTrendSignal ? 1 : 0);
    if (trendDiff !== 0) return trendDiff;
    const tierDiff = (tierOrder[a.tier] || 3) - (tierOrder[b.tier] || 3);
    if (tierDiff !== 0) return tierDiff;
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
  });

  const clusters = [];

  for (const item of sortedItems) {
    const sig = buildSignature(item);
    let bestCluster = null;
    let bestScore = 0;

    for (const cluster of clusters) {
      // Compare against cluster representative + up to 2 recent items in cluster
      let score = computeSimilarity(sig, cluster.centroidSig);
      if (score < threshold && cluster.sigs.length > 1) {
        for (const extraSig of cluster.sigs.slice(1, 3)) {
          score = Math.max(score, computeSimilarity(sig, extraSig));
        }
      }

      const requiredThreshold = item.isTrendSignal ? 0.32 : threshold;
      if (score >= requiredThreshold && score > bestScore) {
        bestScore = score;
        bestCluster = cluster;
      }
    }

    if (bestCluster) {
      bestCluster.items.push(item);
      bestCluster.sigs.push(sig);
      // Enrich centroid entity/token footprint cautiously without drifting too wide
      for (const entity of sig.entities) {
        bestCluster.centroidSig.entities.add(entity);
      }
    } else {
      clusters.push({
        items: [item],
        sigs: [sig],
        centroidSig: {
          normTitle: sig.normTitle,
          normFull: sig.normFull,
          tokenSet: new Set(sig.tokenSet),
          bigrams: new Set(sig.bigrams),
          entities: new Set(sig.entities),
          isTrendSignal: sig.isTrendSignal
        }
      });
    }
  }

  // Transform internal clusters into clean structured Event Clusters
  const structuredClusters = clusters.map((cluster, idx) => {
    const rep = pickRepresentativeItem(cluster.items);
    const outletsSet = new Set();
    const platformsSet = new Set();
    const tierCounts = { tier1: 0, tier2: 0, tier3: 0 };
    const tier1Outlets = new Set();
    const tier2Outlets = new Set();
    const tier3Outlets = new Set();

    let hasGoogleTrends = false;
    let hasTikTokSignal = false;
    let maxTraffic = null;
    let earliestMs = Infinity;
    let latestMs = 0;

    // Deduplicate same outlet within same cluster for fair source count
    const uniqueOutletArticles = [];
    const seenOutletTitle = new Set();

    for (const item of cluster.items) {
      const outletKey = (item.outlet || 'Unknown').trim();
      outletsSet.add(outletKey);
      platformsSet.add(item.platform || 'Báo điện tử');

      if (item.tier === 'tier1') {
        tierCounts.tier1++;
        tier1Outlets.add(outletKey);
      } else if (item.tier === 'tier2') {
        tierCounts.tier2++;
        tier2Outlets.add(outletKey);
      } else {
        tierCounts.tier3++;
        tier3Outlets.add(outletKey);
      }

      if (item.isTrendSignal || item.platform === 'Google Trends') {
        hasGoogleTrends = true;
        if (item.approxTraffic) maxTraffic = item.approxTraffic;
      }
      if (item.platform === 'TikTok' || /tiktok/i.test(`${item.title} ${item.sourceId || ''} ${item.outlet || ''}`)) {
        hasTikTokSignal = true;
        platformsSet.add('TikTok');
      }

      const ms = Date.parse(item.publishedAt);
      if (!Number.isNaN(ms)) {
        if (ms < earliestMs) earliestMs = ms;
        if (ms > latestMs) latestMs = ms;
      }

      const key = `${outletKey.toLowerCase()}::${normalizeText(item.title).slice(0, 40)}`;
      if (!seenOutletTitle.has(key)) {
        seenOutletTitle.add(key);
        uniqueOutletArticles.push({
          title: item.title,
          description: item.description,
          url: item.url,
          outlet: outletKey,
          platform: item.platform,
          tier: item.tier,
          publishedAt: item.publishedAt,
          imageUrl: item.imageUrl || ''
        });
      }
    }

    const firstSeenAt = Number.isFinite(earliestMs) ? new Date(earliestMs).toISOString() : rep.publishedAt;
    const lastSeenAt = latestMs > 0 ? new Date(latestMs).toISOString() : rep.publishedAt;
    const imageUrl = cluster.items.find((i) => i.imageUrl)?.imageUrl || '';

    return {
      clusterId: `evt-${Date.now().toString(36)}-${idx + 1}`,
      representativeTitle: rep.title,
      representativeSummary: rep.description || '',
      categoryHint: rep.categoryHint || 'Xã hội',
      imageUrl,
      articleCount: uniqueOutletArticles.length,
      uniqueOutletCount: outletsSet.size,
      outlets: Array.from(outletsSet),
      platforms: Array.from(platformsSet),
      tier1Outlets: Array.from(tier1Outlets),
      tier2Outlets: Array.from(tier2Outlets),
      tier3Outlets: Array.from(tier3Outlets),
      tierCounts,
      hasGoogleTrends,
      hasTikTokSignal,
      approxTraffic: maxTraffic,
      firstSeenAt,
      lastSeenAt,
      articles: uniqueOutletArticles.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    };
  });

  // Sort clusters by multi-source signal strength & freshness before handing top candidates to AI News Analyst
  structuredClusters.sort((a, b) => {
    const scoreA =
      a.uniqueOutletCount * 14 +
      a.tier1Outlets.length * 10 +
      (a.hasGoogleTrends ? 18 : 0) +
      Math.max(0, 24 - (Date.now() - Date.parse(a.lastSeenAt)) / 3600000);
    const scoreB =
      b.uniqueOutletCount * 14 +
      b.tier1Outlets.length * 10 +
      (b.hasGoogleTrends ? 18 : 0) +
      Math.max(0, 24 - (Date.now() - Date.parse(b.lastSeenAt)) / 3600000);
    return scoreB - scoreA;
  });

  return structuredClusters;
}
