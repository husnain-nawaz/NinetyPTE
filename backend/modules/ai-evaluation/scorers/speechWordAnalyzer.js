function normalizeToken(word = '') {
  return String(word)
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
}

function classifyAccuracy(accuracy) {
  if (accuracy >= 80) return 'good';
  if (accuracy >= 50) return 'avg';
  return 'bad';
}

/**
 * Aligns reference passage tokens against Gemini's heard transcript and word accuracies,
 * producing exact color-coded `speechTokens` and `wordStats` for the AI Score modal.
 */
export function buildSpeechTokensAndStats({
  referenceText = '',
  detectedTranscript = '',
  modelWordScores = [],
  overallScore = 0,
  isSilent = false,
}) {
  const refTokens = String(referenceText || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!refTokens.length) {
    return {
      speechTokens: [],
      wordStats: { good: 0, avg: 0, bad: 0, total: 0 },
    };
  }

  // Silence or empty attempt marks all reference words as missed (0%)
  if (isSilent || Number(overallScore) <= 0) {
    const speechTokens = refTokens.map((text, index) => ({
      index,
      text,
      accuracy: 0,
      status: 'bad',
    }));
    return {
      speechTokens,
      wordStats: { good: 0, avg: 0, bad: refTokens.length, total: refTokens.length },
    };
  }

  const normalizedModelScores = Array.isArray(modelWordScores) ? modelWordScores : [];
  const detectedWords = String(detectedTranscript || '')
    .trim()
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
  const detectedQueue = [...detectedWords];

  let good = 0;
  let avg = 0;
  let bad = 0;

  const speechTokens = refTokens.map((rawWord, index) => {
    const cleanRef = normalizeToken(rawWord);
    const modelEntry =
      normalizedModelScores[index] &&
      (!modelEntryMatches(normalizedModelScores[index], cleanRef)
        ? normalizedModelScores.find((m) => normalizeToken(m?.word || m?.w) === cleanRef)
        : normalizedModelScores[index]);

    let accuracy = null;
    if (modelEntry && Number.isFinite(Number(modelEntry.accuracy ?? modelEntry.a))) {
      accuracy = Math.round(Math.max(0, Math.min(100, Number(modelEntry.accuracy ?? modelEntry.a))));
    } else if (detectedWords.length > 0 && cleanRef) {
      const hitIdx = detectedQueue.indexOf(cleanRef);
      if (hitIdx !== -1 && hitIdx <= 6) {
        detectedQueue.splice(hitIdx, 1);
        accuracy = Math.max(72, Math.min(98, Math.round(Number(overallScore) + 8)));
      } else if (detectedWords.includes(cleanRef)) {
        accuracy = 68;
      } else {
        accuracy = 22;
      }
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

  return {
    speechTokens,
    wordStats: { good, avg, bad, total: refTokens.length },
  };
}

function modelEntryMatches(entry, cleanRef) {
  return normalizeToken(entry?.word || entry?.w || '') === cleanRef;
}

/**
 * Fallback deterministic phoneme map used only if AI word-detail endpoint is unavailable.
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
