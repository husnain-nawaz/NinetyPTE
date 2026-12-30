import { getAuthToken, getStoredUser } from '../../../frontend/src/utils/auth';
import { fetchWithServiceRetry } from '../../../frontend/src/utils/fetchWithServiceRetry';
import { isMcqTask } from '../../../backend/modules/question-bank/mcqOptions.js';
import { getReorderReview, REORDER_TASK } from '../../../backend/modules/question-bank/reorderParagraphs.js';
import { DRAG_DROP_TASK, getDragDropReview } from '../../../backend/modules/question-bank/dragDropBlanks.js';
import { getTypedBlanksReview, isListeningTypedBlanks } from '../../../backend/modules/question-bank/typedBlanks.js';
import { getHiwReview, isHighlightIncorrectTask } from '../../../backend/modules/question-bank/highlightIncorrect.js';
import { getDictationReview, isWriteFromDictationTask } from '../../../backend/modules/question-bank/writeFromDictation.js';
import { formatMMSS } from '../../shared/formatMMSS';
import { notifyLearningActivity } from '../../shared/analytics/learningActivity';
import { toFriendlyUserError } from './userFacingError';

async function authFetchJson(url, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetchWithServiceRetry(url, {
      credentials: 'include',
      ...options,
      headers,
    });
  } catch (err) {
    throw new Error(
      toFriendlyUserError(err, 'Unable to connect right now. Please check your internet connection and try again.')
    );
  }

  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    const fallback =
      res.status >= 500
        ? 'Something went wrong while processing your request. Please try again in a moment.'
        : 'Unable to complete your request. Please try again.';
    throw Object.assign(new Error(toFriendlyUserError(body?.message || '', fallback)), { status: res.status, code: body?.details?.code });
  }

  return body?.data;
}

/**
 * Submits a student's Practice or Mock attempt to `POST /api/ai-eval/score`.
 */
export async function submitAttemptForScoring(payload) {
  const result = await authFetchJson('/api/ai-eval/score', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (result && payload.sourceType !== 'mock') notifyLearningActivity();
  return result;
}

export async function fetchPracticeSampleResponse({ track, skill, taskSlug, questionId, evaluationId, signal }) {
  const result = await authFetchJson('/api/ai-eval/sample-response', {
    method: 'POST',
    body: JSON.stringify({ track, skill, taskSlug, questionId, evaluationId }),
    signal,
  });
  if (typeof result?.sampleResponse !== 'string' || !result.sampleResponse.trim()) {
    throw new Error('The AI sample response is temporarily unavailable. Please try again.');
  }
  return result.sampleResponse;
}

/**
 * Requests live IPA + phoneme breakdown for a clicked word inside the AI Score modal.
 */
export function fetchWordPronunciationDetail(payload) {
  return authFetchJson('/api/ai-eval/word-detail', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Runs real-time Pitch, Speech, and Listening diagnostic checks via Gemini.
 */
export function runQuickAudioCheck(payload) {
  return authFetchJson('/api/ai-eval/quick-check', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchRecentPracticeHistory(track, signal, bounds = {}) {
  const params = new URLSearchParams({ track, sourceType: 'practice', ...bounds });
  return authFetchJson(`/api/ai-eval?${params}`, { signal, cache: 'no-store' });
}

export async function fetchTaskEvaluationsGrouped({ track, skill, taskSlug, signal, bounds = {} }) {
  const params = new URLSearchParams({ track, skill, taskSlug, ...bounds });
  const rows = await authFetchJson(`/api/ai-eval?${params}`, { signal, cache: 'no-store' });
  if (!Array.isArray(rows)) return {};
  const grouped = {};
  for (const r of rows) {
    if (r.skill !== skill || r.taskSlug !== taskSlug || (track && r.track !== track)) continue;
    const key = String(r.sourceRefId || '');
    if (!key) continue;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(r);
  }
  return grouped;
}

export async function fetchPracticeAttempts({ track, skill, taskSlug, questionId, signal }) {
  const params = new URLSearchParams({ track, skill, taskSlug, questionId });
  return mapStoredEvaluations(await authFetchJson(`/api/ai-eval?${params}`, { signal }));
}

export function mapStoredEvaluations(rawRows = []) {
  return rawRows.map((ev) => {
    const dt = ev.createdAt ? new Date(ev.createdAt) : new Date();
    const ts = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')} ${dt.toLocaleDateString('en-GB')}`;
    const overall = Math.round(Number(ev.overallScore) || 0);
    const durSec = Number(ev.breakdown?.durationSeconds) || 0;
    const breakdown = ev.breakdown;
    const reorderReview = ev.taskSlug === REORDER_TASK ? getReorderReview(breakdown) : undefined;
    const dragDropReview = ev.skill === 'reading' && ev.taskSlug === DRAG_DROP_TASK ? getDragDropReview(breakdown) : undefined;
    const typedBlanksReview = isListeningTypedBlanks(ev.skill, ev.taskSlug) ? getTypedBlanksReview(breakdown) : undefined;
    const hiwReview = isHighlightIncorrectTask(ev.skill, ev.taskSlug) ? getHiwReview(breakdown) : undefined;
    const dictationReview = isWriteFromDictationTask(ev.skill, ev.taskSlug) ? getDictationReview(breakdown) : undefined;
    const durLabel = durSec > 0 || reorderReview || dragDropReview || typedBlanksReview || hiwReview || dictationReview || breakdown?.dropdownReview || breakdown?.durationSeconds === 0
      ? formatMMSS(Math.round(durSec)) : '00:10';
    const legacyMcq = isMcqTask(ev.taskSlug) && Array.isArray(breakdown?.expected) && breakdown.expected.length
      ? { correctIds: breakdown.expected, score: Math.max(0, (breakdown.hits || 0) - (breakdown.wrong || 0)), max: breakdown.expected.length }
      : undefined;

    return {
      id: `eval-${ev.id}`,
      timestamp: ts,
      sortTime: dt.getTime(),
      author: ev.author,
      evaluationId: ev.id,
      track: ev.track,
      taskSlug: ev.taskSlug,
      communityScoreState: ev.communityScoreState,
      communityResponsePrivate: ev.communityResponsePrivate,
      communityScoreCards: ev.communityScoreCards,
      communityAnswerKey: ev.communityAnswerKey,
      score: overall,
      content: ev.contentScore != null ? Math.round(Number(ev.contentScore)) : overall,
      fluency: ev.fluencyScore != null ? Math.round(Number(ev.fluencyScore)) : overall,
      pronunciation:
        ev.pronunciationScore != null ? Math.round(Number(ev.pronunciationScore)) : overall,
      grammar: ev.grammarScore,
      spelling: ev.spellingScore,
      vocabulary: ev.vocabularyScore,
      writing: ev.breakdown?.writing,
      writtenSummary: ev.breakdown?.writtenSummary,
      spokenSummary: ev.breakdown?.spokenSummary,
      rubricTraits: ev.breakdown?.rubricTraits,
      scoredSkills: ev.breakdown?.scoredSkills,
      dropdownReview: ev.breakdown?.dropdownReview,
      reorderReview,
      dragDropReview,
      typedBlanksReview,
      hiwReview,
      dictationReview,
      mcqReview: breakdown?.mcqReview || legacyMcq,
      mcqDurationSeconds: breakdown?.durationSeconds,
      feedbackSummary: ev.feedbackSummary || '',
      modelVersion: ev.modelVersion,
      detectedTranscript: ev.breakdown?.detectedTranscript || null,
      referencePassage: ev.breakdown?.referencePassage,
      comparisonMode: ev.breakdown?.comparisonMode,
      speechTokens: Array.isArray(ev.breakdown?.speechTokens) ? ev.breakdown.speechTokens : null,
      wordStats: ev.breakdown?.wordStats || null,
      waveformBars: Array.isArray(ev.breakdown?.waveformBars) ? ev.breakdown.waveformBars : null,
      audioUrl: ev.recordingUrl || '',
      durationSeconds: durSec,
      isSilent: overall <= 0 && !ev.breakdown?.detectedTranscript,
      durationLabel: durLabel,
      shareToken: `eval-${ev.id}`,
      likes: 0,
      liked: false,
    };
  });
}

export function scoreTier(score) {
  return score >= 79 ? 'Superior' : score >= 65 ? 'Proficient' : score >= 50 ? 'Competent' : 'Vocational';
}

export async function fetchCommunityScores({ track, skill, taskSlug, questionId, sort, tier }, { signal, offset = 0, evaluationId }) {
  const params = new URLSearchParams({ track, ...(skill && { skill }), taskSlug, questionId, sort, tier, offset });
  if (evaluationId) params.set('evaluationId', evaluationId);
  const page = await authFetchJson(`/api/ai-eval/community?${params}`, { signal, cache: 'no-store' });
  const feed = mapStoredEvaluations(page.items);
  return { ...page, items: feed.map((row, index) => ({
    ...row, pageOffset: offset, tier: scoreTier(row.score), ...mapReplyPreview(page.items[index]),
  })) };
}

function mapReply(row) {
  return { id: `reply-${row.id}`, replyId: row.id, author: row.userName,
    isOwn: Number(row.userId) === Number(getStoredUser()?.id), text: row.answerText,
    replyToName: row.replyToName, createdAt: new Date(row.createdAt).toLocaleString() };
}

function mapReplyPreview(row) {
  return { replies: (row.replies ?? []).map(mapReply), hasMoreReplies: Boolean(row.hasMoreReplies) };
}

export async function fetchQuestionForum(questionCode, { signal, offset }) {
  const params = new URLSearchParams({ offset });
  const page = await authFetchJson(`/api/practice/community/${encodeURIComponent(questionCode)}?${params}`, { signal, cache: 'no-store' });
  return { ...page, items: page.items.map(row => ({
    id: `forum-${row.id}`, postId: row.id, author: row.userName,
    isOwn: Number(row.userId) === Number(getStoredUser()?.id), text: row.answerText, likes: row.likesCount, badge: row.category,
    createdAt: new Date(row.createdAt).toLocaleString(), dateOnly: new Date(row.createdAt).toLocaleDateString(), ...mapReplyPreview(row),
  })) };
}

export function saveQuestionForumPost(questionCode, { answerText, category }) {
  return authFetchJson(`/api/practice/community/${encodeURIComponent(questionCode)}`, { method: 'POST', body: JSON.stringify({ answerText, category }) });
}

export function deleteQuestionForumPost(questionCode, id) {
  return authFetchJson(`/api/practice/community/${encodeURIComponent(questionCode)}/${id}`, { method: 'DELETE' });
}

function repliesPath({ type, questionCode, topicId }) {
  return type === 'forum' ? `/api/practice/community/${encodeURIComponent(questionCode)}/${topicId}/replies`
    : `/api/ai-eval/community/${topicId}/replies`;
}

export async function fetchDiscussionReplies(topic, { signal, offset = 0 } = {}) {
  const params = new URLSearchParams({ offset });
  const page = await authFetchJson(`${repliesPath(topic)}?${params}`, { signal, cache: 'no-store' });
  return { ...page, items: page.items.map(mapReply) };
}

export function saveDiscussionReply(topic, { answerText, replyToId }) {
  return authFetchJson(repliesPath(topic), { method: 'POST', body: JSON.stringify({ answerText, replyToId }) });
}

export function deleteDiscussionReply(topic, id) {
  return authFetchJson(`${repliesPath(topic)}/${id}`, { method: 'DELETE' });
}

export function setCommunityScoreShared(evaluationId, shared) {
  return authFetchJson(`/api/ai-eval/${evaluationId}/community`, {
    method: 'PUT',
    body: JSON.stringify({ shared }),
  });
}
