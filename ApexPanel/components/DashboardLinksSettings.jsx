import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  DASHBOARD_SOCIALS, DASHBOARD_TRACKS, DASHBOARD_VIDEO_TRACK_LABELS, dashboardCommunityUrl, dashboardSocialUrl,
} from '../../backend/shared/dashboardContent.js';
import SocialBrandIcon from '../../frontend/src/components/common/SocialBrandIcon';
import { notify } from '../../frontend/src/notifications';
import { readDashboardContentEditor, saveDashboardContentEditor } from '../../PTEDashboard/shared/home/dashboardHomeApi';
import PortalDialog from '../../PTEDashboard/shared/PortalDialog';
import { promotionInput, promotionPrimary, promotionSecondary } from './promotions/PromotionEditorLayout';

const SOCIAL_LINKS = Object.entries(DASHBOARD_SOCIALS).map(([key, { label }]) => ({
  key, label, network: key, collection: 'social',
}));
const COMMUNITY_LINKS = DASHBOARD_TRACKS.map((key) => ({
  key, label: `Telegram (${DASHBOARD_VIDEO_TRACK_LABELS[key]})`, trackLabel: DASHBOARD_VIDEO_TRACK_LABELS[key],
  network: 'telegram', collection: 'community',
}));

function LinkButtons({ links, content, disabled, onSelect }) {
  return <div className="flex flex-wrap gap-2">
    {links.map((link) => {
      const configured = Boolean(content?.[link.collection]?.[link.key]);
      const action = `${configured ? 'Edit' : 'Add'} ${link.label} link`;
      return <button key={link.key} type="button" aria-label={action} title={action} aria-haspopup="dialog"
        disabled={disabled} onClick={() => onSelect(link)} className={`${promotionSecondary} min-h-11 min-w-11 px-2.5`}>
        <SocialBrandIcon network={link.network} branded={configured}
          className={`size-5 shrink-0 ${configured ? '' : 'text-slate-400 dark:text-zinc-500'}`} />
        <span className={link.trackLabel ? '' : 'hidden sm:inline'}>{link.trackLabel ?? link.label}</span>
      </button>;
    })}
  </div>;
}

function DashboardLinkDialog({ link, url, onSave, onClose, onReload }) {
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef(null);
  const [value, setValue] = useState(url);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const community = link.collection === 'community';
  const conflict = error?.status === 409;

  useLayoutEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  async function save(next) {
    if (saving || conflict) return;
    const normalizedUrl = next && (community ? dashboardCommunityUrl(next) : dashboardSocialUrl(link.key, next));
    if (next && !normalizedUrl) {
      setError(new Error(community ? 'Enter a valid https://t.me/ link.' : `Enter a valid HTTPS ${link.label} link.`));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(normalizedUrl);
    } catch (failure) {
      setError(failure);
      setSaving(false);
    }
  }

  return <PortalDialog title={`${url ? 'Edit' : 'Add'} ${link.label} link`} onClose={onClose} busy={saving}>
    <form className="space-y-4 p-5" onSubmit={(event) => { event.preventDefault(); void save(value.trim()); }}>
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-sm font-semibold">Link URL</label>
        <input ref={inputRef} id={inputId} type="url" required maxLength={community ? 250 : 400} value={value}
          placeholder={community ? 'https://t.me/…' : 'https://…'} className={promotionInput} disabled={saving || conflict}
          aria-describedby={error ? errorId : undefined} onChange={(event) => { setValue(event.target.value); setError(null); }} />
      </div>
      {error && <p id={errorId} role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error.message || 'Could not save the link.'}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {url && !conflict && <button type="button" className={`${promotionSecondary} mr-auto text-rose-700! dark:text-rose-300!`}
          disabled={saving} onClick={() => void save('')}>Remove link</button>}
        <button type="button" className={promotionSecondary} disabled={saving} onClick={onClose}>Cancel</button>
        {conflict ? <button type="button" className={promotionPrimary} onClick={onReload}>Reload links</button>
          : <button type="submit" className={promotionPrimary} disabled={saving || !value.trim() || value.trim() === url}>
            {saving ? 'Saving…' : 'Save link'}
          </button>}
      </div>
    </form>
  </PortalDialog>;
}

export default function DashboardLinksSettings({ className }) {
  const [content, setContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const request = new AbortController();
    readDashboardContentEditor(request.signal).then((data) => {
      if (!request.signal.aborted) setContent(data);
    }, (error) => {
      if (!request.signal.aborted) setLoadError(error.message || 'Could not load the dashboard links.');
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [retry]);

  function reload() {
    setSelected(null);
    setLoadError('');
    setLoading(true);
    setRetry((value) => value + 1);
  }

  async function saveLink(url) {
    const { collection, key } = selected;
    const links = { ...content[collection] };
    if (url) links[key] = url;
    else delete links[key];
    const saved = await saveDashboardContentEditor({ ...content, [collection]: links });
    setContent(saved);
    setSelected(null);
    notify.success(url ? 'Dashboard link saved.' : 'Dashboard link removed.');
  }

  const disabled = loading || !content || Boolean(loadError);
  return <section aria-labelledby="apex-dashboard-links-heading" aria-busy={loading} className={className}>
    <div>
      <h2 id="apex-dashboard-links-heading" className="text-base font-bold">Dashboard links</h2>
      <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">Saved links appear in Stay Connected on the student dashboard.</p>
    </div>
    <div className="flex flex-wrap gap-x-8 gap-y-4">
      <div className="min-w-0 space-y-2">
        <h3 className="text-sm font-semibold">Social links</h3>
        <LinkButtons links={SOCIAL_LINKS} content={content} disabled={disabled} onSelect={setSelected} />
      </div>
      <div className="min-w-0 space-y-2">
        <h3 className="text-sm font-semibold">Telegram community</h3>
        <LinkButtons links={COMMUNITY_LINKS} content={content} disabled={disabled} onSelect={setSelected} />
      </div>
    </div>
    {loadError && <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{loadError}</p>
      <button type="button" className={promotionSecondary} onClick={reload}>Reload links</button>
    </div>}
    {selected && <DashboardLinkDialog link={selected} url={content[selected.collection]?.[selected.key] || ''}
      onSave={saveLink} onClose={() => setSelected(null)} onReload={reload} />}
  </section>;
}
