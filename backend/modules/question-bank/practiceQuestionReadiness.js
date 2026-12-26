import { dropdownQuestionError, readDropdownQuestion } from './dropdownBlanks.js';
import { dragDropQuestionError, readDragDropQuestion } from './dragDropBlanks.js';
import {
  isListeningTypedBlanks,
  readTypedBlanksQuestion,
  typedBlanksQuestionError,
} from './typedBlanks.js';
import {
  highlightIncorrectQuestionError,
  isHighlightIncorrectTask,
  readHighlightIncorrectQuestion,
} from './highlightIncorrect.js';
import {
  isWriteFromDictationTask,
  readWriteFromDictationQuestion,
  writeFromDictationQuestionError,
} from './writeFromDictation.js';
import {
  getListeningChoiceStem,
  isListeningChoiceWithStem,
  isReadingChoice,
  isStemlessListeningChoice,
  mcqOptionsError,
} from './mcqOptions.js';
import { getReorderParagraphs, REORDER_TASK } from './reorderParagraphs.js';
import { extractAcceptedShortAnswers } from '../ai-evaluation/scorers/speechWordAnalyzer.js';

/**
 * Verifies whether a practice question has its required stimulus (image, audio/transcript,
 * or text/structure) before allowing students to record, respond, or submit.
 */
export function evaluateQuestionReadiness(taskMeta, question) {
  if (!question) {
    return { ready: false, reason: 'No question selected.' };
  }
  if (taskMeta?.slug === REORDER_TASK) {
    const ready = getReorderParagraphs(question.modelAnswer).length >= 2;
    return { ready, reason: ready ? '' : 'Add paragraph boxes and their correct order in the question bank.' };
  }
  const rawSnippet = String(question.contentSnippet || '').trim();
  const hasRealSnippet = Boolean(rawSnippet && !rawSnippet.startsWith('Practice statement covering '));
  if (taskMeta?.hasDropdownBlanks) {
    const { text, blanks } = readDropdownQuestion(rawSnippet, question.modelAnswer);
    const ready = hasRealSnippet && !dropdownQuestionError(text, blanks);
    return { ready, reason: ready ? '' : 'The passage and its dropdown choices need to be completed in the question bank.' };
  }
  if (taskMeta?.hasDragDropBlanks) {
    const ready = hasRealSnippet && !dragDropQuestionError(readDragDropQuestion(rawSnippet, question.modelAnswer));
    return { ready, reason: ready ? '' : 'The passage and its blank answers need to be completed in the question bank.' };
  }
  const hasTranscript = Boolean(String(question.transcriptText || '').trim());
  const hasAudioFile = Boolean(String(question.audioUrl || '').trim());
  if (isReadingChoice(taskMeta?.skill, taskMeta?.slug)) {
    const reason = !hasRealSnippet ? 'This question needs a reading passage.'
      : typeof question.modelAnswer?.stem !== 'string' || !question.modelAnswer.stem.trim()
        ? 'This question needs the text shown with its answer choices.'
        : mcqOptionsError(question.modelAnswer?.mcqOptions, taskMeta.slug !== 'multiple-choice-multiple');
    return { ready: !reason, reason };
  }
  const listeningChoice = isListeningChoiceWithStem(taskMeta?.skill, taskMeta?.slug);
  if (listeningChoice || isStemlessListeningChoice(taskMeta?.skill, taskMeta?.slug)) {
    const reason = !hasAudioFile ? 'This question needs an audio recording in the question bank.'
      : listeningChoice && !getListeningChoiceStem(question.modelAnswer, hasRealSnippet ? rawSnippet : '')
        ? 'This question needs the text shown with its answer choices.'
        : mcqOptionsError(question.modelAnswer?.mcqOptions, taskMeta.slug !== 'multiple-choice-multiple', { requireLetterIds: true });
    return { ready: !reason, reason };
  }
  if (isListeningTypedBlanks(taskMeta?.skill, taskMeta?.slug)) {
    const typed = readTypedBlanksQuestion(hasRealSnippet ? rawSnippet : '', question.modelAnswer);
    const reason = !hasAudioFile
      ? 'This question needs an audio recording in the question bank.'
      : typedBlanksQuestionError(typed);
    return { ready: !reason, reason };
  }
  if (isHighlightIncorrectTask(taskMeta?.skill, taskMeta?.slug)) {
    const hiw = readHighlightIncorrectQuestion(hasRealSnippet ? rawSnippet : '', question.modelAnswer);
    const reason = !hasAudioFile
      ? 'This question needs an audio recording in the question bank.'
      : highlightIncorrectQuestionError(hiw);
    return { ready: !reason, reason };
  }
  if (isWriteFromDictationTask(taskMeta?.skill, taskMeta?.slug)) {
    const wfd = readWriteFromDictationQuestion({
      promptText: rawSnippet || '',
      transcriptText: question.transcriptText || '',
      modelAnswer: question.modelAnswer,
    });
    const reason = !hasAudioFile
      ? 'This question needs an audio recording in the question bank.'
      : writeFromDictationQuestionError(wfd);
    return { ready: !reason, reason };
  }
  const hasImageFile = Boolean(String(question.imageUrl || '').trim());
  const hasQuestionVideo = Boolean(taskMeta?.hasOptionalQuestionVisuals && String(question.videoUrl || '').trim());
  if (taskMeta?.hasImagePrompt) {
    if (hasImageFile) return { ready: true, reason: '' };
    return {
      ready: false,
      reason: 'Image has not been uploaded yet. Recording and submission are restricted until an image is added.',
    };
  }

  if (taskMeta?.hasAudioPrompt) {
    if (taskMeta.slug === 'respond-to-a-situation' && !hasRealSnippet && !hasTranscript) {
      return { ready: false, reason: 'This question needs the situation text.' };
    }
    if (['repeat-sentence', 'summarize-group-discussion', 'summarize-spoken-text'].includes(taskMeta.slug) && !hasRealSnippet && !hasTranscript) {
      return { ready: false, reason: 'This question needs its saved script for scoring.' };
    }
    if (taskMeta.slug === 'answer-short-question' && !extractAcceptedShortAnswers(question.modelAnswer).length) {
      return { ready: false, reason: 'This question needs a saved accepted answer.' };
    }
    if (hasAudioFile || hasQuestionVideo || hasTranscript || hasRealSnippet) {
      return { ready: true, reason: '' };
    }
    return {
      ready: false,
      reason: 'Question audio has not been uploaded yet. Practice and submission are restricted until audio or script is added.',
    };
  }

  if (hasRealSnippet || (taskMeta?.skill === 'speaking' && hasTranscript)) {
    return { ready: true, reason: '' };
  }
  return {
    ready: false,
    reason: 'Question content has not been submitted yet. Practice and submission are restricted until this question is added.',
  };
}
