import { CheckCircle2, Mail, Phone, Send, X } from 'lucide-react';
import JobSocialLinks from './JobSocialLinks';
import { formatJobPosted, jobApplicationMailto } from './pteJobs.js';

export default function PublicJobDetails({ job, onClose, onApply, getContactProps, preview = false }) {
  function contact(href) {
    return preview ? {} : getContactProps?.(href) ?? { href };
  }
  return (
    <div className="space-y-6 text-slate-800 [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="min-w-0 space-y-1">
          {job.type && <div className="inline-flex items-center gap-2 rounded-full border border-cyan-100 bg-cyan-50 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-[#007e85]">{job.type}</div>}
          <h2 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">{job.title || 'Job title'}</h2>
          <div className="text-xs font-bold text-slate-700 sm:text-sm">
            {job.company}{job.company && job.location ? ' • ' : ''}<span className="font-normal text-slate-500">{job.location}</span>
          </div>
        </div>
        {onClose && <button type="button" onClick={onClose} className="shrink-0 p-1 text-slate-400 transition hover:text-slate-800" aria-label="Close preview">
          <X aria-hidden="true" className="size-5" />
        </button>}
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ['Compensation', job.salary || 'Not specified'],
          ['Experience', job.experience || 'Not specified'],
          ['Posted', formatJobPosted(job.postedDaysAgo)],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-2xl border border-slate-100 bg-slate-50 p-3">
            <dt className="text-[10px] font-black uppercase text-slate-400">{label}</dt>
            <dd className="mt-0.5 text-xs font-black text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>

      {job.description && <div className="space-y-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">Role Overview</h3>
        <p className="text-xs leading-relaxed whitespace-pre-line text-slate-600 sm:text-sm">{job.description}</p>
      </div>}

      {[
        ['Key Responsibilities', job.responsibilities, 'text-[#007e85]'],
        ['Candidate Requirements', job.requirements, 'text-emerald-500'],
      ].filter(([, items]) => items?.length).map(([label, items, iconColor]) => (
        <div key={label} className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">{label}</h3>
          <ul className="space-y-1.5 text-xs font-normal text-slate-600">
            {items.map((item, index) => (
              <li key={index} className="flex items-start gap-2">
                <CheckCircle2 aria-hidden="true" className={`size-3.5 shrink-0 ${iconColor}`} /><span className="min-w-0">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {(job.email || job.phone) && <div className="space-y-2 rounded-2xl border border-cyan-100 bg-cyan-50/50 p-4">
        <div className="text-xs font-black text-slate-900">Direct Recruiter Contact</div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700">
          {job.email && <div className="flex min-w-0 items-center gap-1.5">
            <Mail aria-hidden="true" className="size-3.5 shrink-0 text-cyan-600" />
            <a {...contact(jobApplicationMailto(job))} className="min-w-0 text-cyan-700 hover:underline">{job.email}</a>
          </div>}
          {job.phone && <div className="flex items-center gap-1.5">
            <Phone aria-hidden="true" className="size-3.5 shrink-0 text-cyan-600" />
            <a {...contact(`tel:${job.phone}`)} className="text-cyan-700 hover:underline">{job.phone}</a>
          </div>}
        </div>
      </div>}
      <JobSocialLinks job={job} preview={preview} getContactProps={getContactProps} />

      <div className="flex flex-wrap items-center gap-3 pt-2">
        {(onApply || preview) && <button type="button" onClick={onApply} disabled={preview} className="flex items-center gap-1.5 rounded-full bg-[#00c2cb] px-8 py-3 text-xs font-extrabold text-white shadow-md transition enabled:cursor-pointer enabled:hover:bg-[#00a8b5] enabled:active:scale-95 sm:text-sm">
          <Send aria-hidden="true" className="size-3.5" /><span>Apply for this Job</span>
        </button>}
        {job.email && <a {...contact(jobApplicationMailto(job, `Application for ${job.title} position on NinetyPTE`))} className="rounded-full bg-slate-900 px-6 py-3 text-xs font-extrabold text-white shadow-2xs transition hover:bg-slate-800 sm:text-sm">
          Email Directly
        </a>}
      </div>
    </div>
  );
}
