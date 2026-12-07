export const WFD_TASK = 'write-from-dictation';

export function isWriteFromDictationTask(skill, taskSlug) {
  return skill === 'listening' && taskSlug === WFD_TASK;
}

function normalizeDictationWord(word = '') {
  return String(word || '')
    .trim()
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
}

function editDistance(a = '', b = '') {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export function readWriteFromDictationQuestion({ promptText = '', transcriptText = '', modelAnswer = {} } = {}) {
  const sentence = String(
    transcriptText || modelAnswer?.referenceSentence || promptText || ''
  ).trim();
  return { sentence };
}

export function writeFromDictationQuestionError({ sentence }) {
  if (!String(sentence || '').trim()) {
    return 'Enter the dictation sentence students will hear and type.';
  }
  return '';
}

export function analyzeDictationResponse(referenceSentence = '', responseText = '') {
  const cleanRef = String(referenceSentence || '').trim();
  const cleanUser = String(responseText || '').trim();
  const refRaw = cleanRef ? cleanRef.split(/\s+/).filter(Boolean) : [];
  const userRaw = cleanUser ? cleanUser.split(/\s+/).filter(Boolean) : [];
  const refNorm = refRaw.map(normalizeDictationWord);
  const userNorm = userRaw.map(normalizeDictationWord);

  const m = refNorm.length;
  const n = userNorm.length;
  const lcs = Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => 0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      lcs[i][j] = refNorm[i] && refNorm[i] === userNorm[j]
        ? 1 + lcs[i + 1][j + 1]
        : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const analyzedTokens = [];
  const missedWords = [];
  const extraWords = [];
  let matchedCount = 0;
  let nearMatchCredit = 0;

  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && refNorm[i] && refNorm[i] === userNorm[j]) {
      matchedCount += 1;
      analyzedTokens.push({ text: userRaw[j], status: 'correct' });
      i += 1;
      j += 1;
    } else if (
      i < m &&
      j < n &&
      lcs[i + 1][j] === lcs[i][j + 1] &&
      refNorm[i] &&
      userNorm[j]
    ) {
      const dist = editDistance(refNorm[i], userNorm[j]);
      if (Math.max(refNorm[i].length, userNorm[j].length) >= 4 && dist <= 2) {
        nearMatchCredit += 0.5;
      }
      extraWords.push(userRaw[j]);
      missedWords.push(refRaw[i].replace(/[^\p{L}\p{N}']+$/u, ''));
      analyzedTokens.push({ text: userRaw[j], status: 'extra' });
      analyzedTokens.push({ text: `(${refRaw[i].replace(/[^\p{L}\p{N}']+$/u, '')})`, status: 'missed' });
      i += 1;
      j += 1;
    } else if (j < n && (i === m || lcs[i][j + 1] >= lcs[i + 1][j])) {
      extraWords.push(userRaw[j]);
      analyzedTokens.push({ text: userRaw[j], status: 'extra' });
      j += 1;
    } else {
      const cleanMissed = refRaw[i].replace(/[^\p{L}\p{N}']+$/u, '');
      missedWords.push(cleanMissed);
      analyzedTokens.push({ text: `(${cleanMissed})`, status: 'missed' });
      i += 1;
    }
  }

  const totalWords = m || 1;
  const listeningEarned = Math.min(totalWords, matchedCount + nearMatchCredit);
  const writingEarned = Math.min(totalWords, matchedCount + nearMatchCredit);
  const scaleFive = (val) => Math.max(0, Math.min(5, Math.round(((val / totalWords) * 5) * 2) / 2));
  const listeningScore = scaleFive(listeningEarned);
  const writingScore = scaleFive(writingEarned);
  const overallScore = Math.round(10 + (listeningEarned / totalWords) * 80);

  const missingCap = Boolean(cleanUser && /^[a-z]/.test(cleanUser));
  const missingPeriod = Boolean(cleanUser && /[.!?]$/.test(cleanRef) && !/[.!?]$/.test(cleanUser));
  const suggestionLines = [];
  if (missedWords.length) suggestionLines.push(`Missing Words: ${missedWords.join(', ')}`);
  if (extraWords.length) suggestionLines.push(`Extra Words: ${extraWords.join(', ')}`);
  if (missingCap) suggestionLines.push('Capitalization: Start the sentence with a capital letter.');
  if (missingPeriod) suggestionLines.push('Punctuation: End the sentence with a full stop.');
  if (!suggestionLines.length) {
    suggestionLines.push('Excellent accuracy matching target words, capitalization, and punctuation.');
  }

  return {
    overallScore,
    matchedCount,
    totalWords: m,
    scoreCards: [
      { label: 'Listening', score: listeningScore, max: 5 },
      { label: 'Writing', score: writingScore, max: 5 },
    ],
    correctSentence: cleanRef,
    userResponseText: cleanUser || 'No typed response submitted.',
    analyzedTokens,
    suggestions: suggestionLines.join('\n'),
  };
}

export function getDictationReview(breakdown) {
  const review = breakdown?.dictationReview;
  if (
    review &&
    Array.isArray(review.scoreCards) &&
    review.scoreCards.length &&
    typeof review.correctSentence === 'string'
  ) {
    return {
      scoreCards: review.scoreCards,
      correctSentence: review.correctSentence,
      userResponseText: review.userResponseText || '',
      analyzedTokens: Array.isArray(review.analyzedTokens) ? review.analyzedTokens : [],
      suggestions: review.suggestions || '',
      audioUrl: review.audioUrl || '',
    };
  }
  return undefined;
}
