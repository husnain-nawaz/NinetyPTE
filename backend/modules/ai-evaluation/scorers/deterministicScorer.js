import { isMcqTask } from '../../question-bank/mcqOptions.js';
import { APEX_PANEL_NAME } from '../../../shared/apexPanel.js';
import {
  buildHiwQuestionSegments,
  normalizeHiwWord,
  readHighlightIncorrectQuestion,
  splitHiwToken,
} from '../../question-bank/highlightIncorrect.js';
import { getCorrectParagraphIds, getParagraphLabel, getReorderParagraphs, REORDER_TASK } from '../../question-bank/reorderParagraphs.js';
import { analyzeDictationResponse } from '../../question-bank/writeFromDictation.js';

function normalizeWord(word = '') {
  return String(word)
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
}

function ratioToPteScore(correct, total) {
  if (!total || total <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, correct / total));
  return Math.round(10 + ratio * 80);
}

function buildResult({
  overallScore,
  contentScore = overallScore,
  grammarScore = null,
  spellingScore = null,
  vocabularyScore = null,
  feedbackSummary,
  breakdown = {},
}) {
  return {
    overallScore,
    contentScore,
    pronunciationScore: null,
    fluencyScore: null,
    grammarScore,
    spellingScore,
    vocabularyScore,
    feedbackSummary,
    breakdown,
    modelVersion: 'deterministic-v1',
    usedAiQuota: false,
  };
}

/**
 * Checks if a Speaking attempt is empty/too short before calling any paid/free AI API.
 */
export function precheckSpeakingAttempt({
  durationSeconds = 0,
  audioBase64 = '',
  responseText = '',
  minimumDurationSeconds = 2,
}) {
  if (Number(durationSeconds) < minimumDurationSeconds && !String(responseText || '').trim()) {
    return {
      overallScore: 0,
      contentScore: 0,
      pronunciationScore: 0,
      fluencyScore: 0,
      grammarScore: null,
      spellingScore: null,
      vocabularyScore: null,
      feedbackSummary: `Recording was shorter than ${minimumDurationSeconds} seconds. Record your full response and try again.`,
      breakdown: { reason: 'recording_too_short' },
      modelVersion: 'deterministic-precheck',
      usedAiQuota: false,
    };
  }
  if (!audioBase64 && !String(responseText || '').trim()) {
    return {
      overallScore: 0,
      contentScore: 0,
      pronunciationScore: 0,
      fluencyScore: 0,
      grammarScore: null,
      spellingScore: null,
      vocabularyScore: null,
      feedbackSummary: 'No microphone audio was captured. Please allow mic permission or record again before submitting.',
      breakdown: { reason: 'missing_audio' },
      modelVersion: 'deterministic-precheck',
      usedAiQuota: false,
    };
  }
  return null;
}

/**
 * Checks if a Writing/SST attempt is too short before calling AI.
 */
export function precheckWritingAttempt({ responseText = '', taskSlug }) {
  const words = String(responseText || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length < 5) {
    return buildResult({
      overallScore: words.length === 0 || taskSlug === 'write-essay' ? 0 : 10,
      contentScore: 0,
      grammarScore: 0,
      spellingScore: 0,
      vocabularyScore: 0,
      feedbackSummary: 'Write at least 5 words to receive a full AI writing evaluation.',
      breakdown: { wordCount: words.length, reason: 'response_too_short' },
    });
  }
  return null;
}

/**
 * Evaluates objective Reading & Listening tasks locally at zero API cost.
 */
export function evaluateObjectiveAttempt({ taskSlug, promptText = '', transcriptText = '', modelAnswer = {}, dropdown, dragDrop, typedBlanks, response = {} }) {
  if (taskSlug === 'write-from-dictation') {
    const referenceRaw = transcriptText || modelAnswer?.referenceSentence || promptText || '';
    const analyzed = analyzeDictationResponse(referenceRaw, response.responseText || '');
    return buildResult({
      overallScore: analyzed.overallScore,
      contentScore: analyzed.overallScore,
      spellingScore: analyzed.overallScore,
      feedbackSummary: `Matched ${analyzed.matchedCount} of ${analyzed.totalWords} key dictation words.`,
      breakdown: {
        matched: analyzed.matchedCount,
        total: analyzed.totalWords,
        durationSeconds: Number.isFinite(response.durationSeconds) ? Math.max(0, Math.round(response.durationSeconds)) : 0,
        dictationReview: {
          scoreCards: analyzed.scoreCards,
          correctSentence: analyzed.correctSentence,
          userResponseText: analyzed.userResponseText,
          analyzedTokens: analyzed.analyzedTokens,
          suggestions: analyzed.suggestions,
        },
      },
    });
  }

  if (taskSlug === REORDER_TASK) {
    const expected = getReorderParagraphs(modelAnswer);
    const paragraphs = new Map(expected.map(({ id, text }) => [id, text]));
    const correctIds = getCorrectParagraphIds(expected);

    if (correctIds.length < 2) {
      return buildResult({
        overallScore: 50,
        feedbackSummary: `Order saved. Add paragraph ordering keys in ${APEX_PANEL_NAME} for exact pairwise scoring.`,
      });
    }

    const sourceIds = response.reorderSourceIds;
    const hasSourceOrder = Array.isArray(sourceIds) && sourceIds.length === paragraphs.size &&
      new Set(sourceIds).size === paragraphs.size && sourceIds.every((id) => paragraphs.has(id));
    const displayIds = hasSourceOrder ? sourceIds : [...paragraphs.keys()];
    const labels = new Map(displayIds.map((id, index) => [id, hasSourceOrder ? getParagraphLabel(index) : id]));
    const responseIds = Array.isArray(response.reorderTargetIds) ? response.reorderTargetIds
      : Array.isArray(response.paragraphOrder) ? response.paragraphOrder.map((paragraph) => paragraph?.id) : [];
    const submittedIds = [...new Set(responseIds.filter((id) => paragraphs.has(id)))];
    const pairStatuses = submittedIds.slice(0, -1).map((id, index) => (
      correctIds[correctIds.indexOf(id) + 1] === submittedIds[index + 1] ? 'good' : 'bad'
    ));
    const pairs = pairStatuses.filter((status) => status === 'good').length;
    const totalPairs = correctIds.length - 1;
    const score = ratioToPteScore(pairs, totalPairs);
    return buildResult({
      overallScore: score,
      feedbackSummary: `Matched ${pairs} of ${totalPairs} adjacent paragraph pairs.`,
      breakdown: {
        matchedPairs: pairs,
        totalPairs,
        durationSeconds: Math.max(0, Math.round(Number(response.durationSeconds) || 0)),
        reorderReview: {
          score: pairs,
          max: totalPairs,
          promptItems: displayIds.map((id) => `${labels.get(id)}. ${paragraphs.get(id)}`),
          correctOrder: correctIds.map((id) => labels.get(id)),
          userOrder: submittedIds.map((id) => labels.get(id)),
          pairStatuses,
        },
      },
    });
  }

  if (taskSlug === 'highlight-incorrect-words') {
    const parsedHiw = readHighlightIncorrectQuestion(promptText, modelAnswer);
    const { tokens, targets, incorrect: targetIncorrect } = parsedHiw;
    const targetIndexSet = new Set(targets.map((t) => t.index));
    const chosenIndices = [...new Set(
      (Array.isArray(response.highlightedWords) ? response.highlightedWords : [])
        .map(Number)
        .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < tokens.length)
    )].sort((a, b) => a - b);

    let hits = 0;
    let falsePositives = 0;
    const userList = chosenIndices.map((idx) => {
      const { word } = splitHiwToken(tokens[idx] || '');
      const displayWord = word || tokens[idx] || '';
      const isCorrect = targetIndexSet.size
        ? targetIndexSet.has(idx)
        : targetIncorrect.includes(normalizeHiwWord(displayWord));
      if (isCorrect) hits += 1;
      else falsePositives += 1;
      return { word: displayWord, correct: isCorrect };
    });

    const totalIncorrect = targets.length || targetIncorrect.length;
    const net = Math.max(0, hits - falsePositives);
    const listeningMax = totalIncorrect;
    const listeningScore = net;
    const readingMax = Math.max(1, Math.ceil(totalIncorrect / 2));
    const readingScore = totalIncorrect ? Math.round((net / totalIncorrect) * readingMax) : 0;
    const score = totalIncorrect ? ratioToPteScore(net, totalIncorrect) : 0;
    const questionSegments = buildHiwQuestionSegments(tokens, targets);
    const correctList = targets.length ? targets.map((t) => t.wrong) : targetIncorrect;

    return buildResult({
      overallScore: score,
      feedbackSummary: `${hits}/${totalIncorrect} incorrect words spotted${falsePositives ? `, ${falsePositives} false highlight(s)` : ''}.`,
      breakdown: {
        hits,
        falsePositives,
        totalIncorrect,
        durationSeconds: Number.isFinite(response.durationSeconds) ? Math.max(0, Math.round(response.durationSeconds)) : 0,
        hiwReview: {
          scoreCards: [
            { label: 'Listening', score: listeningScore, max: listeningMax },
            { label: 'Reading', score: readingScore, max: readingMax },
          ],
          questionSegments,
          correctList,
          userList,
        },
      },
    });
  }

  if (dragDrop) {
    const remaining = new Map();
    for (const word of dragDrop.choices) remaining.set(word, (remaining.get(word) || 0) + 1);
    const responses = dragDrop.answers.map((answer, index) => {
      const word = response.blankSelections?.[index];
      if (!remaining.get(word)) return { answer, selected: '' };
      remaining.set(word, remaining.get(word) - 1);
      return { answer, selected: word };
    });
    const correct = responses.filter(({ answer, selected }) => selected === answer).length;
    const total = responses.length;
    return buildResult({
      overallScore: ratioToPteScore(correct, total),
      feedbackSummary: `Matched ${correct} of ${total} blanks.`,
      breakdown: {
        correct, total,
        durationSeconds: Math.max(0, Math.round(Number(response.durationSeconds) || 0)),
        dragDropReview: { passage: dragDrop.text.replace(/\[\[[1-9]\d*\]\]/g, '____'), responses },
      },
    });
  }

  if (dropdown) {
    const responses = dropdown.blanks.map(({ id, answer, options }, index) => {
      const selected = response.dropdownSelections ? response.dropdownSelections[id] : response.blankSelections?.[index];
      return { answer, selected: options.includes(selected) ? selected : '' };
    });
    const correct = responses.filter(({ answer, selected }) => selected === answer).length;
    const total = responses.length;
    return buildResult({
      overallScore: ratioToPteScore(correct, total),
      feedbackSummary: `Matched ${correct} of ${total} blanks.`,
      breakdown: {
        correct, total,
        durationSeconds: Number.isFinite(response.durationSeconds) ? Math.max(0, Math.round(response.durationSeconds)) : 0,
        dropdownReview: { passage: dropdown.text.replace(/\[\[[1-9]\d*\]\]/g, '____'), responses },
      },
    });
  }

  if (typedBlanks) {
    const chosen = response.blankSelections || {};
    const responses = typedBlanks.answers.map((answer, index) => {
      const selected = typeof chosen[index] === 'string' ? chosen[index].trim() : '';
      return {
        answer,
        selected,
        correct: normalizeWord(selected) === normalizeWord(answer),
      };
    });
    const correct = responses.filter((entry) => entry.correct).length;
    const total = responses.length;
    return buildResult({
      overallScore: ratioToPteScore(correct, total),
      feedbackSummary: `Matched ${correct} of ${total} blank(s).`,
      breakdown: {
        correct,
        total,
        durationSeconds: Number.isFinite(response.durationSeconds) ? Math.max(0, Math.round(response.durationSeconds)) : 0,
        typedBlanksReview: {
          passage: typedBlanks.text.replace(/\[\[[1-9]\d*\]\]/g, '____'),
          responses,
          score: correct,
          max: total,
        },
      },
    });
  }

  if (
    taskSlug === 'reading-writing-fill-in-the-blanks' ||
    taskSlug === 'fill-in-the-blanks'
  ) {
    const expectedBlanks =
      Array.isArray(modelAnswer?.answers)
        ? modelAnswer.answers
        : Array.isArray(modelAnswer?.typedBlanksAnswers)
          ? modelAnswer.typedBlanksAnswers
          : Array.isArray(modelAnswer?.dragDropWordBank?.answers)
            ? modelAnswer.dragDropWordBank.answers
            : [];
    const chosen = response.blankSelections || {};
    if (!expectedBlanks.length) {
      const filledCount = Object.values(chosen).filter((v) => String(v || '').trim()).length;
      const score = filledCount > 0 ? 72 : 10;
      return buildResult({
        overallScore: score,
        feedbackSummary: `Submitted ${filledCount} blank response(s).`,
      });
    }
    let correct = 0;
    expectedBlanks.forEach((ans, idx) => {
      if (normalizeWord(chosen[idx]) === normalizeWord(ans)) {
        correct += 1;
      }
    });
    const score = ratioToPteScore(correct, expectedBlanks.length);
    return buildResult({
      overallScore: score,
      feedbackSummary: `Matched ${correct} of ${expectedBlanks.length} blank(s).`,
      breakdown: { correct, total: expectedBlanks.length },
    });
  }

  if (isMcqTask(taskSlug)) {
    const options = Array.isArray(modelAnswer?.mcqOptions) ? modelAnswer.mcqOptions : [];
    const selected = Array.isArray(response.selectedChoices) ? response.selectedChoices : [];
    const correctIds = options.filter((o) => o.correct).map((o) => o.id);

    if (!correctIds.length) {
      return buildResult({
        overallScore: selected.length ? 75 : 10,
        feedbackSummary: selected.length
          ? 'Choice recorded cleanly.'
          : 'No option was selected before submission.',
      });
    }

    let hits = 0;
    let wrong = 0;
    const selectedIds = [...new Set(selected)].filter(id => options.some(option => option.id === id));
    if (taskSlug !== 'multiple-choice-multiple') selectedIds.splice(1);
    for (const id of selectedIds) {
      if (correctIds.includes(id)) hits += 1;
      else wrong += 1;
    }
    const net = Math.max(0, hits - wrong);
    const score = ratioToPteScore(net, correctIds.length);
    return buildResult({
      overallScore: score,
      feedbackSummary: `Selected ${hits}/${correctIds.length} correct option(s)${wrong ? `, ${wrong} incorrect` : ''}.`,
      breakdown: {
        hits, wrong, expected: correctIds,
        durationSeconds: Number.isFinite(response.durationSeconds) ? Math.max(0, Math.round(response.durationSeconds)) : null,
        mcqReview: {
          questionText: promptText,
          stem: modelAnswer.stem,
          options: options.map(({ id, label }) => ({ id, label })),
          correctIds,
          selectedIds,
          score: net,
          max: correctIds.length,
        },
      },
    });
  }

  return null;
}
