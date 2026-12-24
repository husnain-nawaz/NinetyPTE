import { getDataSource } from '../../config/database.js';
import { ensureTables } from '../../database/schema.js';
import { SupportAgent } from './support.entities.js';

let schemaReady;

export function ensureSupportTables() {
  schemaReady ??= ensureTables('auth', ['support_agents', 'support_cases', 'support_case_collaborators',
    'support_case_events', 'support_daily_totals', 'support_quotas'])
    .catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  return schemaReady;
}

export async function getSupportSource() {
  await ensureSupportTables();
  return getDataSource('auth');
}

export async function isActiveSupportAgent(userId) {
  const source = await getSupportSource();
  return source.getRepository(SupportAgent).existsBy({ userId, active: true });
}
