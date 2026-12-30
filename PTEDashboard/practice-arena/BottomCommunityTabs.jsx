import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Info,
  MessageCircle,
  Headphones,
  Share2,
  Sparkles,
  ThumbsUp,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useStoredAuthUser } from '../../frontend/src/hooks/useStoredAuthUser';
import { scoringSkillNames } from '../../backend/shared/scoring/index.js';
import { isMcqTask } from '../../backend/modules/question-bank/mcqOptions.js';
import { REORDER_TASK } from '../../backend/modules/question-bank/reorderParagraphs.js';
import { isListeningTypedBlanks } from '../../backend/modules/question-bank/typedBlanks.js';
import { isHighlightIncorrectTask } from '../../backend/modules/question-bank/highlightIncorrect.js';
import { isWriteFromDictationTask } from '../../backend/modules/question-bank/writeFromDictation.js';
import { formatQuestionReference, getQuestionReference } from '../../backend/shared/questionReference.js';
import CyanBarsLoader from '../shared/CyanBarsLoader';
import useStudentLiveData from '../shared/analytics/useStudentLiveData';
import AudioWaveformPlayer from '../shared/history/AudioWaveformPlayer';
import { resolveQuestionScript } from '../shared/QuestionScriptPanel';
import { deleteDiscussionReply, deleteQuestionForumPost, fetchCommunityScores, fetchDiscussionReplies, fetchQuestionForum,
  saveDiscussionReply, saveQuestionForumPost, scoreTier, setCommunityScoreShared } from './services/aiScoringApi';
import usePagedQuestionFeed from './usePagedQuestionFeed';
import { toFriendlyUserError } from './services/userFacingError';
import ScoreAnalysisModal from '../shared/history/ScoreAnalysisModal';
import ConfirmDeleteModal from '../../frontend/src/components/common/ConfirmDeleteModal';
import { notify } from '../../frontend/src/notifications';
import { resolveQuestionPromptAudioUrl } from './services/pronunciation';
import { emitPortalNotification } from '../shared/notificationsData';

const TABS = [
  { id: 'forum', label: 'Forum' },
  { id: 'my-score', label: 'My Score' },
  { id: 'community-score', label: 'Community Score' },
];

const SCORE_TIER_FILTERS = ['All Scores', 'Superior', 'Proficient', 'Competent', 'Vocational'];

const COMMUNITY_SORT_OPTIONS = [
  { id: 'highest', label: 'Highest first', pillLabel: 'Sort: Highest' },
  { id: 'latest', label: 'Latest first', pillLabel: 'Sort: Latest' },
];

function ScoreFilters({ tierFilter, sort, onTier, onSort, showTiers = true }) {
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {showTiers && <div className="flex flex-wrap items-center gap-2">
        {SCORE_TIER_FILTERS.map((tier) => {
          const active = tierFilter === tier;
          return (
            <button
              key={tier}
              type="button"
              aria-pressed={active}
              onClick={() => onTier(tier)}
              className={`rounded-full px-3 sm:px-5 py-1.5 text-sm sm:text-base font-semibold transition cursor-pointer ${
                active
                  ? 'border border-theme-primary bg-theme-primary text-theme-on-primary'
                  : 'border border-slate-200 bg-transparent text-slate-600 hover:border-theme-primary'
              }`}
            >
              {tier}
            </button>
          );
        })}
      </div>}

      <div className="relative">
        <button
          type="button"
          aria-expanded={sortMenuOpen}
          onClick={() => setSortMenuOpen((p) => !p)}
          className="inline-flex items-center gap-2 rounded-full border border-theme-primary/45 bg-white px-5 py-1.5 text-sm sm:text-base font-semibold text-slate-700 hover:border-theme-primary cursor-pointer dark:border-theme-dark-accent/45 dark:hover:border-theme-dark-accent"
        >
          <ArrowUpDown className="w-3.5 h-3.5 text-theme-primary dark:text-theme-dark-accent" />
          <span>{COMMUNITY_SORT_OPTIONS.find(option => option.id === sort)?.pillLabel}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
        </button>

        {sortMenuOpen && (
          <div className="absolute right-0 top-10 z-30 w-40 rounded-xl border border-slate-100 bg-white py-1 shadow-xl text-xs">
            {COMMUNITY_SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onSort(opt.id);
                  setSortMenuOpen(false);
                }}
                className={`block w-full px-4 py-2.5 text-left border-b last:border-b-0 border-slate-100 cursor-pointer ${
                  sort === opt.id
                    ? 'bg-theme-accent-soft font-bold text-theme-secondary dark:bg-theme-primary/15 dark:text-theme-dark-accent'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const rowLayout = 'flex flex-wrap items-center gap-x-3 gap-y-2 md:grid md:grid-cols-[32%_auto_1fr]';
const scoreCard = 'rounded-[10px] border border-theme-primary/40 bg-white px-3 py-2.5 dark:border-theme-dark-accent/35';
const panel = 'min-h-[max(24rem,var(--feed-room,0px))] lg:min-h-[max(20rem,var(--feed-room,0px))] rounded-xl bg-theme-accent-soft px-3 py-5 sm:px-5 sm:py-6 space-y-5 dark:bg-theme-primary/10';
const moreButton = 'block mx-auto rounded-full bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover px-9 py-2 text-base font-semibold cursor-pointer';
const scorePillClass = 'flex items-center gap-2 rounded-full border border-theme-primary/45 py-0.5 pl-1 pr-3 font-semibold tabular-nums text-theme-secondary dark:border-theme-dark-accent/45 dark:text-theme-dark-accent';
const scoreBadgeClass = 'grid size-8 place-items-center rounded-full bg-theme-primary text-theme-on-primary';

// Near the footer the browser would clamp scrollTop when a long feed is replaced
// by a shorter one. Reserve only the part needed to keep the controls in place.
function reserveVisibleFeed(event) {
  if (!event.target.closest('button') || event.target.closest('[data-page-scroll-lock]')) return;
  const section = event.currentTarget;
  const feed = section.querySelector('[data-practice-feed]');
  const page = document.scrollingElement;
  if (!feed || !page) return;
  const belowViewport = Math.max(0, page.scrollHeight - page.clientHeight - page.scrollTop);
  const room = Math.ceil(feed.getBoundingClientRect().height - belowViewport);
  section.style.setProperty('--feed-room', `min(100svh, ${Math.max(0, room)}px)`);
}

function FeedPlaceholders({ label, forum = false }) {
  return (
    <div role="status" aria-label={label} className={forum ? 'space-y-2.5' : 'space-y-5'}>
      {[0, 1].map(index => (
        <div key={index} aria-hidden="true" className={`${scoreCard} ${index && !forum ? 'hidden md:block' : ''}`}>
          <div className={forum ? 'flex min-h-16 items-start gap-3 pt-1' : rowLayout}>
            <div className="flex min-w-0 items-center gap-3 max-md:w-full">
              <span className={`loading-shimmer shrink-0 rounded-full ${forum ? 'size-8' : 'size-11'}`} />
              <div className="min-w-0 space-y-2">
                <span className="loading-shimmer h-3 w-32 max-w-full" />
                <span className="loading-shimmer h-2.5 w-24 max-w-full" />
              </div>
            </div>
            {!forum && <span className="loading-shimmer h-9 w-44 rounded-full" />}
            <span className="loading-shimmer ml-auto h-4 w-12 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ScoreIdentity({ name, timestamp, avatar }) {
  return (
    <div className="flex min-w-0 items-center gap-3 max-md:w-full">
      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-theme-primary text-theme-on-primary">
        {avatar ? <img src={avatar} alt="" className="size-full object-cover" /> : <User className="size-7" />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-slate-900">{name}</p>
        <p className="text-xs font-medium tabular-nums text-slate-500">{timestamp}</p>
      </div>
    </div>
  );
}

function formatPracticeScore(item, taskMeta) {
  const summary = item.communityScoreCards?.[0];
  if (summary) return `${summary.score}/${summary.max}`;
  const marks = item.reorderReview || item.mcqReview || item.dragDropReview || item.typedBlanksReview;
  if (marks) return `${marks.score}/${marks.max}`;
  const blanks = item.dropdownReview?.responses;
  if (Array.isArray(blanks)) return `${blanks.filter(({ selected, answer }) => selected === answer).length}/${blanks.length}`;
  return taskMeta.slug === REORDER_TASK || taskMeta.hasDragDropBlanks || isListeningTypedBlanks(taskMeta.skill, taskMeta.slug)
    ? 'Unavailable'
    : `${item.score}/90`;
}

function ScoreButtons({ item, taskMeta, onOpen }) {
  const { skill, slug, hasDropdownBlanks, hasDragDropBlanks } = taskMeta;
  const multiCards = item.hiwReview?.scoreCards || item.dictationReview?.scoreCards ||
    (item.communityScoreCards?.length > 1 && (isHighlightIncorrectTask(skill, slug) || isWriteFromDictationTask(skill, slug))
      ? item.communityScoreCards : null);
  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      {Array.isArray(multiCards) && multiCards.length ? (
        multiCards.map((sc) => (
          <span key={sc.label} className={`${scorePillClass} min-w-24`}>
            <span className={scoreBadgeClass}>{sc.label[0]}</span>
            <span className="flex-1 text-center">{`${sc.score}/${sc.max}`}</span>
          </span>
        ))
      ) : (
        <span className={`${scorePillClass} min-w-28`}>
          <span className={scoreBadgeClass}>{skill[0].toUpperCase()}</span>
          <span className="flex-1 text-center">{formatPracticeScore(item, taskMeta)}</span>
        </span>
      )}
      <button type="button" onClick={onOpen}
        className="flex items-center gap-2 rounded-full bg-[#ed945d] py-1 pl-1 pr-3 text-sm font-semibold text-white hover:bg-[#d88149]">
        <span className="grid size-7 place-items-center rounded-full bg-white text-[#ed945d]"><Sparkles className="size-4" /></span>
        {isMcqTask(slug) || hasDropdownBlanks || hasDragDropBlanks || isListeningTypedBlanks(skill, slug) || isHighlightIncorrectTask(skill, slug) || slug === REORDER_TASK || item.dropdownReview ? 'Score' : 'AI Score'}
      </button>
    </div>
  );
}

export function buildModalPayload(taskMeta, activeQuestion, scoreItem) {
  const isSpeaking = taskMeta.skill === 'speaking';
  const isWriting = taskMeta.skill === 'writing';
  const isSpokenSummary = taskMeta.hasSpokenSummaryEditor;
  const hasWrittenResponse = isWriting || isSpokenSummary;
  const isWrittenSummary = isWriting && taskMeta.slug === 'summarize-written-text';
  const isMcq = isMcqTask(taskMeta.slug);
  const blankReview = scoreItem.dragDropReview || scoreItem.dropdownReview || scoreItem.typedBlanksReview;
  const blankResponses = blankReview?.responses || [];
  const hiwReview = scoreItem.hiwReview;
  const dictationReview = scoreItem.dictationReview;
  const reorderReview = scoreItem.reorderReview;
  const isDictation = isWriteFromDictationTask(taskMeta.skill, taskMeta.slug);
  const answerKey = scoreItem.communityAnswerKey;
  const seconds = scoreItem.durationSeconds || 0;
  const timeTaken = {
    min: String(Math.floor(seconds / 60)).padStart(2, '0'),
    sec: String(seconds % 60).padStart(2, '0'),
  };
  const scoreLabel = isSpeaking ? 'Speaking' : isWriting ? 'Writing' : isSpokenSummary ? 'Listening' : 'Score';
  const scoreLabels = scoreItem.scoredSkills?.map((key) => scoringSkillNames[key]) ??
    (isWrittenSummary ? ['Writing', 'Reading'] : [scoreLabel]);
  const isGroupDiscussion = taskMeta.slug === 'summarize-group-discussion';
  const showQuestionMedia = taskMeta.hasOptionalQuestionVisuals;
  const writingQuestion = hasWrittenResponse ? scoreItem.writing?.questionText ||
    (isSpokenSummary && activeQuestion.transcriptText?.trim()) || activeQuestion.contentSnippet || null : null;
  const questionText = writingQuestion ?? scoreItem.referencePassage ??
    (activeQuestion.transcriptText || activeQuestion.contentSnippet || (showQuestionMedia ? '' : taskMeta.promptText) || '');
  const tokens = scoreItem.speechTokens || [];
  const wordStats = scoreItem.wordStats || (tokens.length ? {
    good: tokens.filter((t) => t.status === 'good').length,
    avg: tokens.filter((t) => t.status === 'avg').length,
    bad: tokens.filter((t) => t.status === 'bad').length,
  } : null);

  return {
    meta: {
      code: taskMeta.code,
      title: taskMeta.title,
      skill: taskMeta.skill,
      buttonLabel: taskMeta.hasDropdownBlanks || taskMeta.hasDragDropBlanks || isMcq || taskMeta.slug === REORDER_TASK ? 'Score' : 'AI Score',
      modalType: isSpeaking ? 'speaking' : hasWrittenResponse ? 'writing' : isMcq ? 'choice' : isDictation ? 'dictation' : 'objective',
      scoreLabels,
    },
    row: {
      id: scoreItem.id,
      questionId: activeQuestion.id,
      qid: formatQuestionReference(activeQuestion),
      title: activeQuestion.title,
      duration: scoreItem.durationLabel || '00:00',
      durationSeconds: scoreItem.durationSeconds || 0,
      questionText,
      communityResponsePrivate: scoreItem.communityResponsePrivate,
      ...(scoreItem.communityScoreCards && {
        scoreCards: scoreItem.communityScoreCards,
        timeTaken: scoreItem.mcqDurationSeconds == null ? null : timeTaken,
      }),
      ...(isMcq && {
        choiceReview: {
          ...scoreItem.mcqReview,
          questionText: scoreItem.mcqReview?.questionText ?? questionText,
          stem: scoreItem.mcqReview ? scoreItem.mcqReview.stem : activeQuestion.modelAnswer?.stem,
          options: scoreItem.mcqReview?.options ?? activeQuestion.modelAnswer?.mcqOptions ?? [],
          correctIds: scoreItem.mcqReview?.correctIds ?? answerKey?.correctIds ??
            activeQuestion.modelAnswer?.mcqOptions?.filter(option => option.correct).map(option => option.id),
          durationSeconds: scoreItem.mcqDurationSeconds,
        },
        scoreCards: [{
          label: taskMeta.skill === 'reading' ? 'Reading' : 'Listening',
          score: scoreItem.mcqReview?.score ?? scoreItem.communityScoreCards?.[0]?.score ?? scoreItem.score,
          max: scoreItem.mcqReview?.max ?? scoreItem.communityScoreCards?.[0]?.max ?? 90,
        }],
      }),
      ...(blankReview && {
        questionPassage: blankReview.passage,
        ...(blankReview.audioUrl && { questionAudioUrl: blankReview.audioUrl }),
        scoreCards: (scoreItem.scoredSkills?.length ? scoreLabels : [taskMeta.skill === 'listening' ? 'Listening' : 'Reading']).map((label) => ({
          label,
          score: blankReview.score ?? blankResponses.filter(r => r.correct ?? (r.selected === r.answer)).length,
          max: blankReview.max ?? blankResponses.length,
        })),
        correctList: blankResponses.map(r => r.answer),
        userList: blankReview.responses?.map(r => ({
          word: r.selected || 'Unanswered',
          correct: r.correct ?? (r.selected === r.answer),
        })),
        timeTaken,
      }),
      ...(hiwReview && {
        questionSegments: hiwReview.questionSegments,
        ...(hiwReview.audioUrl && { questionAudioUrl: hiwReview.audioUrl }),
        scoreCards: hiwReview.scoreCards,
        correctList: hiwReview.correctList,
        userList: hiwReview.userList,
        timeTaken,
      }),
      ...(isDictation && { correctSentence: dictationReview?.correctSentence ?? answerKey?.correctSentence ?? questionText }),
      ...(dictationReview && {
        scoreCards: dictationReview.scoreCards,
        ...(dictationReview.audioUrl && { questionAudioUrl: dictationReview.audioUrl }),
        userResponseText: dictationReview.userResponseText,
        analyzedTokens: dictationReview.analyzedTokens,
        suggestions: dictationReview.suggestions,
        timeTaken,
      }),
      ...(reorderReview && {
        promptItems: reorderReview.promptItems,
        scoreCards: [{ label: 'Reading', score: reorderReview.score, max: reorderReview.max }],
        correctOrder: reorderReview.correctOrder,
        userOrder: reorderReview.userOrder,
        pairStatuses: reorderReview.pairStatuses,
        timeTaken,
      }),
      ...(hasWrittenResponse && {
        writing: scoreItem.writing,
        ...(!isSpokenSummary && {
          writingPassage: resolveQuestionScript(activeQuestion, questionText, questionText),
        }),
      }),
      ...(taskMeta.hasAudioPrompt && !showQuestionMedia && {
        questionAudioUrl: resolveQuestionPromptAudioUrl(activeQuestion, taskMeta),
      }),
      ...(showQuestionMedia && {
        questionMedia: {
          audioUrl: activeQuestion.audioUrl || '',
          imageUrl: activeQuestion.imageUrl || '',
          videoUrl: activeQuestion.videoUrl || '',
          script: resolveQuestionScript(
            activeQuestion,
            isGroupDiscussion && activeQuestion.transcriptText?.trim() ? activeQuestion.transcriptText : questionText,
            scoreItem.referencePassage
          ),
        },
      }),
      detectedTranscript: scoreItem.detectedTranscript,
      comparisonMode: scoreItem.comparisonMode,
      aiFeedbackComment: scoreItem.feedbackSummary || '',
      audioUrl: scoreItem.audioUrl || '',
      audioBase64: scoreItem.audioBase64 || '',
      audioMimeType: scoreItem.audioMimeType || 'audio/webm',
      waveformBars: scoreItem.waveformBars || null,
      isSilent: Boolean(scoreItem.isSilent || (scoreItem.score <= 0 && !scoreItem.detectedTranscript)),
      scores: Object.fromEntries(scoreLabels.map((label) => [label,
        isWrittenSummary && label === 'Reading' ? scoreItem.writtenSummary?.readingScore ?? null : scoreItem.score,
      ])),
      enablingSkills:
        scoreItem.rubricTraits ?? (isSpeaking
          ? [
              { label: 'Content', score: scoreItem.content },
              { label: 'Fluency', score: scoreItem.fluency },
              { label: 'Pronunciation', score: scoreItem.pronunciation },
            ]
          : (isSpokenSummary ? scoreItem.spokenSummary?.traits : scoreItem.writtenSummary?.traits) ?? [
              { label: 'Content', score: scoreItem.content ?? scoreItem.score },
              ...(scoreItem.grammar != null ? [{ label: 'Grammar', score: scoreItem.grammar }] : []),
              ...(scoreItem.vocabulary != null ? [{ label: 'Vocabulary', score: scoreItem.vocabulary }] : []),
              ...(hasWrittenResponse && !isWrittenSummary && scoreItem.spelling != null ? [{ label: 'Spelling', score: scoreItem.spelling }] : []),
            ]),
      speechTokens: tokens,
      wordStats,
      ...answerKey,
    },
  };
}

function CommunityScoreDetails({ loadScores, item, setCommunityRows, taskMeta, activeQuestion, onClose, inlineAudio = false }) {
  const { evaluationId, pageOffset } = item;
  // The list already contains the server-filtered report. Recheck the same page in the background.
  const loadAttempt = useCallback(async signal => {
    const page = await loadScores({ signal, offset: pageOffset });
    const match = page.items.find(row => row.evaluationId === evaluationId);
    if (match) return match;
    // Another submission may have pushed this attempt onto a different page.
    const result = await loadScores({ signal, evaluationId });
    return result.items.find(row => row.evaluationId === evaluationId) ?? null;
  }, [loadScores, evaluationId, pageOffset]);
  const { data: latest, error } = useStudentLiveData(loadAttempt);
  const unavailable = latest === null || [401, 403, 404].includes(error?.status);
  useEffect(() => {
    if (unavailable) {
      setCommunityRows(rows => rows.filter(row => row.evaluationId !== evaluationId));
    } else if (latest) {
      setCommunityRows(rows => rows.map(row => row.evaluationId === evaluationId
        ? { ...latest, pageOffset, replies: row.replies, hasMoreReplies: row.hasMoreReplies }
        : row));
    }
  }, [latest, unavailable, evaluationId, pageOffset, setCommunityRows]);
  if (unavailable) return null;
  const attempt = latest ?? item;
  if (inlineAudio) {
    if (attempt.communityResponsePrivate) return <p className="text-sm text-slate-500">Response is private.</p>;
    if (!attempt.audioUrl) return <p className="text-sm text-slate-500">Recording unavailable.</p>;
    return (
      <AudioWaveformPlayer
        bufferRecording
        taskCode={taskMeta.code}
        audioUrl={attempt.audioUrl}
        waveformBars={attempt.waveformBars}
        durationSeconds={attempt.durationSeconds}
        durationLabel={attempt.durationLabel}
        isSilent={Boolean(attempt.isSilent)}
        speechText={attempt.detectedTranscript || activeQuestion.contentSnippet || taskMeta.promptText || ''}
        seedKey={attempt.id}
      />
    );
  }
  const { meta, row } = buildModalPayload(taskMeta, activeQuestion, attempt);
  return <ScoreAnalysisModal key={String(attempt.communityResponsePrivate)} taskMeta={meta} row={row} onClose={onClose} />;
}

function NestedReplyList({ replies, likedIds, onToggleLike, onReply, onDeleteOwn }) {
  if (!replies?.length) return null;
  return (
    <div className="mt-2.5 ml-8 sm:ml-10 divide-y divide-slate-200/80 border-t border-slate-200/80">
      {replies.map((reply) => {
        const liked = likedIds.includes(reply.id);
        const totalLikes = (reply.likes || 0) + (liked ? 1 : 0);
        return (
          <div key={reply.id} className="pt-2.5 pb-1.5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-[#4bd5cc] text-white flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 text-xs">
                <p>
                  <span className="font-bold text-slate-800 mr-2">{reply.author}</span>
                  <span className="text-[11px] text-slate-400">{reply.createdAt}</span>
                </p>
                <p className="text-slate-700 mt-0.5 wrap-anywhere">{reply.replyToName && <span className="font-semibold">@{reply.replyToName} </span>}{reply.text}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-slate-400 shrink-0 text-xs">
              {reply.isOwn && onDeleteOwn && (
                <button
                  type="button"
                  onClick={() => onDeleteOwn(reply.replyId)}
                  aria-label="Delete reply"
                  className="p-1 hover:text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onReply(reply)}
                aria-label="Reply to comment"
                className="p-1 hover:text-[#1db3a8] cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onToggleLike(reply.id)}
                aria-label="Like reply"
                className={`inline-flex items-center gap-1 p-1 cursor-pointer ${
                  liked ? 'text-[#28b5ac] font-bold' : 'hover:text-[#28b5ac]'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                {totalLikes > 0 && <span>{totalLikes}</span>}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Shared Forum, My Score, and Community Score panel beneath every practice question,
 * supporting nested replies, View All threads, tier/sort filtering, Share Link,
 * Delete Confirm, Score Comment, and detailed AI Score modal preview.
 */
export default function BottomCommunityTabs({
  sectionRef,
  activeTab,
  track,
  onSharingChange,
  onChangeTab,
  isSubmitting,
  taskMeta,
  activeQuestion,
  myScores,
  myScoresLoading,
  myScoresFailed,
  onRetryMyScores,
  onDeleteMyScore,
  onToggleLikeScore,
}) {
  const isSpeaking = taskMeta.skill === 'speaking';
  const student = useStoredAuthUser();
  const sharesAnswerScores = taskMeta.slug === REORDER_TASK || taskMeta.hasDragDropBlanks || isListeningTypedBlanks(taskMeta.skill, taskMeta.slug) || isHighlightIncorrectTask(taskMeta.skill, taskMeta.slug) || isWriteFromDictationTask(taskMeta.skill, taskMeta.slug);
  const [savingShare, setSavingShare] = useState(false);
  const [likedIds, setLikedIds] = useState([]);

  const [communityTier, setCommunityTier] = useState('All Scores');
  const [communitySort, setCommunitySort] = useState('latest');
  const [myTier, setMyTier] = useState('All Scores');
  const [mySort, setMySort] = useState('latest');
  const [showAllMine, setShowAllMine] = useState(false);
  const [openRecording, setOpenRecording] = useState(null);
  const [savingComment, setSavingComment] = useState(false);
  const [deletingComment, setDeletingComment] = useState(false);

  const [shareModalRow, setShareModalRow] = useState(null);
  const canManageCommunityScore = shareModalRow?.evaluationId && shareModalRow.communityScoreState !== 'private';
  const showAnswerLink = !isSpeaking && !sharesAnswerScores;
  const [linkCopied, setLinkCopied] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [pendingCommunityDelete, setPendingCommunityDelete] = useState(null);
  const [scoreCommentTarget, setScoreCommentTarget] = useState(null);
  const [scoreCommentText, setScoreCommentText] = useState('');

  // Forum posts and discussion replies use the same composer.
  const [commentDialog, setCommentDialog] = useState(null);
  const [commentCategory, setCommentCategory] = useState('Forum');
  const [commentDraft, setCommentDraft] = useState('');
  const [viewAllTopic, setViewAllTopic] = useState(null);
  const [aiScorePreview, setAiScorePreview] = useState(null);
  const [communityPreviewId, setCommunityPreviewId] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  const toastTimerRef = useRef(null);
  const questionCode = activeQuestion.id;
  const loadForum = useCallback(page => fetchQuestionForum(questionCode, page), [questionCode]);
  const loadScores = useCallback(page => fetchCommunityScores({
    track, skill: taskMeta.skill, taskSlug: taskMeta.slug, questionId: questionCode, sort: communitySort, tier: communityTier,
  }, page), [track, taskMeta.skill, taskMeta.slug, questionCode, communitySort, communityTier]);
  const forumFeed = usePagedQuestionFeed(activeTab === 'forum' && Boolean(questionCode), loadForum, { reuseMs: 10_000 });
  const scoreFeed = usePagedQuestionFeed(activeTab === 'community-score' && Boolean(questionCode), loadScores);
  const { rows: forumPosts, setRows: setForumPosts } = forumFeed;
  const { rows: communityRows, setRows: setCommunityRows } = scoreFeed;
  const communityPreview = communityRows.find(row => row.evaluationId === communityPreviewId);
  const viewAllThread = viewAllTopic && (viewAllTopic.type === 'forum' ? forumPosts : communityRows).find(row => row.id === viewAllTopic.id);
  const loadThread = useCallback(page => fetchDiscussionReplies(viewAllTopic, page), [viewAllTopic]);
  const threadFeed = usePagedQuestionFeed(Boolean(viewAllThread), loadThread);

  async function changeSharing(item, shared) {
    setSavingShare(true);
    try {
      const visibility = await setCommunityScoreShared(item.evaluationId, shared);
      onSharingChange(item.id, visibility);
      if (!shared) setCommunityRows((prev) => prev.filter((row) => row.id !== item.id));
      if (activeTab === 'community-score') scoreFeed.refresh();
      setShareModalRow(null);
      triggerToast(shared ? 'Score listed in Community Score.' : 'Score removed from Community Score.');
      return true;
    } catch (error) {
      triggerToast(toFriendlyUserError(error, 'Unable to update sharing settings right now.'));
      return false;
    } finally {
      setSavingShare(false);
    }
  }

  const triggerToast = (msg = 'Posted successfully!') => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(''), 2600);
  };

  const toggleLikedId = (id) => {
    setLikedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const filteredMine = myScores.filter(item => myTier === 'All Scores' || scoreTier(item.score) === myTier);
  if (mySort === 'highest') filteredMine.sort((a, b) => b.score - a.score);
  const visibleMine = showAllMine ? filteredMine : filteredMine.slice(0, 5);

  function discussion(type, row) {
    return { type, id: row.id, topicId: type === 'forum' ? row.postId : row.evaluationId, questionCode };
  }

  function openReply(type, row, reply) {
    setCommentDraft('');
    setCommentDialog({ mode: 'reply', topic: discussion(type, row), replyToId: reply?.replyId, author: reply?.author ?? row.author });
  }

  async function refreshReplies(topic) {
    if (viewAllTopic?.type === topic.type && viewAllTopic.id === topic.id) threadFeed.refresh();
    try {
      const page = await fetchDiscussionReplies(topic);
      const setRows = topic.type === 'forum' ? setForumPosts : setCommunityRows;
      setRows(rows => rows.map(row => row.id === topic.id
        ? { ...row, replies: page.items.slice(0, 2), hasMoreReplies: page.items.length > 2 || page.nextOffset != null }
        : row));
    } catch {
      (topic.type === 'forum' ? forumFeed : scoreFeed).refresh();
    }
  }

  function confirmDeleteReply(topic, replyId) {
    setPendingCommunityDelete({
      title: 'Delete Reply?', message: 'Are you sure you want to delete your reply?',
      onConfirm: async () => {
        await deleteDiscussionReply(topic, replyId);
        await refreshReplies(topic);
      },
    });
  }

  const handleCopyShareLink = (url) => {
    try {
      navigator.clipboard?.writeText(url);
    } catch {
      // Ignore clipboard failures
    }
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1800);
  };

  const handleDownloadScore = (entry) => {
    const summary = [
      `NinetyPTE Score Report`,
      `Question: ${[formatQuestionReference(activeQuestion), activeQuestion.title].filter(Boolean).join(' — ')}`,
      `Score: ${formatPracticeScore(entry, taskMeta)}`,
      `Recorded: ${entry.timestamp}`,
    ].join('\n');
    const blob = new Blob([summary], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${getQuestionReference(activeQuestion) || taskMeta.code}-score.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubmitCommentModal = async (e) => {
    e.preventDefault();
    const text = commentDraft.trim();
    if (!text || !commentDialog || savingComment) return;

    setSavingComment(true);
    try {
      if (commentDialog.mode === 'new-post') {
        await saveQuestionForumPost(questionCode, { answerText: text, category: commentCategory });
        forumFeed.refresh();
        if (commentCategory === 'Error') emitPortalNotification({
          title: 'You: reported an ERROR', refTag: formatQuestionReference(activeQuestion), kind: 'alert-chat',
        });
      } else {
        const { topic, replyToId, author } = commentDialog;
        await saveDiscussionReply(topic, { answerText: text, replyToId });
        await refreshReplies(topic);
        emitPortalNotification({
          title: `You: replied to ${author || 'a student'}`,
          refTag: formatQuestionReference(activeQuestion),
          kind: topic.type === 'forum' ? 'alert-chat' : 'reply',
        });
      }
      setCommentDraft('');
      setCommentDialog(null);
      triggerToast('Posted successfully!');
    } catch (error) {
      notify.error(toFriendlyUserError(error, 'Could not post this comment.'));
    } finally {
      setSavingComment(false);
    }
  };

  return (
    <section ref={sectionRef} onClickCapture={reserveVisibleFeed} className="pt-2 space-y-4 relative">
      {/* Posted Successfully Toast */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 w-64 rounded-lg bg-white shadow-xl border border-slate-100 overflow-hidden">
          <div className="px-4 py-3 flex items-center gap-3">
            <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </span>
            <span className="text-xs font-semibold text-slate-600">{toastMessage}</span>
          </div>
          <div className="h-1 bg-emerald-500 w-2/3" />
        </div>
      )}

      {/* Tab Headers */}
      <div className="flex items-center max-sm:justify-between sm:gap-16 px-1 sm:px-5 pb-4 text-sm min-[400px]:text-base sm:text-xl font-semibold">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              data-label={tab.label}
              onClick={() => {
                if (!active) {
                  setOpenRecording(null);
                  onChangeTab(tab.id);
                }
              }}
              className={`relative pb-2 transition-colors cursor-pointer before:block before:h-0 before:invisible before:font-bold before:content-[attr(data-label)] ${
                active
                  ? 'font-bold text-theme-secondary dark:text-theme-dark-accent after:absolute after:bottom-0 after:left-1/2 after:h-0.5 after:w-9 after:-translate-x-1/2 after:bg-theme-primary after:block'
                  : 'text-slate-800 hover:text-theme-secondary dark:hover:text-theme-dark-accent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* MY SCORE TAB */}
      {activeTab === 'my-score' && (
        <div data-practice-feed className={panel} aria-busy={myScoresLoading || isSubmitting}>
          <ScoreFilters tierFilter={myTier} sort={mySort} onSort={setMySort} showTiers={!sharesAnswerScores}
            onTier={tier => { setMyTier(tier); setShowAllMine(false); }} />
          {isSubmitting && (
            <div role="status" className="flex items-center justify-center gap-2 text-xs text-slate-500">
              <span className="loading-shimmer h-2 w-10" />
              {sharesAnswerScores ? 'Checking your answers…' : 'Generating AI Score breakdown...'}
            </div>
          )}
          {myScoresFailed && <button type="button" onClick={onRetryMyScores} className="mx-auto block py-2 text-xs font-semibold text-cyan-700 underline dark:text-cyan-300">Retry loading your attempts</button>}
          {!myScores.length && (myScoresLoading || isSubmitting) && <FeedPlaceholders label="Loading your attempts" />}
          {!myScores.length && !myScoresLoading && !isSubmitting && !myScoresFailed && (
            <p className="py-8 text-center text-xs text-slate-600">No Record Available</p>
          )}
          {myScores.length > 0 && (
            <div className="space-y-5">
              {!visibleMine.length && <p className="text-center text-sm text-slate-500">No attempts in this score range.</p>}
              {visibleMine.map(item => (
                <div key={item.id} className={scoreCard}>
                  <div className={rowLayout}>
                    <ScoreIdentity name={student?.name || 'You'} timestamp={item.timestamp} avatar={student?.avatarUrl} />
                    <ScoreButtons item={item} taskMeta={taskMeta}
                      onOpen={() => setAiScorePreview(buildModalPayload(taskMeta, activeQuestion, item))} />
                    <div className="flex items-center gap-2 text-slate-400 ml-auto">
                      <button
                        type="button"
                        onClick={() => handleDownloadScore(item)}
                        aria-label="Download report"
                        className="p-1 hover:text-[#1db3a8] cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {isSpeaking && (item.audioUrl || !item.isSilent) && (
                        <button
                          type="button"
                          aria-label="Listen to recording"
                          aria-expanded={openRecording === item.id}
                          className="p-1 hover:text-[#1db3a8] cursor-pointer"
                          onClick={() => setOpenRecording(openRecording === item.id ? null : item.id)}
                        >
                          <Headphones className="size-4" />
                        </button>
                      )}
                      {(!sharesAnswerScores || (item.evaluationId && item.communityScoreState !== 'private')) && <button
                        type="button"
                        onClick={() => setShareModalRow(item)}
                        aria-label={showAnswerLink ? 'Share answer link and manage Community Score' : 'Manage Community Score'}
                      className="p-1 hover:text-[#1db3a8] cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>}
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(item.id)}
                      aria-label="Delete attempt"
                      className="p-1 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScoreCommentTarget(item);
                        setScoreCommentText('');
                      }}
                      aria-label="Comment on attempt"
                      className="p-1 hover:text-[#1db3a8] cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLikeScore?.(item.id)}
                      aria-label="Like response"
                      className={`inline-flex items-center gap-1 p-1 cursor-pointer ${
                        item.liked
                          ? 'text-[#28b5ac] font-bold'
                          : 'text-slate-400 hover:text-[#28b5ac]'
                      }`}
                    >
                      <ThumbsUp className="w-4 h-4" />
                      {item.likes > 0 && <span className="text-xs">{item.likes}</span>}
                    </button>
                  </div>
                </div>
                {isSpeaking && (item.audioUrl || !item.isSilent) && openRecording === item.id && (
                  <div className="mt-3">
                    <AudioWaveformPlayer
                      bufferRecording
                      taskCode={taskMeta.code}
                      audioUrl={item.audioUrl}
                      waveformBars={item.waveformBars}
                      durationSeconds={item.durationSeconds}
                      durationLabel={item.durationLabel}
                      isSilent={Boolean(item.isSilent)}
                      speechText={item.detectedTranscript || activeQuestion.contentSnippet || taskMeta.promptText || ''}
                      seedKey={item.id}
                    />
                  </div>
                )}
              </div>
              ))}
              {filteredMine.length > 5 && <button type="button" className={moreButton}
                onClick={() => setShowAllMine(prev => !prev)}>{showAllMine ? 'Show Less' : 'View More'}</button>}
            </div>
          )}
        </div>
      )}

      {/* FORUM TAB */}
      {activeTab === 'forum' && (
        <div data-practice-feed className={panel} aria-busy={forumFeed.loading}>
          <div className="flex justify-center pb-1">
            <button
              type="button"
              onClick={() => {
                setCommentCategory('Forum');
                setCommentDraft('');
                setCommentDialog({ mode: 'new-post' });
              }}
              className="rounded-full bg-theme-primary text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover px-7 py-1.5 text-xs font-bold shadow-2xs transition cursor-pointer"
            >
              Comment
            </button>
          </div>

          <div className="space-y-2.5">
            {forumFeed.loading && !forumPosts.length && <FeedPlaceholders forum label="Loading forum posts" />}
            {forumFeed.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{forumFeed.error} <button type="button" className="underline" onClick={forumFeed.refresh}>Retry</button></p>}
            {!forumFeed.loading && !forumFeed.error && !forumPosts.length && <p className="py-3 text-center text-sm">No forum posts for this question yet.</p>}
            {forumPosts.map((post) => {
              const liked = likedIds.includes(post.id);
              const likesTotal = (post.likes || 0) + (liked ? 1 : 0);

              return (
                <div
                  key={post.id}
                  className="rounded-xl border border-[#bceee9] bg-white px-4 py-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-[#4bd5cc] text-white flex items-center justify-center shrink-0 mt-0.5">
                        <User className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-800">{post.author}</span>
                          <span className="text-[11px] text-slate-400">{post.createdAt}</span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold text-white ${
                              post.badge === 'Error' ? 'bg-[#ef3c2d]' : 'bg-[#34d364]'
                            }`}
                          >
                            {post.badge}
                          </span>
                        </div>
                        {post.text && <p className="text-xs text-slate-700">{post.text}</p>}
                        <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Calendar className="w-3 h-3" />
                          <span>{post.dateOnly}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-slate-400 shrink-0 text-xs">
                      {post.isOwn && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingCommunityDelete({
                              title: 'Delete Forum Post?',
                              message: 'Are you sure you want to delete this forum post?',
                              onConfirm: async () => {
                                await deleteQuestionForumPost(questionCode, post.postId);
                                forumFeed.refresh();
                              },
                            })
                          }
                          aria-label="Delete forum post"
                          className="p-1 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openReply('forum', post)}
                        aria-label="Reply in forum"
                        className="p-1 hover:text-[#1db3a8] cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLikedId(post.id)}
                        aria-label="Like forum post"
                        className={`inline-flex items-center gap-1 p-1 cursor-pointer ${
                          liked ? 'text-[#28b5ac] font-bold' : 'hover:text-[#28b5ac]'
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4" />
                        {likesTotal > 0 && <span>{likesTotal}</span>}
                      </button>
                    </div>
                  </div>

                  <NestedReplyList
                    replies={post.replies}
                    likedIds={likedIds}
                    onToggleLike={toggleLikedId}
                    onReply={reply => openReply('forum', post, reply)}
                    onDeleteOwn={replyId => confirmDeleteReply(discussion('forum', post), replyId)}
                  />

                  {post.hasMoreReplies && (
                    <div className="mt-2 ml-8 sm:ml-10">
                      <button
                        type="button"
                        onClick={() => setViewAllTopic(discussion('forum', post))}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1db3a8] hover:underline cursor-pointer"
                      >
                        <span>View All</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {forumFeed.hasMore && (
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={forumFeed.loadMore} disabled={forumFeed.loading}
                className={moreButton}
              >
                {forumFeed.loading ? 'Loading…' : 'Load more'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* COMMUNITY SCORE TAB */}
      {activeTab === 'community-score' && (
        <div data-practice-feed className={panel} aria-busy={scoreFeed.loading}>
          <ScoreFilters tierFilter={communityTier} sort={communitySort} showTiers={!sharesAnswerScores}
            onTier={setCommunityTier} onSort={setCommunitySort} />

          {scoreFeed.loading && !communityRows.length ? (
            <FeedPlaceholders label="Loading community scores" />
          ) : (
            <div className="space-y-5">
              {scoreFeed.error ? <p role="alert" className="py-3 text-center text-sm text-rose-600">{scoreFeed.error} <button type="button" className="underline" onClick={scoreFeed.refresh}>Retry</button></p>
                : communityRows.length === 0 && <p className="py-3 text-center text-sm text-slate-500">
                  {communityTier === 'All Scores' ? 'No scores shared for this question yet.' : 'No recent scores in this range.'}
                </p>}
              {communityRows.map((item) => {
                const liked = likedIds.includes(item.id);
                const likesTotal = (item.likes || 0) + (liked ? 1 : 0);

                return (
                  <div
                    key={item.id}
                    className={scoreCard}
                  >
                    <div className={rowLayout}>
                      <ScoreIdentity name={item.author} timestamp={item.timestamp} avatar={item.avatarUrl} />
                      <ScoreButtons item={item} taskMeta={taskMeta}
                        onOpen={() => setCommunityPreviewId(item.evaluationId)} />
                      <div className="flex items-center gap-2 text-slate-400 text-xs ml-auto">
                        {isSpeaking && !item.communityResponsePrivate && item.audioUrl && <button type="button" aria-label="Listen to recording"
                          aria-expanded={openRecording === item.id} className="p-1 hover:text-[#1db3a8] cursor-pointer"
                          onClick={() => setOpenRecording(openRecording === item.id ? null : item.id)}>
                          <Headphones className="size-5" />
                        </button>}
                        <button
                          type="button"
                          onClick={() => openReply('score', item)}
                          aria-label="Comment on community score"
                          className="p-1 hover:text-[#1db3a8] cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLikedId(item.id)}
                          aria-label="Like community score"
                          className={`inline-flex items-center gap-1 p-1 cursor-pointer ${
                            liked ? 'text-[#28b5ac] font-bold' : 'hover:text-[#28b5ac]'
                          }`}
                        >
                          <ThumbsUp className="w-4 h-4" />
                          {likesTotal > 0 && <span>{likesTotal}</span>}
                        </button>
                      </div>
                    </div>

                    {isSpeaking && !item.communityResponsePrivate && item.audioUrl && openRecording === item.id && (
                      <div className="mt-3">
                        <CommunityScoreDetails inlineAudio loadScores={loadScores} item={item} setCommunityRows={setCommunityRows}
                          taskMeta={taskMeta} activeQuestion={activeQuestion} />
                      </div>
                    )}

                    <NestedReplyList
                      replies={item.replies}
                      likedIds={likedIds}
                      onToggleLike={toggleLikedId}
                      onReply={reply => openReply('score', item, reply)}
                      onDeleteOwn={replyId => confirmDeleteReply(discussion('score', item), replyId)}
                    />
                    {item.hasMoreReplies && (
                      <div className="mt-2 ml-8 sm:ml-10">
                        <button type="button" onClick={() => setViewAllTopic(discussion('score', item))}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1db3a8] hover:underline cursor-pointer">
                          <span>View All</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {scoreFeed.hasMore && (
                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    onClick={scoreFeed.loadMore} disabled={scoreFeed.loading}
                    className={moreButton}
                  >
                    {scoreFeed.loading ? 'Loading…' : 'Load more'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Discussion thread modal */}
      {viewAllThread && (
        <div
          data-page-scroll-lock="always"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setViewAllTopic(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90dvh] rounded-2xl bg-white shadow-2xl overflow-y-auto overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#45d0c7] px-5 py-3 text-white flex items-center justify-between">
              <span className="w-6" />
              <h3 className="text-base font-extrabold">View All</h3>
              <button
                type="button"
                onClick={() => setViewAllTopic(null)}
                aria-label="Close View All modal"
                className="w-6 h-6 rounded-full bg-white text-[#45d0c7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
                <span
                  className="w-8 h-8 rounded-full text-white text-xs font-extrabold flex items-center justify-center"
                  style={{ backgroundColor: taskMeta.badgeColor }}
                >
                  {taskMeta.code}
                </span>
                <span className="text-sm font-bold text-slate-800">
                  {formatQuestionReference(activeQuestion)} &nbsp; {activeQuestion.title}
                </span>
              </div>

              <div className="rounded-xl border border-[#8ce2dc] bg-white p-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-full bg-[#4bd5cc] text-white flex items-center justify-center">
                      <User className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{viewAllThread.author}</span>
                        <span className="text-[11px] text-slate-400">{viewAllThread.createdAt || viewAllThread.timestamp}</span>
                        {viewAllThread.badge && <span className="rounded bg-[#34d364] px-2 py-0.5 text-[10px] font-bold text-white">
                          {viewAllThread.badge}
                        </span>}
                      </div>
                      {viewAllThread.text && <p className="text-slate-700">{viewAllThread.text}</p>}
                    </div>
                  </div>
                </div>

                <NestedReplyList
                  replies={threadFeed.rows}
                  likedIds={likedIds}
                  onToggleLike={toggleLikedId}
                  onReply={reply => openReply(viewAllTopic.type, viewAllThread, reply)}
                  onDeleteOwn={replyId => confirmDeleteReply(viewAllTopic, replyId)}
                />
                {threadFeed.loading && !threadFeed.rows.length && <CyanBarsLoader label="Loading replies" />}
                {threadFeed.error && <p role="alert" className="py-2 text-center text-sm text-rose-600">{threadFeed.error} <button type="button" className="underline" onClick={threadFeed.refresh}>Retry</button></p>}
                {threadFeed.hasMore && (
                  <div className="mt-3 flex justify-center">
                    <button type="button" className={moreButton} onClick={threadFeed.loadMore} disabled={threadFeed.loading}>
                      {threadFeed.loading ? 'Loading…' : 'Load more'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unified Comment / Reply Modal */}
      {commentDialog && (
        <div
          data-page-scroll-lock="always"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCommentDialog(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#45d0c7] px-5 py-3 text-white flex items-center justify-between">
              <span className="w-6" />
              <h3 className="text-base font-extrabold">Comment</h3>
              <button
                type="button"
                onClick={() => setCommentDialog(null)}
                aria-label="Close comment modal"
                className="w-6 h-6 rounded-full bg-white text-[#45d0c7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>
            <form onSubmit={handleSubmitCommentModal} className="p-5 space-y-4">
              <textarea
                rows={5}
                value={commentDraft}
                maxLength={5000}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Comment Here.."
                className="w-full rounded-xl border border-slate-200 p-3.5 text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-[#45d0c7]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                {commentDialog.mode === 'new-post' ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-700">Category :</span>
                    {['Forum', 'Error', 'New Ques'].map((cat) => {
                      const active = commentCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCommentCategory(cat)}
                          className={`rounded-full px-4 py-1 text-xs font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-slate-500 text-white'
                              : 'border border-[#7ce0d9] text-[#2cc3b9] hover:bg-[#effbfa]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">Replying to {commentDialog.author}</span>
                )}

                <button
                  type="submit"
                  disabled={savingComment}
                  className="rounded-full border border-[#7ce0d9] text-[#2cc3b9] hover:bg-[#effbfa] px-8 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Submit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Answer Link Modal */}
      {shareModalRow && (
        <div
          data-page-scroll-lock="always"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShareModalRow(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-7 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 mx-auto rounded-full bg-[#e6f9f8] border-2 border-[#4bd5cc] text-[#4bd5cc] flex items-center justify-center">
              <Check className="w-8 h-8 stroke-[2.5]" />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900">{showAnswerLink ? 'Answer Link Generated' : 'Community Score'}</h3>
            <p className="text-xs sm:text-sm font-semibold text-slate-700 max-w-sm mx-auto leading-relaxed">
              {canManageCommunityScore
                ? 'Community Score shows your display name and score for listed attempts.'
                : 'You can review your full response and feedback in My Score.'}
            </p>
            {canManageCommunityScore && <p className="text-xs sm:text-sm text-slate-600 max-w-sm mx-auto">
              {student?.audioPrivacy
                ? 'Community Response Privacy is on. Only you can see your responses and feedback.'
                : 'Community Response Privacy is off. Everyone in Community Score can see your responses and feedback on all listed attempts.'}
              {' '}You can change this in Profile Settings.
            </p>}
            {showAnswerLink && <p className="text-xs text-slate-600 break-all px-2">
              {`https://ninetypte.com/v1/shared-user-score/${taskMeta.skill}/1/${shareModalRow.shareToken}`}
            </p>}
            {canManageCommunityScore && (
              <button type="button" disabled={savingShare}
                onClick={() => changeSharing(shareModalRow, shareModalRow.communityScoreState === 'hidden')}
                className="mx-auto block rounded-full border border-[#7ce0d9] px-4 py-2 text-sm font-semibold text-[#168985] disabled:opacity-50">
                {shareModalRow.communityScoreState === 'hidden' ? 'Show score in Community' : 'Remove from Community Score'}
              </button>
            )}
            <div className="grid grid-cols-2 gap-4 pt-2 max-w-sm mx-auto">
              {showAnswerLink && <button
                type="button"
                onClick={() =>
                  handleCopyShareLink(
                    `https://ninetypte.com/v1/shared-user-score/${taskMeta.skill}/1/${shareModalRow.shareToken}`
                  )
                }
                className="rounded-full bg-[#4bd5cc] hover:bg-[#38c6bd] py-2 text-xs font-bold text-white cursor-pointer"
              >
                {linkCopied ? 'Copied!' : 'Copy Link'}
              </button>}
              <button
                type="button"
                onClick={() => setShareModalRow(null)}
                className={`rounded-full bg-[#ef3c2d] hover:bg-[#d82d1f] py-2 text-xs font-bold text-white cursor-pointer ${showAnswerLink ? '' : 'col-span-2'}`}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <div
          data-page-scroll-lock="always"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeleteTargetId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-2xl text-center space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 mx-auto rounded-full border-2 border-[#eb8c44] text-[#eb8c44] flex items-center justify-center">
              <Info className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900">Are you sure ?</h3>
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                disabled={savingShare}
                onClick={async () => {
                  const item = myScores.find(row => row.id === deleteTargetId);
                  if (item?.communityScoreState === 'listed' && !await changeSharing(item, false)) return;
                  onDeleteMyScore(deleteTargetId);
                  setDeleteTargetId(null);
                  notify.deleted('Deleted practice attempt from My Score.');
                }}
                className="rounded-full bg-[#4bd5cc] hover:bg-[#38c6bd] py-2 text-xs font-bold text-white cursor-pointer"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="rounded-full bg-[#ef3c2d] hover:bg-[#d82d1f] py-2 text-xs font-bold text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* My Score Row Note Modal */}
      {scoreCommentTarget && (
        <div
          data-page-scroll-lock="always"
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setScoreCommentTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#45d0c7] px-5 py-3 text-white flex items-center justify-between">
              <span className="w-6" />
              <h3 className="text-base font-extrabold">Comment</h3>
              <button
                type="button"
                onClick={() => setScoreCommentTarget(null)}
                aria-label="Close comment modal"
                className="w-6 h-6 rounded-full bg-white text-[#45d0c7] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setScoreCommentTarget(null);
                triggerToast('Posted successfully!');
              }}
              className="p-5 space-y-4"
            >
              <textarea
                rows={4}
                value={scoreCommentText}
                onChange={(e) => setScoreCommentText(e.target.value)}
                placeholder="Comment Here.."
                className="w-full rounded-xl border border-slate-200 p-3.5 text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-[#45d0c7]"
              />
              <div className="flex justify-center">
                <button
                  type="submit"
                  className="rounded-full border border-[#7ce0d9] text-[#2cc3b9] hover:bg-[#effbfa] px-10 py-1.5 text-xs font-bold cursor-pointer"
                >
                  Send
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detailed AI Score Modal */}
      {communityPreview && (
        <CommunityScoreDetails key={communityPreview.id} loadScores={loadScores} item={communityPreview} setCommunityRows={setCommunityRows}
          taskMeta={taskMeta} activeQuestion={activeQuestion} onClose={() => setCommunityPreviewId(null)} />
      )}
      {aiScorePreview && (
        <ScoreAnalysisModal
          taskMeta={aiScorePreview.meta}
          row={aiScorePreview.row}
          onClose={() => setAiScorePreview(null)}
        />
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingCommunityDelete)}
        busy={deletingComment}
        title={pendingCommunityDelete?.title || 'Confirm Delete'}
        message={pendingCommunityDelete?.message || 'Are you sure you want to delete this item?'}
        onCancel={() => setPendingCommunityDelete(null)}
        onConfirm={async () => {
          setDeletingComment(true);
          try {
            await pendingCommunityDelete?.onConfirm?.();
            notify.deleted('Item deleted.');
            setPendingCommunityDelete(null);
          } catch (error) {
            notify.error(toFriendlyUserError(error, 'Could not delete this item.'));
          } finally {
            setDeletingComment(false);
          }
        }}
      />
    </section>
  );
}
