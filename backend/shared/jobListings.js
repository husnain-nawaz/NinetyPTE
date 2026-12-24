export const JOB_TYPES = ['Remote Work', 'Full Time', 'Part Time', 'Contract'];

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
  for (const { name, label, maxLength, required, options, list } of JOB_FIELDS) {
    const raw = input?.[name];
    if (raw != null && typeof raw !== 'string') return { error: `Enter a valid value for ${label.toLowerCase()}.` };
    const value = raw?.trim() ?? '';
    if (required && !value) return { error: `${label} is required.` };
    if (value.length > maxLength) return { error: `${label} must be ${maxLength} characters or fewer.` };
    if (options && !options.includes(value)) return { error: `Choose a valid ${label.toLowerCase()}.` };
    job[name] = list ? value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean) : value;
  }
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(job.email)) {
    return { error: 'Enter a valid recruiter email address.' };
  }
  if (job.phone && (!/^[+\d(). -]+$/.test(job.phone) || !/\d/.test(job.phone))) {
    return { error: 'Enter a valid recruiter phone number.' };
  }
  return { job };
}
