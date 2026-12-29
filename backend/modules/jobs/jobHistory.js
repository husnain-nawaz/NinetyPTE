import { In } from 'typeorm';
import { getDataSource } from '../../config/database.js';
import { accountNumberFor } from '../../shared/accountNumber.js';
import { User } from '../auth/user.entity.js';

export const JOB_REASON_SEPARATOR = '\n\nReason from the recruitment team\n';
const pageSize = 20;

export async function loadJobActors(ids) {
  const actorIds = [...new Set(ids.map(Number))].filter((id) => id > 0);
  if (!actorIds.length) return new Map();
  const source = await getDataSource('auth');
  const accounts = await source.getRepository(User).find({ where: { id: In(actorIds) }, select: { id: true, name: true, accountNumberKey: true } });
  return new Map(accounts.map(account => [account.id, { name: account.name, accountNumber: accountNumberFor(account) }]));
}

export function recordJobHistory(manager, jobId, notice, { editorId, editorName, reason } = {}, createdAt = new Date()) {
  return manager.getRepository('job_listing_history').insert({
    job_id: jobId, actor_id: editorId ?? 0, actor_name: editorName || null,
    title: notice.title, message: notice.message, reason: reason || null, created_at: createdAt,
  });
}

export async function readJobHistory(source, jobId, page, noticeTitles) {
  // Older changes are recoverable from applicant notices. Group the copies sent to each student.
  const rows = await source.query(`
    SELECT * FROM (
      SELECT id, 0 AS legacy, actor_id AS actorId, actor_name AS actorName, title, message, reason, created_at AS createdAt
      FROM job_listing_history WHERE job_id = ?
      UNION ALL
      SELECT MIN(notice.id), 1, notice.updated_by, NULL, notice.notice_title, notice.comment, NULL, notice.created_at
      FROM job_application_updates notice
      WHERE notice.job_id = ? AND notice.notice_title IN (?)
        AND NOT EXISTS (
          SELECT 1 FROM job_listing_history history
          WHERE history.job_id = notice.job_id AND history.created_at = notice.created_at
            AND history.actor_id = notice.updated_by AND history.title = notice.notice_title
            AND IF(history.reason IS NULL, history.message, CONCAT(history.message, ?, history.reason)) = notice.comment
        )
      GROUP BY notice.updated_by, notice.notice_title, notice.comment, notice.created_at
    ) events
    ORDER BY createdAt DESC, legacy ASC, id DESC
    LIMIT ? OFFSET ?
  `, [jobId, jobId, noticeTitles, JOB_REASON_SEPARATOR, pageSize + 1, (page - 1) * pageSize]);
  const entries = rows.slice(0, pageSize);
  const actors = await loadJobActors(entries.map(({ actorId }) => actorId));
  return {
    hasMore: rows.length > pageSize,
    items: entries.map(({ id, legacy, actorId, actorName, title, message, reason, createdAt }) => {
      if (legacy) {
        const separator = message.indexOf(JOB_REASON_SEPARATOR);
        if (separator >= 0) {
          reason = message.slice(separator + JOB_REASON_SEPARATOR.length);
          message = message.slice(0, separator);
        }
      }
      const actor = actors.get(Number(actorId));
      return { id: `${legacy}-${id}`, actorId, actorName: actorName || actor?.name || null,
        actorAccountNumber: actor?.accountNumber ?? null, title, message, reason, createdAt };
    }),
  };
}
