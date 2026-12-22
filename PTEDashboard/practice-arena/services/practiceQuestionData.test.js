import assert from 'node:assert/strict';
import test from 'node:test';
import { mapPracticeQuestion, readPracticeQuestionData } from './practiceQuestionData.js';

const writingScope = { track: 'academic', skill: 'writing', taskSlug: 'summarize-written-text' };
const writingRow = { ...writingScope, id: '17990', questionCode: 'swt-example', title: 'Example' };
const formatted = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The saved passage.', marks: [{ type: 'bold' }] }] }],
};

test('the same formatted passage is usable as a decoded object or saved JSON', () => {
  for (const promptDocument of [formatted, JSON.stringify(formatted)]) {
    const question = readPracticeQuestionData({ ...writingRow, promptDocument }, writingScope);
    assert.equal(question.contentSnippet, 'The saved passage.');
    assert.deepEqual(question.promptDocument, formatted);
  }
});

test('an empty or invalid formatting document cannot hide saved plain text', () => {
  for (const promptDocument of [{ type: 'doc', content: [{ type: 'paragraph' }] }, '{invalid JSON']) {
    const question = readPracticeQuestionData({ ...writingRow, promptDocument, promptText: 'The plain passage.' }, writingScope);
    assert.equal(question.contentSnippet, 'The plain passage.');
    assert.equal(question.promptDocument, null);
  }
});

test('a missing, wrong-task, or incomplete question cannot become a practice attempt', () => {
  assert.equal(readPracticeQuestionData(null, writingScope), null);
  assert.throws(() => readPracticeQuestionData(undefined, writingScope), /response was incomplete/);
  assert.throws(() => readPracticeQuestionData({ ...writingRow, skill: 'speaking' }, writingScope), /response was incomplete/);
  assert.throws(() => readPracticeQuestionData(writingRow, writingScope), /content has not been submitted/);
  assert.throws(() => readPracticeQuestionData({ ...writingRow, transcriptText: 'An unrelated transcript.' }, writingScope), /content has not been submitted/);
});

test('a response for another question in the same task is rejected', () => {
  const row = { ...writingRow, promptText: 'The saved passage.' };
  assert.equal(readPracticeQuestionData(row, writingScope, '#SWT-17990').id, 'swt-example');
  assert.equal(readPracticeQuestionData(row, writingScope, 'SWT-EXAMPLE').id, 'swt-example');
  assert.throws(() => readPracticeQuestionData(row, writingScope, '#SWT-17991'), /did not match the selected question/);
  assert.throws(() => readPracticeQuestionData(row, writingScope, '#RS-17990'), /did not match the selected question/);
});

test('the sidebar does not accept an empty question row', () => {
  assert.throws(() => mapPracticeQuestion({ id: 1 }, writingScope), /response was incomplete/);
  assert.throws(() => mapPracticeQuestion({ title: 'A title without an ID' }, writingScope), /response was incomplete/);
  assert.equal(mapPracticeQuestion(writingRow, writingScope).title, 'Example');
});

test('reading and listening questions must include the actual exercise before becoming usable', () => {
  const reading = { track: 'academic', skill: 'reading', taskSlug: 'multiple-choice-single' };
  const choices = [
    { id: 'A', label: 'First', correct: true },
    { id: 'B', label: 'Second', correct: false },
  ];
  const readingRow = { ...reading, id: 1, promptText: 'A reading passage.', modelAnswer: { mcqOptions: choices } };
  assert.throws(() => readPracticeQuestionData(readingRow, reading), /text shown with its answer choices/);
  assert.ok(readPracticeQuestionData({ ...readingRow, modelAnswer: { ...readingRow.modelAnswer, stem: 'What is the main idea?' } }, reading));

  const listening = { track: 'core', skill: 'listening', taskSlug: 'fill-in-the-blanks' };
  const listeningRow = { ...listening, id: 2, audioUrl: '/prompt.mp3', modelAnswer: { answers: ['word'] } };
  assert.throws(() => readPracticeQuestionData(listeningRow, listening), /place at least one blank/);
  assert.ok(readPracticeQuestionData({ ...listeningRow, promptText: 'A missing [[1]] here.' }, listening));
});
