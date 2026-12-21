import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { closeDatabasePool } from '../config/database.js';
import { MEDIA_STORAGE_ROOT } from '../modules/media/voiceStorage.service.js';
import {
  prepareQuestionMediaLayout,
  removePreviousQuestionMediaPaths,
  switchQuestionMediaLayout,
  verifyQuestionMediaLayout,
} from '../modules/media/questionMediaLayout.js';

const { values } = parseArgs({
  options: { help: { type: 'boolean' }, mode: { type: 'string' }, owner: { type: 'string' }, journal: { type: 'string' }, expect: { type: 'string' } },
});

if (values.help) {
  console.log('Usage: node backend/scripts/organize-question-media.mjs --owner ID [--mode MODE] [--expect N] [--journal FILE]');
  console.log('Modes: plan (database only), dry-run (verify current bytes), apply, verify, finish, rollback.');
  console.log('Supply a private journal path for apply, verify, finish, or rollback. Set MEDIA_STORAGE_DIR to the live storage root.');
} else {
  const mode = values.mode || 'dry-run';
  const ownerId = Number(values.owner);
  const expected = values.expect == null ? undefined : Number(values.expect);
  if (!/^\d+$/.test(values.owner || '') || !Number.isSafeInteger(ownerId) || ownerId < 1) {
    throw new Error('Provide the exact positive media library owner ID.');
  }
  if (expected !== undefined && (!/^\d+$/.test(values.expect) || !Number.isSafeInteger(expected))) {
    throw new Error('Expected file count must be a non-negative integer.');
  }
  const newPlan = ['plan', 'dry-run', 'apply'].includes(mode);
  if (!newPlan && !['verify', 'finish', 'rollback'].includes(mode)) throw new Error('Unknown storage operation.');
  if (!['plan', 'dry-run'].includes(mode) && !values.journal) throw new Error('Provide a private migration journal path.');

  try {
    const plan = newPlan ? await prepareQuestionMediaLayout(ownerId) : JSON.parse(await readFile(values.journal, 'utf8'));
    if (plan.ownerId !== ownerId) throw new Error('The journal belongs to a different media library.');
    if (expected !== undefined && plan.files.length !== expected) throw new Error(`Expected ${expected} eligible files; found ${plan.files.length}.`);
    const report = {
      mode, storageRoot: MEDIA_STORAGE_ROOT, questionsByTrack: plan.questionsByTrack,
      libraryFiles: plan.libraryFiles, eligible: plan.files.length, alreadyOrganized: plan.files.filter(({ from, to }) => from === to).length,
      sharedAcrossModules: plan.sharedAcrossModules, skipped: plan.skipped, scopes: plan.scopes,
    };
    if (mode === 'dry-run' || mode === 'verify') {
      await verifyQuestionMediaLayout(plan, MEDIA_STORAGE_ROOT, mode === 'verify');
      report.bytesVerified = plan.files.length;
    } else if (mode === 'apply' || mode === 'rollback') {
      const beforeSwitch = mode === 'apply' ? () => writeFile(values.journal, `${JSON.stringify(plan, null, 2)}\n`, { flag: 'wx', mode: 0o600 }) : undefined;
      report.pathsUpdated = await switchQuestionMediaLayout(plan, MEDIA_STORAGE_ROOT, mode === 'apply', { beforeSwitch });
      await verifyQuestionMediaLayout(plan, MEDIA_STORAGE_ROOT, mode === 'apply');
      if (mode === 'rollback') report.stagedAliasesRemoved = await removePreviousQuestionMediaPaths(plan, MEDIA_STORAGE_ROOT, false);
      report.bytesVerified = plan.files.length;
    } else if (mode === 'finish') {
      report.oldAliasesRemoved = await removePreviousQuestionMediaPaths(plan, MEDIA_STORAGE_ROOT);
      report.bytesVerified = plan.files.length;
    }
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await closeDatabasePool();
  }
}
