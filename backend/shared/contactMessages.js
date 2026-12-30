export const CONTACT_CATEGORIES = [
  'PTE Academic Support',
  'PTE Core Support',
  'PTE Voucher Support',
  'Mock Test & AI Scoring',
  'Account & Billing',
  'Other Inquiries',
];

export const CONTACT_STATUSES = {
  new: 'New',
  replied: 'Replied',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};

export const CONTACT_LIMITS = { name: 120, email: 190, phone: 40, subject: 200, message: 6000, note: 3000 };

export function contactReference(id) {
  return `CU-${id}`;
}
