import {
  countFormattedBlankMarkers,
  passageBlankIds,
  readDropdownQuestion,
} from '../../backend/modules/question-bank/dropdownBlanks.js';
import { readDragDropQuestion } from '../../backend/modules/question-bank/dragDropBlanks.js';
import { isHighlightIncorrectTask, readHighlightIncorrectQuestion, splitHiwToken } from '../../backend/modules/question-bank/highlightIncorrect.js';
import {
  getListeningChoiceStem,
  isListeningChoiceWithStem,
  isMcqTask,
  isReadingChoice,
  isStemlessListeningChoice,
} from '../../backend/modules/question-bank/mcqOptions.js';
import { getParagraphLabel, REORDER_TASK } from '../../backend/modules/question-bank/reorderParagraphs.js';
import { buildTypedBlanksTranscript, isListeningTypedBlanks, readTypedBlanksQuestion } from '../../backend/modules/question-bank/typedBlanks.js';

export function getPracticeChoiceContent(task, question) {
  const { skill, slug, singleChoice } = task;
  const model = question.modelAnswer || {};
  const savedStem = typeof model.stem === 'string' ? model.stem : '';
  const listeningChoice = isListeningChoiceWithStem(skill, slug);
  const instruction = singleChoice ? 'Select the correct answer' : 'Select all correct answers';
  const options = Array.isArray(model.mcqOptions) ? model.mcqOptions : listeningChoice ? undefined : task.mcqOptions;
  const stem = isStemlessListeningChoice(skill, slug)
    ? ''
    : listeningChoice
      ? getListeningChoiceStem(model, question.contentSnippet) || instruction
      : savedStem || (isReadingChoice(skill, slug) ? instruction : '');
  return { options, stem };
}

function blankPassage(question, { text, answers, blanks }) {
  const ids = passageBlankIds(text);
  const document = text === question.contentSnippet && question.promptDocument &&
    countFormattedBlankMarkers(question.promptDocument) === ids.length
    ? question.promptDocument : null;
  const blankAnswers = new Map(blanks
    ? blanks.map(({ id, answer }) => [String(id), answer])
    : ids.map((id, index) => [id, answers[index]]));
  return { text, document, blankAnswers };
}

function correctedHiwPassage(prompt, model) {
  const { text, targets } = readHighlightIncorrectQuestion(prompt, model);
  const replacements = new Map(targets.map(({ index, right }) => [index, right]));
  const segments = [];
  let index = 0;
  let offset = 0;
  for (const match of text.matchAll(/\S+/g)) {
    const right = replacements.get(index++);
    if (!right) continue;
    const [token] = match;
    const { prefix, suffix } = splitHiwToken(token);
    const corrected = splitHiwToken(right);
    segments.push(
      { text: text.slice(offset, match.index) + (prefix || corrected.prefix) },
      { text: corrected.word, bold: true },
      { text: suffix || corrected.suffix },
    );
    offset = match.index + token.length;
  }
  segments.push({ text: text.slice(offset) });
  return { text, segments };
}

export function getPracticeQuestionText(task, question, reorderSource) {
  if (!question) return null;
  const { skill, slug, hasDropdownBlanks, hasDragDropBlanks } = task;
  const { promptDocument, transcriptText, modelAnswer } = question;
  const contentSnippet = question.contentSnippet || '';
  const sections = [];
  const addPassage = (title, passage) => {
    if (passage.text?.trim() || passage.document) sections.push({ title, passage });
  };
  const addOptions = (title, options) => {
    if (options.length) sections.push({ title, options });
  };
  const addTranscript = (passageText) => {
    const normalize = text => text?.replace(/\s+/g, ' ').trim();
    if (normalize(transcriptText) && normalize(transcriptText) !== normalize(passageText)) {
      addPassage('Audio script', { text: transcriptText, document: modelAnswer?.transcriptDocument });
    }
  };

  if (slug === REORDER_TASK) {
    addOptions('Paragraphs', (reorderSource || []).map(({ text }, index) => ({ label: getParagraphLabel(index), text })));
  } else if (isMcqTask(slug)) {
    const { options, stem } = getPracticeChoiceContent(task, question);
    const reading = isReadingChoice(skill, slug);
    if (reading && contentSnippet.trim() !== stem.trim()) {
      addPassage('Passage', { text: contentSnippet, document: promptDocument });
    }
    if (!reading) addTranscript(stem);
    addPassage('Question', { text: stem || task.instruction });
    addOptions('Answer options', (options || []).map(({ id, label }) => ({ label: id, text: label })));
  } else if (hasDropdownBlanks) {
    addPassage('Passage', blankPassage(question, readDropdownQuestion(contentSnippet, modelAnswer)));
  } else if (hasDragDropBlanks) {
    addPassage('Passage', blankPassage(question, readDragDropQuestion(contentSnippet, modelAnswer)));
  } else if (isListeningTypedBlanks(skill, slug)) {
    const blanks = readTypedBlanksQuestion(contentSnippet, modelAnswer);
    addPassage('Passage', blankPassage(question, blanks));
    addTranscript(buildTypedBlanksTranscript(blanks.text, blanks.answers));
  } else if (isHighlightIncorrectTask(skill, slug)) {
    addPassage('Passage', correctedHiwPassage(contentSnippet, modelAnswer));
  } else {
    return null;
  }
  return { sections };
}
