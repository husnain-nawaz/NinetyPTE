import {
  countFormattedBlankMarkers,
  passageBlankIds,
  readDropdownQuestion,
} from '../../backend/modules/question-bank/dropdownBlanks.js';
import { readDragDropQuestion } from '../../backend/modules/question-bank/dragDropBlanks.js';
import {
  getListeningChoiceStem,
  isListeningChoiceWithStem,
  isMcqTask,
  isReadingChoice,
  isStemlessListeningChoice,
} from '../../backend/modules/question-bank/mcqOptions.js';
import { getParagraphLabel, REORDER_TASK } from '../../backend/modules/question-bank/reorderParagraphs.js';
import { isListeningTypedBlanks, readTypedBlanksQuestion } from '../../backend/modules/question-bank/typedBlanks.js';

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

function blankPassage(question, text, ids = passageBlankIds(text)) {
  const document = text === question.contentSnippet && question.promptDocument &&
    countFormattedBlankMarkers(question.promptDocument) === ids.length
    ? question.promptDocument : null;
  return { text, document, blankNumbers: new Map(ids.map((id, index) => [id, index + 1])) };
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
    if (transcriptText?.trim() && transcriptText.trim() !== passageText?.trim()) {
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
    const { text, blanks } = readDropdownQuestion(contentSnippet, modelAnswer);
    addPassage('Passage', blankPassage(question, text, blanks.map(({ id }) => id)));
    blanks.forEach(({ options }, index) => {
      addOptions(`Blank ${index + 1} choices`, options.map(text => ({ text })));
    });
  } else if (hasDragDropBlanks) {
    const { text, choices } = readDragDropQuestion(contentSnippet, modelAnswer);
    addPassage('Passage', blankPassage(question, text));
    addOptions('Word bank', [...choices].sort((a, b) => a.localeCompare(b)).map(text => ({ text })));
  } else if (isListeningTypedBlanks(skill, slug)) {
    const { text } = readTypedBlanksQuestion(contentSnippet, modelAnswer);
    addPassage('Passage', blankPassage(question, text));
    addTranscript(text);
  } else {
    return null;
  }
  return { sections };
}
