export function recordRecoveryDecision(connection, resetId, actorId, action, reason) {
  return connection.query(`INSERT INTO learning_recovery_decisions (reset_id, actor_id, action, reason, created_at)
    VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))`, [resetId, actorId, action, reason]);
}

const phrases = { approved: 'was completed', declined: 'was declined', reopened: 'was reopened for review' };

export function lockRecoverySupportCase(connection, resetId) {
  return connection.query(`SELECT id FROM support_cases
    WHERE id = (SELECT case_id FROM learning_recovery_referrals WHERE reset_id = ?) FOR UPDATE`, [resetId]);
}

export async function publishRecoveryOutcome(connection, resetId, action) {
  const [outcome] = await connection.query(`SELECT r.kind, c.id AS caseId, d.actor_id AS actorId, d.reason
    FROM learning_recovery_referrals q JOIN learning_data_resets r ON r.id = q.reset_id
    JOIN support_cases c ON c.id = q.case_id AND c.retention_state = 'active'
    JOIN learning_recovery_decisions d ON d.reset_id = r.id AND d.action = ?
    WHERE r.id = ? ORDER BY d.id DESC LIMIT 1 FOR UPDATE`, [action, resetId]);
  if (!outcome) return;
  const type = outcome.kind === 'profile' ? 'Profile' : 'Learning history';
  const body = `${type} recovery ${phrases[action]}.\nReviewer comment: ${outcome.reason}`;
  await connection.query(`INSERT INTO support_case_events (case_id, author_id, kind, body, activity_class, created_at)
    VALUES (?, ?, 'note', ?, 'administrative', UTC_TIMESTAMP(3))`, [outcome.caseId, outcome.actorId, body]);
  await connection.query(`UPDATE support_cases SET version = version + 1, updated_at = UTC_TIMESTAMP(3) WHERE id = ?`, [outcome.caseId]);
}
