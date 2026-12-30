import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { asyncHandler, sendError, sendSuccess } from '../../shared/apiResponse.js';
import { CONTACT_CATEGORIES, CONTACT_LIMITS, CONTACT_STATUSES } from '../../shared/contactMessages.js';
import { readRequestNetwork } from '../../shared/requestNetwork.js';
import { requireDashboardPermission } from '../auth/auth.middleware.js';
import { changeContactMessage, createContactMessage, getContactMessage, listContactMessages } from './contactMessages.model.js';

const limitSubmissions = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  keyGenerator: (req) => ipKeyGenerator(readRequestNetwork(req).clientIp ?? req.socket?.remoteAddress ?? 'unknown'),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many submissions. Please wait a few minutes and try again.' },
});

function readText(input, limit, label, required = false) {
  const value = input == null ? '' : typeof input === 'string' ? input.trim() : null;
  if (value === null || value.length > limit || (required && !value)) {
    const message = required ? `Enter ${label} up to ${limit} characters.` : `Keep ${label} to ${limit} characters or fewer.`;
    throw Object.assign(new Error(message), { statusCode: 400 });
  }
  return value;
}

export const submitContactMessage = [limitSubmissions, asyncHandler(async (req, res) => {
  const { name, email, phone, category, subject, message, submissionKey } = req.body ?? {};
  const fields = {
    name: readText(name, CONTACT_LIMITS.name, 'your name', true),
    email: readText(email, CONTACT_LIMITS.email, 'your email', true),
    phone: readText(phone, CONTACT_LIMITS.phone, 'your phone number') || null,
    category: readText(category, 80, 'the category') || null,
    subject: readText(subject, CONTACT_LIMITS.subject, 'the subject'),
    message: readText(message, CONTACT_LIMITS.message, 'a message', true),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) return sendError(res, 'Enter a valid email address.');
  if (fields.category && !CONTACT_CATEGORIES.includes(fields.category)) return sendError(res, 'Choose a valid contact category.');
  if (submissionKey != null && (typeof submissionKey !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionKey))) {
    return sendError(res, 'Refresh the form and try again.');
  }
  fields.subject = fields.subject.replace(/[\r\n]+/g, ' ') || fields.category || 'Website Inquiry';
  const created = await createContactMessage(fields, submissionKey ?? null);
  return sendSuccess(res, created, 'Your message has been received.', 201);
})];

export const contactInboxRouter = Router();
contactInboxRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

const allowInbox = requireDashboardPermission('contact-us');
const allowPurge = requireDashboardPermission('contact-us.purge');

contactInboxRouter.get('/', allowInbox, asyncHandler(async (req, res) => {
  const { box = 'inbox', status = '', category = '', search, sort, page, pageSize } = req.query;
  if (!['inbox', 'trash'].includes(box)) return sendError(res, 'Choose a valid mailbox.');
  if (typeof status !== 'string' || (status && !Object.hasOwn(CONTACT_STATUSES, status))) return sendError(res, 'Choose a valid status.');
  if (category && !['uncategorized', ...CONTACT_CATEGORIES].includes(category)) return sendError(res, 'Choose a valid category.');
  const parsedPage = Number(page);
  return sendSuccess(res, await listContactMessages({
    box, status, category, search: typeof search === 'string' ? search.trim().slice(0, 120) : '',
    oldest: sort === 'oldest',
    page: Number.isInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 1_000_000) : 1,
    pageSize: [10, 20, 50].find((size) => size === Number(pageSize)) ?? 20,
  }));
}));

function readId(value) {
  const id = Number(value);
  return /^\d+$/.test(value) && id > 0 && id <= 4_294_967_295 ? id : null;
}

contactInboxRouter.get('/:id', allowInbox, asyncHandler(async (req, res) => {
  const id = readId(req.params.id);
  const record = id && await getContactMessage(id);
  return record ? sendSuccess(res, record) : sendError(res, 'Message not found.', 404);
}));

function handleChange(action) {
  return asyncHandler(async (req, res) => {
    const id = readId(req.params.id);
    if (!id) return sendError(res, 'Message not found.', 404);
    const { revision, status, note } = req.body ?? {};
    if (!Number.isInteger(revision) || revision < 1) return sendError(res, 'Reload the message before making changes.');
    if (action === 'update' && (typeof status !== 'string' || !Object.hasOwn(CONTACT_STATUSES, status))) {
      return sendError(res, 'Choose a valid status.');
    }
    const result = await changeContactMessage(id, {
      action, revision, status, note: action === 'update' ? readText(note, CONTACT_LIMITS.note, 'the internal note') : '',
      actor: String(req.user.name || 'ApexPanel staff').slice(0, 120),
    });
    if (result.missing) return sendError(res, 'Message not found.', 404);
    if (result.conflict) return sendError(res, 'This message changed. Reload it to see the latest version.', 409);
    return sendSuccess(res, result.record ?? null);
  });
}

contactInboxRouter.patch('/:id', allowInbox, handleChange('update'));
contactInboxRouter.post('/:id/trash', allowInbox, handleChange('trash'));
contactInboxRouter.post('/:id/restore', allowInbox, handleChange('restore'));
contactInboxRouter.delete('/:id', allowPurge, handleChange('purge'));
