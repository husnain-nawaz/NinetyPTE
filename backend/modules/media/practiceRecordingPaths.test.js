import assert from 'node:assert/strict';
import test from 'node:test';
import { accountNumberFor } from '../../shared/accountNumber.js';
import { isAccountPracticeRecordingPath, isLegacyPracticeRecordingPath, isPracticeRecordingPath, practiceRecordingPath, updatePracticeRecordingPath } from './practiceRecordingPaths.js';

const key = 'voice_12_1234567890abcdefabcd';
const attempt = {
  owner: { id: 12, name: '../Test/Student', email: 'student@example.test' },
  track: 'core', skill: 'speaking', taskSlug: 'read-aloud',
  question: { id: 4294967301, title: 'Sample / question', questionCode: 'RA-5' },
};

test('practice audio uses the stable account number and keeps the question and recording identities', () => {
  const filename = practiceRecordingPath(attempt, key, 'webm');
  assert.equal(filename, 'USER-Practice/Test_Student_' + accountNumberFor(attempt.owner) +
    '_student@example.test/Speaking/Read Aloud/Sample_question_core-4294967301_Read_Aloud__recording_1234567890abcdefabcd.webm');
  assert.ok(isAccountPracticeRecordingPath(filename, key));
  assert.ok(!isPracticeRecordingPath(filename.replace('Read Aloud', '..'), key));
  assert.ok(!isPracticeRecordingPath(filename, 'voice_12_1234567890abcdefabce'));
  assert.equal(practiceRecordingPath({ ...attempt, owner: { ...attempt.owner, id: 13 } }, key, 'webm'), null);
  assert.notEqual(practiceRecordingPath({ ...attempt, track: 'academic' }, key, 'webm'), filename);
  assert.notEqual(practiceRecordingPath(attempt, 'voice_12_1234567890abcdefabce', 'webm'), filename);
});

test('practice migration preserves the account number across profile replacement and accepts the old layouts', () => {
  const owner = { ...attempt.owner, id: 99, accountNumberKey: 12 };
  const legacy = 'USER-Practice/Test_Student_12_student@example.test/Speaking/Read Aloud/Sample_question_core-4294967301_Read_Aloud__' + key + '.webm';
  const moved = practiceRecordingPath({ ...attempt, owner, originalOwnerId: 12 }, key, 'webm');
  assert.equal(updatePracticeRecordingPath(legacy, key, owner), moved);
  assert.ok(moved.includes(`Test_Student_${accountNumberFor(attempt.owner)}_`));
  assert.ok(isPracticeRecordingPath(legacy, key));
  assert.ok(!isAccountPracticeRecordingPath(legacy, key));
  assert.ok(isPracticeRecordingPath(moved, key));
  assert.ok(isLegacyPracticeRecordingPath('2026-12/' + key + '.webm', key));
  assert.ok(isLegacyPracticeRecordingPath('voice-attempts/core/speaking/read-aloud/2026-12/' + key + '.webm', key));
  assert.ok(!isLegacyPracticeRecordingPath('../' + key + '.webm', key));
  assert.ok(!isLegacyPracticeRecordingPath(moved, key));
});
