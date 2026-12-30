import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Send, X } from 'lucide-react';
import { CONTACT_CATEGORIES, CONTACT_LIMITS, contactReference } from '../../../backend/shared/contactMessages.js';

const emptyForm = { name: '', email: '', phone: '', category: CONTACT_CATEGORIES[0], subject: '', message: '' };
const inputClass = 'mt-1.5 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 focus-visible:outline-2 focus-visible:outline-cyan-700 disabled:opacity-70';

export default function ContactSupportForm({ open, onClose }) {
  const [form, setForm] = useState(emptyForm);
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const submissionKey = useRef(null);
  const heading = useRef(null);

  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);

  function update(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    submissionKey.current = null;
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSending(true);
    setError('');
    try {
      if (!submissionKey.current) submissionKey.current = globalThis.crypto?.randomUUID?.();
      const response = await fetch('/api/notifications/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, submissionKey: submissionKey.current }),
        signal: AbortSignal.timeout(20_000),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data?.messageId) {
        setError(payload?.message || 'We couldn’t send your message. Please try again.');
        return;
      }
      setReference(contactReference(payload.data.messageId));
      setForm(emptyForm);
      submissionKey.current = null;
    } catch {
      setError('We couldn’t confirm your submission. Please try again.');
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return (
    <section id="contact-support-form" hidden={!open} aria-labelledby="contact-support-heading"
      className="mx-auto mt-8 max-w-2xl scroll-mt-24 rounded-3xl border border-slate-200 bg-slate-50 p-5 shadow-sm sm:p-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="contact-support-heading" ref={heading} tabIndex={-1}
          className="text-xl font-extrabold tracking-tight text-slate-900 focus:outline-none">Send us a message</h2>
        <button type="button" aria-label="Close message form" onClick={onClose} disabled={sending}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-slate-600 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-cyan-700 disabled:opacity-50">
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      {reference ? (
        <div className="space-y-4">
          <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-extrabold">Your message was received.</p>
              <p className="mt-1">Your reference is <strong>{reference}</strong>. Our team will follow up by email.</p>
            </div>
          </div>
          <button type="button" className="min-h-11 cursor-pointer rounded-xl px-3 text-sm font-bold text-cyan-900 hover:bg-cyan-100"
            onClick={() => setReference('')}>Send another message</button>
        </div>
      ) : (
        <form onSubmit={submit} aria-busy={sending}>
          <fieldset disabled={sending} className="space-y-4 text-sm font-semibold text-slate-800">
            <div className="grid gap-4 sm:grid-cols-2">
              <label>Full name <span aria-hidden="true">*</span>
                <input className={inputClass} name="name" autoComplete="name" required maxLength={CONTACT_LIMITS.name} value={form.name} onChange={update} />
              </label>
              <label>Email <span aria-hidden="true">*</span>
                <input className={inputClass} type="email" name="email" autoComplete="email" required maxLength={CONTACT_LIMITS.email} value={form.email} onChange={update} />
              </label>
              <label>Phone or WhatsApp <span className="font-normal text-slate-500">(optional)</span>
                <input className={inputClass} type="tel" name="phone" autoComplete="tel" maxLength={CONTACT_LIMITS.phone} value={form.phone} onChange={update} />
              </label>
              <label>Category
                <select className={inputClass} name="category" value={form.category} onChange={update}>
                  {CONTACT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                </select>
              </label>
            </div>
            <label className="block">Subject <span className="font-normal text-slate-500">(optional)</span>
              <input className={inputClass} name="subject" maxLength={CONTACT_LIMITS.subject} value={form.subject} onChange={update} />
            </label>
            <label className="block">Message <span aria-hidden="true">*</span>
              <textarea className={`${inputClass} min-h-28 resize-y`} name="message" rows={4} required maxLength={CONTACT_LIMITS.message} value={form.message} onChange={update} />
            </label>
            <button type="submit" className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-700 disabled:cursor-default disabled:opacity-65 sm:w-auto">
              <Send aria-hidden="true" className="size-4" />
              {sending ? 'Sending…' : 'Send message'}
            </button>
          </fieldset>
          {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</p>}
        </form>
      )}
    </section>
  );
}
