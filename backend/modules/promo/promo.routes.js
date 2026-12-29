import { Router } from 'express';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { requireDashboardPermission, requireStudentPortal } from '../auth/auth.middleware.js';
import { parseDirectoryAccountId } from '../auth/auth.model.js';
import { accountKeyFromNumber } from '../../shared/accountNumber.js';
import { findActiveAccountIdByNumber } from '../auth/accountNumbers.model.js';
import { REFERRAL_PLAN_DAYS } from '../../shared/referralRewards.js';
import discountsRouter from '../discounts/discounts.routes.js';
import { ensurePromoTables, readStudentReferral, submitInstituteLead } from './promo.model.js';
import { listReferralAccounts, listReferralInvitees, listReferralPayments, listReferralRewards,
  readReferralAccount, readReferralTotals } from './referralAdmin.model.js';

const promoRouter = Router();

promoRouter.use(discountsRouter);

promoRouter.get(
  '/referrals/me',
  requireStudentPortal,
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    return sendSuccess(res, await readStudentReferral(req.user.id), 'Loaded referral profile');
  })
);

promoRouter.use('/referrals/admin', requireDashboardPermission('referrals'), (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

function readFilters(query) {
  const beforeId = parseDirectoryAccountId(query.beforeId);
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 190).toLowerCase() : '';
  const status = ['none', 'active', 'queued', 'expired'].includes(query.status) ? query.status : '';
  const conversion = ['converted', 'unconverted'].includes(query.conversion) ? query.conversion : '';
  const plan = typeof query.plan === 'string' && Object.hasOwn(REFERRAL_PLAN_DAYS, query.plan) ? query.plan : '';
  return { beforeId, search, accountId: parseDirectoryAccountId(search.replace(/^#/, '')), status, conversion, plan };
}

promoRouter.get('/referrals/admin', asyncHandler(async (req, res) => {
  const filters = readFilters(req.query);
  if (req.query.beforeId !== undefined && !filters.beforeId) return sendError(res, 'Invalid referral page.', 400);
  if (accountKeyFromNumber(filters.search)) {
    filters.accountId = await findActiveAccountIdByNumber(filters.search);
    if (!filters.accountId) return sendSuccess(res, { items: [], nextBeforeId: null });
  }
  return sendSuccess(res, await listReferralAccounts(filters));
}));

promoRouter.get('/referrals/admin/totals', asyncHandler(async (_req, res) => sendSuccess(res, await readReferralTotals())));

for (const [path, load] of [
  ['/referrals/admin/:id', readReferralAccount],
  ['/referrals/admin/:id/invites', listReferralInvitees],
  ['/referrals/admin/:id/payments', listReferralPayments],
  ['/referrals/admin/:id/rewards', listReferralRewards],
]) {
  promoRouter.get(path, asyncHandler(async (req, res) => {
    const reference = req.params.id;
    const internalId = parseDirectoryAccountId(reference);
    const filters = readFilters(req.query);
    if ((!internalId && !accountKeyFromNumber(reference)) || (req.query.beforeId !== undefined && !filters.beforeId)) return sendError(res, 'Invalid account or page.', 400);
    const id = internalId ?? await findActiveAccountIdByNumber(reference);
    if (!id) return sendError(res, 'Account not found.', 404);
    const data = await load(id, filters);
    return data ? sendSuccess(res, data) : sendError(res, 'Account not found.', 404);
  }));
}

promoRouter.post(
  '/institute-leads',
  asyncHandler(async (req, res) => {
    const { instituteName, contactName, email } = req.body || {};
    if (!instituteName || !contactName || !email) {
      return sendError(res, 'instituteName, contactName, and email are required.', 400);
    }
    await ensurePromoTables();
    const lead = await submitInstituteLead(req.body);
    return sendSuccess(res, lead, 'Submitted B2B institute inquiry', 201);
  })
);

export default promoRouter;
