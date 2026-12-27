import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';

let ready;

async function ticketSource() {
  ready ??= ensureTables('notify', ['support_tickets']).catch(error => { ready = null; throw error; });
  await ready;
  return getDataSource('notify');
}

export async function findLearningRecoveryTicket(userId, resetId) {
  const source = await ticketSource();
  const [ticket] = await source.query(`SELECT id, status FROM support_tickets
    WHERE user_id = ? AND learning_reset_id = ?`, [userId, resetId]);
  return ticket ?? null;
}

export async function createLearningRecoveryTicket(userId, resetId) {
  const source = await ticketSource();
  await source.query(`INSERT INTO support_tickets (user_id, learning_reset_id, category, subject, description)
    VALUES (?, ?, 'Learning history', 'Learning history recovery request', ?)
    ON DUPLICATE KEY UPDATE id = id`,
  [userId, resetId, `The signed-in student requested recovery for learning history reset #${resetId}. Review the reset deadline and verify the request before restoring.`]);
  return findLearningRecoveryTicket(userId, resetId);
}
