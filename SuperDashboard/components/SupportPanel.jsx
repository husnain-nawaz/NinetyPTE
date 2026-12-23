import { useEffect, useState } from 'react';
import { ExternalLink, LifeBuoy } from 'lucide-react';
import { getTawkChatUrl, SITE_SUPPORT_ENDPOINT, TAWK_INBOX_URL } from '../../backend/shared/siteSupport.js';
import { apiRequest } from '../services/adminApiRequest';

function WidgetSettings() {
  const [settings, setSettings] = useState(null);
  const [code, setCode] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(SITE_SUPPORT_ENDPOINT, { signal: controller.signal }).then((record) => {
      if (controller.signal.aborted) return;
      const chatUrl = getTawkChatUrl(record?.config?.chatUrl);
      setCode(chatUrl);
      setEnabled(!chatUrl || Boolean(record?.isEnabled));
      setSettings({ chatUrl, enabled: Boolean(record?.isEnabled && chatUrl) });
    }).catch((failure) => {
      if (controller.signal.aborted) return;
      if (failure.status === 404) setSettings({ chatUrl: '', enabled: false });
      else setError(failure.message);
    });
    return () => controller.abort();
  }, [retry]);

  async function save(event) {
    event.preventDefault();
    const chatUrl = getTawkChatUrl(code);
    setSaved(false);
    if (code.trim() && !chatUrl) {
      setError('Paste the tawk.to widget code or a Direct Chat Link.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const next = { chatUrl, enabled: Boolean(chatUrl && enabled) };
      await apiRequest(SITE_SUPPORT_ENDPOINT, {
        method: 'PUT',
        body: JSON.stringify({ featureGroup: 'support', label: 'Website Support', isEnabled: next.enabled, config: { chatUrl } }),
      });
      setCode(chatUrl);
      setSettings(next);
      setSaved(true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  if (!settings) return error ? <div className="space-y-2">
    <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>
    <button type="button" className="cursor-pointer text-sm font-semibold text-theme-primary dark:text-theme-dark-accent" onClick={() => {
      setError('');
      setRetry((attempt) => attempt + 1);
    }}>Retry</button>
  </div> : <p role="status" className="text-sm text-slate-600 dark:text-zinc-400">Loading chat settings…</p>;

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="tawk-widget-code" className="block text-sm font-semibold">tawk.to widget code or Direct Chat Link</label>
        <p id="tawk-code-help" className="text-sm text-slate-600 dark:text-zinc-400">
          Copy it from tawk.to → Administration → Chat Widget.
        </p>
        <textarea id="tawk-widget-code" rows={3} maxLength={16000} value={code} disabled={saving}
          aria-describedby="tawk-code-help" spellCheck={false}
          onChange={(event) => { setCode(event.target.value); setSaved(false); }}
          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
      </div>
      <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={enabled} disabled={saving} className="size-4 accent-cyan-600"
          onChange={(event) => { setEnabled(event.target.checked); setSaved(false); }} />
        Show chat on the public website
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving} className="min-h-10 cursor-pointer rounded-xl bg-theme-primary px-4 text-sm font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-50">
          {saving ? 'Saving…' : 'Save settings'}
        </button>
        <span role="status" className="text-sm text-slate-600 dark:text-zinc-400">
          {saved && 'Saved. '}{settings.enabled ? 'Chat is enabled' : settings.chatUrl ? 'Chat is paused' : 'Widget not connected'}
        </span>
      </div>
      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    </form>
  );
}

export default function SupportPanel({ canManageWidget }) {
  return (
    <section aria-labelledby="support-heading" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="support-heading" className="text-2xl font-extrabold tracking-tight sm:text-3xl">Support</h1>
        <a href={TAWK_INBOX_URL} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-semibold hover:border-theme-primary dark:border-zinc-700">
          <ExternalLink aria-hidden="true" className="size-4" /> Open tawk.to inbox <span className="sr-only">(new tab)</span>
        </a>
      </header>
      {canManageWidget && <section aria-labelledby="chat-settings-heading" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-[#14171c]">
        <h2 id="chat-settings-heading" className="flex items-center gap-2 text-base font-bold">
          <LifeBuoy aria-hidden="true" className="size-4" /> Website chat
        </h2>
        <WidgetSettings />
      </section>}
    </section>
  );
}
