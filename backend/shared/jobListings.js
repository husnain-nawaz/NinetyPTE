export const JOB_TYPES = ['Remote Work', 'Full Time', 'Part Time', 'Contract'];
export const JOB_LISTING_LIFETIME_DAYS = 30;
export const JOB_APPLICATION_LIMIT = 200;
export const JOB_APPLICATION_LIMIT_CODE = 'APPLICATION_LIMIT_REACHED';
export const JOB_APPLICATION_BIN = Object.freeze({ appliedUsers: 'applied_users', fileManager: 'file_manager' });
export const JOB_LISTING_STATUS_LABELS = Object.freeze({
  active: 'Active', inactive: 'Inactive', trashed: 'In Recycle Bin', deleted: 'Deleted',
});

export const JOB_RECRUITMENT_STAGES = Object.freeze({
  applied: 'Applied',
  in_review: 'Under review',
  shortlisted: 'Shortlisted',
  interview_invited: 'Interview invited',
  interviewed: 'Interview completed',
  offer_sent: 'Offer sent',
  hired: 'Hired',
  rejected: 'Rejected',
});
export const JOB_RECRUITMENT_COMMENT_LIMIT = 1000;
const recruitmentStages = Object.keys(JOB_RECRUITMENT_STAGES);

export function canChangeJobRecruitmentStage(current, next) {
  if (!Object.hasOwn(JOB_RECRUITMENT_STAGES, current) || !Object.hasOwn(JOB_RECRUITMENT_STAGES, next)) return false;
  if (current === next) return true;
  if (current === 'hired' || current === 'rejected') return false;
  return recruitmentStages.indexOf(next) > recruitmentStages.indexOf(current);
}

export const JOB_SOCIAL_FIELDS = [
  { name: 'whatsappUrl', label: 'WhatsApp', hosts: ['whatsapp.com', 'wa.me'] },
  { name: 'linkedinUrl', label: 'LinkedIn', hosts: ['linkedin.com'] },
  { name: 'facebookUrl', label: 'Facebook', hosts: ['facebook.com', 'fb.me', 'messenger.com', 'm.me'] },
  { name: 'instagramUrl', label: 'Instagram', hosts: ['instagram.com'] },
  { name: 'xUrl', label: 'X', hosts: ['x.com', 'twitter.com'] },
].map((field) => ({ ...field, type: 'url', maxLength: 512 }));

export const JOB_RESUME_MAX_MB = 5;
export const JOB_RESUME_LIMIT = JOB_RESUME_MAX_MB * 1024 * 1024;
export const JOB_RESUME_EXTENSIONS = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
};
export const JOB_RESUME_FORMATS = 'PDF, JPG, JPEG, JFIF, PNG, WebP, GIF, AVIF, or BMP';
export const JOB_RESUME_DIRECTORY = 'jobs';
export const JOB_RESUME_FOLDER = `/media-storage/${JOB_RESUME_DIRECTORY}`;
export const JOB_APPLICATION_EXPERIENCE = ['Less than 1 year', '1-3 years', '3-5 years', '5+ years'];
export const JOB_APPLICATION_SCORES = ['Overall 90', 'Overall 85+', 'Overall 79+', 'Overall 65+'];

const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const countryCodes = new Map([['uk', 'GB'], ['usa', 'US'], ['uae', 'AE']]);
for (const first of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  for (const second of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const code = first + second;
    if (code === 'ZZ') continue;
    const name = regions.of(code);
    if (name) countryCodes.set(name.toLowerCase(), code);
  }
}

export function getJobResumeExtension(mimeType, extension) {
  if (typeof extension === 'string' && JOB_RESUME_EXTENSIONS[extension.toLowerCase()] === mimeType) return extension;
  return Object.keys(JOB_RESUME_EXTENSIONS).find((key) => JOB_RESUME_EXTENSIONS[key] === mimeType);
}

export function normalizeJobCountry(value) {
  if (typeof value !== 'string') return '';
  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== 'ZZ' && regions.of(code) ? code : '';
}

export function isRemoteJob(job) {
  return job.type === 'Remote Work' || /^remote(?: work)?$/i.test(job.location?.trim() ?? '');
}

export function getJobLocationCountry(job) {
  const location = job.location?.split(',').at(-1)?.trim() ?? '';
  return normalizeJobCountry(job.countryCode) || countryCodes.get(location.toLowerCase()) || '';
}

export function getJobCountry(job) {
  return isRemoteJob(job) ? '' : getJobLocationCountry(job);
}

export function isJobUuid(value) {
  return typeof value === 'string' && /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(value);
}

export const JOB_FIELDS = [
  { name: 'title', label: 'Job title', maxLength: 180, required: true },
  { name: 'company', label: 'Company', maxLength: 160, required: true },
  { name: 'location', label: 'Location', maxLength: 140, required: true },
  { name: 'type', label: 'Job type', maxLength: 20, required: true, options: JOB_TYPES },
  { name: 'email', label: 'Recruiter email', maxLength: 254, required: true, type: 'email' },
  { name: 'phone', label: 'Recruiter phone', maxLength: 40, type: 'tel' },
  { name: 'salary', label: 'Compensation', maxLength: 160 },
  { name: 'experience', label: 'Experience', maxLength: 160 },
  { name: 'description', label: 'Job description', maxLength: 6000, required: true, rows: 5 },
  { name: 'responsibilities', label: 'Responsibilities', maxLength: 3000, rows: 3, list: true },
  { name: 'requirements', label: 'Requirements', maxLength: 3000, rows: 3, list: true },
];

export function normalizeJobListing(input) {
  const job = {};
  for (const { name, label, maxLength, required, options, list, hosts } of [...JOB_FIELDS, ...JOB_SOCIAL_FIELDS]) {
    const raw = input?.[name];
    if (raw != null && typeof raw !== 'string') return { error: `Enter a valid value for ${label.toLowerCase()}.` };
    const value = raw?.trim() ?? '';
    if (required && !value) return { error: `${label} is required.` };
    if (value.length > maxLength) return { error: `${label} must be ${maxLength} characters or fewer.` };
    if (options && !options.includes(value)) return { error: `Choose a valid ${label.toLowerCase()}.` };
    if (hosts) {
      if (!value) continue;
      const url = URL.canParse(value) ? new URL(value) : null;
      if (url?.protocol !== 'https:' || url.username || url.password || url.port ||
          !hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) {
        return { error: `Enter a valid HTTPS link for ${label}.` };
      }
    }
    job[name] = list ? value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean) : value;
  }
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(job.email)) {
    return { error: 'Enter a valid recruiter email address.' };
  }
  if (job.phone && (!/^[+\d(). -]+$/.test(job.phone) || !/\d/.test(job.phone))) {
    return { error: 'Enter a valid recruiter phone number.' };
  }
  if (!isRemoteJob(job)) {
    const countryCode = getJobCountry({ ...job, countryCode: input?.countryCode });
    if (!countryCode) return { error: 'Choose the country for this on-site job.' };
    job.countryCode = countryCode;
  }
  return { job };
}

export function normalizeJobApplication(input) {
  const { name, phone, resumeIds, experience = '', pteScore = '', notes = '' } = input ?? {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 || /[\u0000-\u001f\u007f]/u.test(name)) {
    return { error: 'Enter your full name.' };
  }
  if (typeof phone !== 'string' || phone.trim().length > 40 || !/^[+\d(). -]+$/.test(phone.trim()) || !/\d/.test(phone)) {
    return { error: 'Enter a valid contact phone number.' };
  }
  if (!Array.isArray(resumeIds) || resumeIds.length !== 1 || !isJobUuid(resumeIds[0])) {
    return { error: 'Upload exactly one CV file before submitting.' };
  }
  if (experience !== '' && !JOB_APPLICATION_EXPERIENCE.includes(experience)) return { error: 'Choose a valid experience range.' };
  if (pteScore !== '' && !JOB_APPLICATION_SCORES.includes(pteScore)) return { error: 'Choose a valid PTE score band.' };
  if (typeof notes !== 'string' || notes.trim().length > 3000) return { error: 'Keep the cover note to 3000 characters or fewer.' };
  return { application: { name: name.trim(), phone: phone.trim(), resumeIds, experience, pteScore, notes: notes.trim() } };
}
