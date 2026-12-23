import { getDataSource } from '../../config/database.js';
import { scalarFields } from '../../database/parameters.js';
import { serializeJsonParam } from '../../shared/jsonUtils.js';

export async function createPaymentOrder(userId, payload) {
  const source = await getDataSource('billing');
  const res = await source.createQueryBuilder().insert().into('payment_transactions')
    .values(scalarFields({
      user_id: userId,
      plan_code: payload.planCode || 'plan_30d',
      provider: payload.provider || 'local',
      provider_ref: payload.providerRef || null,
      amount: Number(payload.amount) || 0,
      currency: payload.currency || 'PKR',
      status: 'pending',
      metadata_json: serializeJsonParam(payload.metadata, {}),
    }))
    .updateEntity(false).execute();
  return { transactionId: res.raw.insertId };
}
