import { getJobLocationCountry, isRemoteJob } from '../../../backend/shared/jobListings.js';
import { countryNames } from '../utils/countryRegions.js';

const PTE_JOBS_PATH = '/pte-jobs';

function locationCountry(job) {
  return getJobLocationCountry(job) || (/(?:^|,)\s*us\s*$/i.test(job.location ?? '') ? 'US' : '');
}

export function getJobLocationOptions(jobs) {
  const locations = new Map();
  for (const job of jobs) {
    const country = locationCountry(job);
    if (country && !locations.has(country)) locations.set(country, countryNames.of(country));
    if (isRemoteJob(job)) locations.set('remote', 'Remote Work');
  }
  return locations;
}

export function matchesJobLocation(job, location) {
  if (!location) return true;
  return location === 'remote' ? isRemoteJob(job) : locationCountry(job) === location;
}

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
