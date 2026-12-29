import app from './app.js';
import { closeDatabasePool } from './config/database.js';
import { env } from './config/env.js';
import { initializeDatabase } from './database/initDatabase.js';
import { startJobResumeWorker, stopJobResumeWorker } from './modules/jobs/jobResumes.js';
import { closeQuestionBankUpdateStreams } from './modules/question-bank/questionBankUpdates.js';
import { startLearningDataWorker, stopLearningDataWorker } from './modules/learning-data/learningDataReset.js';
import { startPracticeRecordingMigration, stopPracticeRecordingMigration } from './modules/media/migratePracticeRecordings.js';

let serverInstance = null;

async function startServer() {
  if (env.nodeEnv === 'production' && !env.hasJwtSecret) {
    console.warn('[NinetyPTE Auth] Set a random JWT_SECRET of at least 32 characters to keep sessions valid across restarts.');
  }
  // Always bind HTTP server first so web hosts (Hostinger/Passenger/LiteSpeed) do not return 503 if MySQL credentials are still being configured.
  serverInstance = app.listen(env.port, () => {
    console.log(`[NinetyPTE API] Server listening at http://localhost:${env.port}`);
  });
  startPracticeRecordingMigration();

  try {
    const dbInfo = await initializeDatabase();
    console.log(
      `[NinetyPTE DB] Connected to MySQL (${dbInfo.databaseName}, v${dbInfo.mysqlVersion}) at ${env.db.host}:${env.db.port}`
    );
  } catch (err) {
    console.error(
      `[NinetyPTE DB] MySQL not connected yet (${err.message}). Server stays online; verify DB_HOST/DB_USER/DB_PASSWORD/DB_NAME env vars.`
    );
  }
  startJobResumeWorker();
  startLearningDataWorker();
}

async function shutdown(signal) {
  console.log(`[NinetyPTE API] Received ${signal}, shutting down cleanly...`);
  closeQuestionBankUpdateStreams();
  stopJobResumeWorker();
  if (serverInstance) {
    await new Promise((resolve) => serverInstance.close(resolve));
  }
  await stopLearningDataWorker();
  await stopPracticeRecordingMigration();
  await closeDatabasePool();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
