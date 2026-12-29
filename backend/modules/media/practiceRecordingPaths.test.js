import assert from 'node:assert/strict';
import test from 'node:test';
import { isLegacyPracticeRecordingPath, isPracticeRecordingPath, practiceRecordingPath } from './practiceRecordingPaths.js';

const key = 'voice_12_1234567890abcdefabcd';
const attempt = {
  owner: { id: 12, name: '../Test/Student', email: 'student@example.test' },
  track: 'core', skill: 'speaking', taskSlug: 'read-aloud',
  question: { id: 4294967301, title: 'Sample / question', questionCode: 'RA-5' },
};

test('practice audio uses the owner ID, question ID, track, module, and unique recording key', () => {
  const filename = practiceRecordingPath(attempt, key, 'webm');
  assert.equal(filename, 'USER-Practice/Test_Student_12_student@example.test/Speaking/Read Aloud/Sample_question_core-4294967301_Read_Aloud__' + key + '.webm');
  assert.ok(isPracticeRecordingPath(filename, key));
  assert.ok(!isPracticeRecordingPath(filename.replace('Read Aloud', '..'), key));
  assert.ok(!isPracticeRecordingPath(filename, key.replace('12_', '13_')));
  assert.equal(practiceRecordingPath({ ...attempt, owner: { ...attempt.owner, id: 13 } }, key, 'webm'), null);
  assert.notEqual(practiceRecordingPath({ ...attempt, track: 'academic' }, key, 'webm'), filename);
  assert.notEqual(practiceRecordingPath(attempt, 'voice_12_1234567890abcdefabce', 'webm'), filename);
});

test('practice migration keeps transferred owner IDs and accepts both legacy path layouts', () => {
  const moved = practiceRecordingPath({ ...attempt, owner: { ...attempt.owner, id: 99 }, originalOwnerId: 12 }, key, 'webm');
  assert.ok(moved.includes('Test_Student_99_'));
  assert.ok(isPracticeRecordingPath(moved, key));
  assert.ok(isLegacyPracticeRecordingPath('2026-12/' + key + '.webm', key));
  assert.ok(isLegacyPracticeRecordingPath('voice-attempts/core/speaking/read-aloud/2026-12/' + key + '.webm', key));
  assert.ok(!isLegacyPracticeRecordingPath('../' + key + '.webm', key));
  assert.ok(!isLegacyPracticeRecordingPath(moved, key));
});
