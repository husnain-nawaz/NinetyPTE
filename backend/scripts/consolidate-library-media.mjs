import { parseArgs } from 'node:util';
import { closeDatabasePool } from '../config/database.js';
import { listLibraryMediaPairKeys } from '../modules/media/media.model.js';
import { consolidateLibraryMediaPair, MEDIA_STORAGE_ROOT } from '../modules/media/voiceStorage.service.js';

const { values } = parseArgs({
  options: {
    apply: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    limit: { type: 'string' },
    help: { type: 'boolean' },
  },
});

if (values.help) {
  console.log('Usage: node backend/scripts/consolidate-library-media.mjs [--dry-run | --apply] [--limit N]');
  console.log('Dry run is the default. Run on the media storage host to check or consolidate existing copies.');
  console.log('Both URLs, access rules, media records, and question references are retained.');
} else {
  if (values.apply && values['dry-run']) throw new Error('Choose one mode.');
  const limit = values.limit === undefined ? Infinity : Number(values.limit);
  if (values.limit !== undefined && (!/^\d+$/.test(values.limit) || !Number.isSafeInteger(limit) || limit < 1)) {
    throw new Error('Limit must be a positive whole number.');
  }

  const report = {
    mode: values.apply ? 'apply' : 'dry-run',
    storageRoot: MEDIA_STORAGE_ROOT,
    checked: 0,
    statuses: {},
    bytes: 0,
  };
  let afterId = 0;
  try {
    while (report.checked < limit) {
      const pairs = await listLibraryMediaPairKeys(afterId, Math.min(100, limit - report.checked));
      if (!pairs.length) break;
      for (const { id, assetKey } of pairs) {
        afterId = id;
        report.checked += 1;
        try {
          const { status, bytes = 0 } = await consolidateLibraryMediaPair(assetKey, { apply: values.apply });
          report.statuses[status] = (report.statuses[status] || 0) + 1;
          report.bytes += bytes;
        } catch (error) {
          report.statuses.errors = (report.statuses.errors || 0) + 1;
          console.error(`Could not verify media record ${id}: ${error.code || error.message}`);
        }
      }
    }
    console.log(JSON.stringify(report, null, 2));
    if (report.statuses.errors) process.exitCode = 1;
  } finally {
    await closeDatabasePool();
  }
}
