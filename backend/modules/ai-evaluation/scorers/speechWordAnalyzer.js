function normalizeToken(word = '') {
  return String(word)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

export function isScriptedSpeakingTask(taskSlug) {
  return taskSlug === 'read-aloud' || taskSlug === 'repeat-sentence';
}

function classifyAccuracy(accuracy) {
  if (accuracy >= 80) return 'good';
  if (accuracy >= 50) return 'avg';
  return 'bad';
}

/**
 * Computes Longest Common Subsequence matches between normalized reference passage tokens
 * and spoken transcript tokens so off-script gibberish cannot falsely turn passage words green.
 */
function computeOrderedMatchedIndices(refNorms, spokenNorms) {
  const n = refNorms.length;
  const m = spokenNorms.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      if (refNorms[i] && refNorms[i] === spokenNorms[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const matchedRefIndices = new Set();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (refNorms[i] && refNorms[i] === spokenNorms[j]) {
      matchedRefIndices.add(i);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i += 1;
    } else {
      j += 1;
    }
  }

  return matchedRefIndices;
}

/**
 * Aligns reference passage tokens against Gemini's heard transcript and word accuracies,
 * returning color-coded `speechTokens`, honest `wordStats`, and `coverageRatio`.
 */
export function buildSpeechTokensAndStats({
  referenceText = '',
  detectedTranscript = '',
  modelWordScores = [],
  overallScore = 0,
  pronunciationScore = 0,
  isSilent = false,
  requireTranscript = false,
}) {
  const refTokens = String(referenceText || '')
    .trim()
    .split(/\s+/)
    .filter(normalizeToken);

  if (!refTokens.length) {
    return {
      speechTokens: [],
      wordStats: { good: 0, avg: 0, bad: 0, total: 0 },
      coverageRatio: 0,
    };
  }

  const detectedWords = String(detectedTranscript || '')
    .trim()
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);

  if (isSilent || (requireTranscript ? !detectedWords.length : Number(overallScore) <= 0)) {
    const speechTokens = refTokens.map((text, index) => ({
      index,
      text,
      accuracy: 0,
      status: 'bad',
    }));
    return {
      speechTokens,
      wordStats: { good: 0, avg: 0, bad: refTokens.length, total: refTokens.length, matched: 0 },
      coverageRatio: 0,
    };
  }

  const refNorms = refTokens.map(normalizeToken);

  const hasTranscript = detectedWords.length > 0;
  const matchedIndices = hasTranscript
    ? computeOrderedMatchedIndices(refNorms, detectedWords)
    : null;
  const normalizedModelScores = Array.isArray(modelWordScores) ? modelWordScores : [];

  let good = 0;
  let avg = 0;
  let bad = 0;

  const speechTokens = refTokens.map((rawWord, index) => {
    const cleanRef = refNorms[index];
    const inOrderedSpeech = hasTranscript ? matchedIndices.has(index) : true;
    const modelEntry = normalizedModelScores[index];
    const modelMatchesWord =
      modelEntry &&
      normalizeToken(modelEntry?.word || modelEntry?.w || cleanRef) === cleanRef;

    let accuracy = 0;

    if (hasTranscript && !inOrderedSpeech) {
      // Skipped, omitted, or substituted word must ALWAYS be flagged missed/bad (red)
      const nearHit = detectedWords.includes(cleanRef);
      accuracy = nearHit ? 42 : 12;
    } else if (modelMatchesWord && Number.isFinite(Number(modelEntry.accuracy ?? modelEntry.a))) {
      accuracy = Math.round(Math.max(0, Math.min(100, Number(modelEntry.accuracy ?? modelEntry.a))));
      if (!requireTranscript && hasTranscript && accuracy < 35) accuracy = 55;
    } else if (hasTranscript && inOrderedSpeech) {
      const basePron = Number(pronunciationScore) || Number(overallScore) || 70;
      accuracy = Math.round(Math.max(45, Math.min(96, basePron)));
    } else {
      accuracy = Math.round(Math.max(0, Math.min(100, Number(overallScore))));
    }

    const status = classifyAccuracy(accuracy);
    if (status === 'good') good += 1;
    else if (status === 'avg') avg += 1;
    else bad += 1;

    return {
      index,
      text: rawWord,
      accuracy,
      status,
    };
  });

  const coverageRatio = hasTranscript
    ? matchedIndices.size / refTokens.length
    : Math.min(1, (good + avg * 0.6) / refTokens.length);

  return {
    speechTokens,
    wordStats: { good, avg, bad, total: refTokens.length, matched: matchedIndices?.size },
    coverageRatio,
  };
}

/**
 * Combines scripted passage coverage with fluency and pronunciation.
 */
export function calibrateSpeakingScoresWithCoverage({
  skill,
  taskSlug,
  evaluated,
  detectedTranscript = '',
  coverageRatio = 1,
  totalRefWords = 0,
  scoreFromPassage = false,
}) {
  if (skill !== 'speaking') return evaluated;
  const wordsSpoken = String(detectedTranscript || '')
    .trim()
    .split(/\s+/)
    .filter(normalizeToken).length;

  if (wordsSpoken === 0 || (scoreFromPassage && coverageRatio === 0)) {
    return {
      ...evaluated,
      overallScore: 0,
      contentScore: 0,
      pronunciationScore: 0,
      fluencyScore: 0,
    };
  }

  if (!isScriptedSpeakingTask(taskSlug) || totalRefWords <= 0) {
    return evaluated;
  }

  const matchedCount = Math.round(coverageRatio * totalRefWords);
  const offScriptWords = Math.max(0, wordsSpoken - matchedCount);
  const offScriptPenalty = Math.min(18, Math.round((offScriptWords / Math.max(1, totalRefWords)) * 20));

  const coverageScore = Math.round(coverageRatio * 90) - offScriptPenalty;
  const contentCap = Math.max(8, coverageScore);
  const contentScore = scoreFromPassage
    ? Math.max(0, coverageScore)
    : Math.min(evaluated.contentScore ?? contentCap, contentCap);

  let skillCeiling = 90;
  if (coverageRatio < 0.3) {
    skillCeiling = Math.round(14 + coverageRatio * 60);
  } else if (coverageRatio < 0.7) {
    skillCeiling = Math.round(24 + coverageRatio * 80);
  }

  const pronunciationScore = Math.min(
    evaluated.pronunciationScore ?? skillCeiling,
    skillCeiling
  );
  const fluencyScore = Math.min(
    evaluated.fluencyScore ?? skillCeiling,
    skillCeiling
  );

  const calibratedOverall = Math.round(
    contentScore * 0.4 + pronunciationScore * 0.3 + fluencyScore * 0.3
  );

  return {
    ...evaluated,
    contentScore,
    pronunciationScore,
    fluencyScore,
    overallScore: scoreFromPassage
      ? calibratedOverall
      : Math.max(0, Math.min(90, Math.min(evaluated.overallScore, calibratedOverall))),
  };
}

/**
 * Fallback deterministic phoneme map used only if AI word-detail endpoint fails.
 */
export function buildFallbackWordDetail(word = '', accuracy = 65) {
  const clean = normalizeToken(word) || String(word || '').trim() || 'word';
  const pct = Math.round(Math.max(0, Math.min(100, Number(accuracy) || 0)));
  const rating = pct >= 80 ? 'Good' : pct >= 50 ? 'Average' : 'Poor';
  const letters = clean.split('');
  const phonemes = letters.map((ch, idx) => {
    const localAcc = Math.max(0, Math.min(100, pct + ((idx % 3) - 1) * 12));
    return {
      symbol: ch,
      soundLabel: `Sound: ${ch.toUpperCase()}`,
      accuracy: localAcc,
      status: classifyAccuracy(localAcc),
    };
  });

  return {
    word: String(word || clean),
    accuracy: pct,
    rating,
    usIpa: `/${clean}/`,
    ukIpa: `/${clean}/`,
    phonemes,
    source: 'fallback',
  };
}
