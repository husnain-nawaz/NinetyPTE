export function recordRecoveryDecision(connection, resetId, actorId, action, reason) {
  return connection.query(`INSERT INTO learning_recovery_decisions (reset_id, actor_id, action, reason)
    VALUES (?, ?, ?, ?)`, [resetId, actorId, action, reason]);
}
