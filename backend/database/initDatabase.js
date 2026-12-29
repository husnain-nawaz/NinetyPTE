import { verifyDatabaseConnection } from '../config/database.js';
import { ensureAiEvaluationTables } from '../modules/ai-evaluation/aiEvaluation.model.js';
import { ensureStatsTables } from '../modules/analytics/analytics.model.js';
import { ensureUsersTable } from '../modules/auth/auth.model.js';
import { ensureBillingTables } from '../modules/billing/billing.model.js';
import { ensureCmsTables } from '../modules/cms/cms.model.js';
import { ensureJobTables } from '../modules/jobs/jobs.model.js';
import { ensureLogTables } from '../modules/logs/logs.model.js';
import { ensureMediaTables } from '../modules/media/media.model.js';
import { migratePracticeRecordings } from '../modules/media/migratePracticeRecordings.js';
import { ensureMockPreparationFolders, removeEmptyLegacyImageFolder } from '../modules/media/voiceStorage.service.js';
import { ensureMockTestTables } from '../modules/mock-tests/mockTests.model.js';
import { catalogSource } from '../modules/mock-tests/mockTestDrafts.model.js';
import { ensureNotificationTables } from '../modules/notifications/notifications.model.js';
import { ensurePracticeTables } from '../modules/practice/practice.model.js';
import { ensurePromoTables } from '../modules/promo/promo.model.js';
import { ensureQuestionBankTables } from '../modules/question-bank/questionBank.model.js';
import { ensureDashboardRoleTables } from '../modules/roles/roles.model.js';
import { ensureSupportTables } from '../modules/support/supportAccess.js';
import { ensureUiControlsTable } from '../modules/ui-control/uiControl.model.js';

let initPromise = null;

/**
 * Runs idempotent schema initialization across all 15 feature databases sequentially on server startup.
 */
export async function initializeDatabase({ force = false } = {}) {
  if (initPromise && !force) {
    return initPromise;
  }

  initPromise = (async () => {
    const dbInfo = await verifyDatabaseConnection('auth');

    const initializers = [
      ['auth', ensureUsersTable],
      ['dashboard roles', ensureDashboardRoleTables],
      ['support workspace', ensureSupportTables],
      ['admin', ensureUiControlsTable],
      ['mock catalog', catalogSource],
      ['mock attempts', ensureMockTestTables],
      ['qAcad+qCore', ensureQuestionBankTables],
      ['practice', ensurePracticeTables],
      ['aiEval', ensureAiEvaluationTables],
      ['stats', ensureStatsTables],
      ['cms', ensureCmsTables],
      ['job board', ensureJobTables],
      ['media', ensureMediaTables],
      ['legacy image folder', removeEmptyLegacyImageFolder],
      ['mock recording folders', ensureMockPreparationFolders],
      ['practice recording folders', migratePracticeRecordings],
      ['billing', ensureBillingTables],
      ['promo', ensurePromoTables],
      ['notify', ensureNotificationTables],
      ['logs', ensureLogTables],
    ];

    for (const [label, fn] of initializers) {
      try {
        await fn();
      } catch (err) {
        console.error(`[NinetyPTE DB] Schema init failed for "${label}": ${err.message}`);
      }
    }

    return dbInfo;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}
