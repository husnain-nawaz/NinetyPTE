import assert from 'node:assert/strict';
import test from 'node:test';
import { accountNumberFor } from './accountNumber.js';
import { isAccountMockRecordingPath, isMockRecordingPath, mockRecordingKey, mockRecordingPath, updateMockRecordingPath } from './mockPreparationStorage.js';

const key = 'voice_12_abcdef0123456789abcd';
const context = {
  owner: { id: 12, name: '../Student/Name', email: 'learner@example.test' },
  exam: { mode: 'full', title: 'A mock', blueprintCode: 'apex-mock-cbbe3c77-f04a-4988-95f7-d61d3234ee52' },
  attemptId: 25,
  ordinal: 0,
  question: { id: 86, title: 'Reading a paragraph', skill: 'speaking', taskSlug: 'read-aloud' },
};

test('mock recording paths distinguish users, tests and repeated attempts', () => {
  const filename = mockRecordingPath(context, key, 'wav');
  assert.ok(filename.startsWith(`MockTESTs-Preperation/Full Mock Tests/Student_Name_learner@example.test_${accountNumberFor(context.owner)}/A_mock_`));
  assert.match(filename, /\/Attempt_25\/Speaking and Writing\/Read_Aloud\/Reading_a_paragraph_86_read-aloud_Q1__/);
  assert.ok(isAccountMockRecordingPath(filename, key));
  assert.notEqual(mockRecordingPath({ ...context, attemptId: 26 }, key, 'wav'), filename);
  assert.notEqual(mockRecordingPath({
    ...context, exam: { ...context.exam, blueprintCode: 'apex-mock-cbbe3c77-f04a-4988-95f7-d61d3234ee53' },
  }, key, 'wav'), filename);
  assert.equal(mockRecordingPath({ ...context, owner: { ...context.owner, id: 13 } }, key, 'wav'), null);
  assert.ok(!isMockRecordingPath(filename.replace('/Read_Aloud/', '/../'), key));
  assert.ok(!isMockRecordingPath(filename, 'voice_12_abcdef0123456789abce'));
  assert.equal(mockRecordingKey('https://other.example/api/media/voice/' + key), null);
});

test('old mock folders and filenames migrate to the same account after a profile transfer', () => {
  const path = mockRecordingPath(context, key, 'wav');
  const legacy = path.replace(`_${accountNumberFor(context.owner)}/`, '_12/').replace('__recording_abcdef0123456789abcd', `__${key}`);
  assert.ok(isMockRecordingPath(legacy, key));
  assert.ok(!isAccountMockRecordingPath(legacy, key));
  assert.equal(updateMockRecordingPath(legacy, key, { ...context.owner, id: 99, accountNumberKey: 12 }), path);
});
