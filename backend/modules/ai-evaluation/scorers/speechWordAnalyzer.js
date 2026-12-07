function normalizeToken(word = '') {
  return String(word)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

const FILLER_NOISE_TOKENS = new Set([
  'uh', 'uhh', 'um', 'umm', 'ummm', 'erm', 'er', 'ah', 'ahh', 'eh',
  'hm', 'hmm', 'hmmm', 'mm', 'mmm', 'mhm', 'huh', 'blah', 'blabla',
  'blablabla', 'la', 'lalala', 'ha', 'haha', 'hahaha',
]);

/**
 * Strips non-English scripts/characters, vocalized filler noises, and unintelligible
 * gibberish tokens so only genuine English words remain in PTE speaking transcripts.
 */
export function sanitizeStrictEnglishTranscript(rawTranscript = '') {
  const normalized = String(rawTranscript || '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, '-')
    .trim();

  if (!normalized) {
    return { transcript: '', removedNonEnglish: false };
  }

  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const kept = [];
  let removedNonEnglish = false;

  for (const token of rawTokens) {
    if (/[^\x20-\x7E]/.test(token)) {
      removedNonEnglish = true;
      continue;
    }

    const core = token.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
    if (!core) {
      continue;
    }

    const lettersOnly = core.replace(/[^a-zA-Z]/g, '');
    const lowerLetters = lettersOnly.toLowerCase();
    const isTripleRepeated = /(.)\1\1/i.test(lowerLetters);
    const isFiller = Boolean(lowerLetters) && FILLER_NOISE_TOKENS.has(lowerLetters);
    const isVowellessGibberish =
      lowerLetters.length >= 3 &&
      !/[aeiouy]/.test(lowerLetters) &&
      lettersOnly !== lettersOnly.toUpperCase();

    if (isFiller || isTripleRepeated || isVowellessGibberish) {
      removedNonEnglish = true;
      continue;
    }

    kept.push(token);
  }

  const transcript = kept.join(' ').replace(/\s+([.,!?;:])/g, '$1').trim();
  return { transcript, removedNonEnglish };
}

export function isScriptedSpeakingTask(taskSlug) {
  return taskSlug === 'read-aloud' || taskSlug === 'repeat-sentence';
}

const SHORT_ANSWER_STOPWORDS = new Set(['a', 'an', 'the', 'its', "it's", 'it', 'is', 'that', "that's", 'they', 'are', 'to', 'of']);
const SHORT_ANSWER_NEGATIONS = new Set(['no', 'not', 'never', "don't", "doesn't", "isn't", "aren't", 'neither', 'nor']);
const NUMBER_WORD_DIGITS = new Map([
  ['zero', '0'], ['one', '1'], ['two', '2'], ['three', '3'], ['four', '4'], ['five', '5'],
  ['six', '6'], ['seven', '7'], ['eight', '8'], ['nine', '9'], ['ten', '10'],
  ['eleven', '11'], ['twelve', '12'], ['thirteen', '13'], ['fourteen', '14'], ['fifteen', '15'],
  ['sixteen', '16'], ['seventeen', '17'], ['eighteen', '18'], ['nineteen', '19'], ['twenty', '20'],
  ['thirty', '30'], ['forty', '40'], ['fifty', '50'], ['sixty', '60'], ['seventy', '70'],
  ['eighty', '80'], ['ninety', '90'], ['hundred', '100'],
]);

function normalizeShortAnswerTokens(text = '') {
  const mapped = String(text || '')
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9']+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => NUMBER_WORD_DIGITS.get(tok) || tok);

  const folded = [];
  for (let i = 0; i < mapped.length; i += 1) {
    const cur = Number(mapped[i]);
    const next = Number(mapped[i + 1]);
    if (
      /^(20|30|40|50|60|70|80|90)$/.test(mapped[i]) &&
      i + 1 < mapped.length &&
      /^[1-9]$/.test(mapped[i + 1]) &&
      Number.isFinite(cur) &&
      Number.isFinite(next)
    ) {
      folded.push(String(cur + next));
      i += 1;
    } else {
      folded.push(mapped[i]);
    }
  }
  return folded;
}

/**
 * Extracts unique displayable accepted answers from `modelAnswer` (`acceptedAnswers`, `answers`, or `sampleAnswer`).
 */
export function extractAcceptedShortAnswers(modelAnswer = {}) {
  const rawList = Array.isArray(modelAnswer?.acceptedAnswers) && modelAnswer.acceptedAnswers.length
    ? modelAnswer.acceptedAnswers
    : Array.isArray(modelAnswer?.answers) && modelAnswer.answers.length
      ? modelAnswer.answers
      : typeof modelAnswer?.acceptedAnswers === 'string'
        ? modelAnswer.acceptedAnswers.split(/[\n,;]+/)
        : typeof modelAnswer?.sampleAnswer === 'string'
          ? modelAnswer.sampleAnswer.split(/[/\n,;]+/)
          : [];

  const seen = new Set();
  const result = [];
  for (const item of rawList) {
    const clean = String(item || '').trim().replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

/**
 * Matches a spoken transcript against any acceptable short answer configured by Super Admin.
 */
export function matchShortQuestionAnswer(detectedTranscript = '', acceptedAnswers = []) {
  const spokenTokens = normalizeShortAnswerTokens(detectedTranscript);
  if (!spokenTokens.length || !Array.isArray(acceptedAnswers) || !acceptedAnswers.length) {
    return { matched: false, matchedAnswer: null };
  }

  const spokenCore = spokenTokens.filter((t) => !SHORT_ANSWER_STOPWORDS.has(t));
  const spokenText = spokenTokens.join(' ');
  const spokenCoreText = spokenCore.join(' ');

  const sortedCandidates = [...acceptedAnswers].sort(
    (a, b) => normalizeShortAnswerTokens(b).length - normalizeShortAnswerTokens(a).length
  );

  for (const candidate of sortedCandidates) {
    const ansTokens = normalizeShortAnswerTokens(candidate);
    if (!ansTokens.length) continue;
    const ansCore = ansTokens.filter((t) => !SHORT_ANSWER_STOPWORDS.has(t));
    const checkTokens = ansCore.length ? ansCore : ansTokens;
    const checkText = checkTokens.join(' ');
    const ansFullText = ansTokens.join(' ');

    if (spokenText === ansFullText || (spokenCoreText && spokenCoreText === checkText)) {
      return { matched: true, matchedAnswer: candidate };
    }

    // Match contiguous phrase occurrences in either full or stopword-stripped tokens, ignoring negated hits.
    for (const haystack of [spokenTokens, spokenCore]) {
      if (haystack.length < checkTokens.length) continue;
      for (let idx = 0; idx <= haystack.length - checkTokens.length; idx += 1) {
        let allEqual = true;
        for (let k = 0; k < checkTokens.length; k += 1) {
          const a = haystack[idx + k];
          const b = checkTokens[k];
          if (a !== b && `${a}s` !== b && `${b}s` !== a) {
            allEqual = false;
            break;
          }
        }
        if (allEqual) {
          const prevWord = idx > 0 ? haystack[idx - 1] : '';
          if (!SHORT_ANSWER_NEGATIONS.has(prevWord)) {
            return { matched: true, matchedAnswer: candidate };
          }
        }
      }
    }
  }

  return { matched: false, matchedAnswer: null };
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
  acceptedAnswers = [],
}) {
  if (skill !== 'speaking') return evaluated;
  const { transcript: strictEnglishText } = sanitizeStrictEnglishTranscript(detectedTranscript);
  const wordsSpoken = strictEnglishText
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

  if (taskSlug === 'answer-short-question' && Array.isArray(acceptedAnswers) && acceptedAnswers.length > 0) {
    const { matched, matchedAnswer } = matchShortQuestionAnswer(detectedTranscript, acceptedAnswers);
    const pron = Math.max(0, Math.min(90, Math.round(Number(evaluated.pronunciationScore) || 78)));
    const fluency = Math.max(0, Math.min(90, Math.round(Number(evaluated.fluencyScore) || 78)));
    if (matched) {
      const strongPron = Math.max(70, pron);
      const strongFluency = Math.max(70, fluency);
      const overall = Math.round(90 * 0.5 + strongPron * 0.25 + strongFluency * 0.25);
      return {
        ...evaluated,
        contentScore: 90,
        pronunciationScore: strongPron,
        fluencyScore: strongFluency,
        overallScore: Math.max(80, Math.min(90, overall)),
        feedbackSummary: `Correct answer! Your response matched "${matchedAnswer}".`,
        matchedAnswer,
      };
    }
    return {
      ...evaluated,
      contentScore: 0,
      pronunciationScore: Math.min(pron, 65),
      fluencyScore: Math.min(fluency, 65),
      overallScore: 10,
      feedbackSummary: `Expected accepted answer: ${acceptedAnswers.join(' / ')}. Your speech did not match any accepted answer.`,
      matchedAnswer: null,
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
