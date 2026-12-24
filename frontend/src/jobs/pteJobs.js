const PTE_JOBS_PATH = '/pte-jobs';

export function publicJobPath(id) {
  return id ? `${PTE_JOBS_PATH}?job=${encodeURIComponent(id)}` : PTE_JOBS_PATH;
}

export function jobApplicationMailto(job, subject) {
  const address = encodeURIComponent(job.email).replace('%40', '@');
  return `mailto:${address}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
}

export function formatJobPosted(days) {
  if (days === 0) return 'Just now';
  if (days === 1) return '1 day ago';
  if (days === 7) return '1 week ago';
  return `${days} days ago`;
}

export { PTE_JOB_LISTINGS } from '../../../backend/shared/publicJobListings.js';
