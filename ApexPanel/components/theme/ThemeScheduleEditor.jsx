import { useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import { countryNames, countryOptions } from '../../../frontend/src/utils/countryRegions';
import AdminDateRangeField from '../AdminDateRangeField';

const timeFields = [{ key: 'startTime', label: 'Start time' }, { key: 'endTime', label: 'End time' }];
const fieldClass = 'mt-1 block min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-theme-primary dark:scheme-dark dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';

export const scheduleTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export default function ThemeScheduleEditor({ schedule, preset, themes, onSubmit, onClose }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const [draft, setDraft] = useState(() => {
    const startsAt = toDatetimeLocalValue(schedule?.startsAt);
    const endsAt = toDatetimeLocalValue(schedule?.endsAt);
    return {
      id: schedule?.id || crypto.randomUUID(),
      name: schedule?.name || preset?.name || '',
      themeId: schedule?.themeId || preset?.id || themes[0].id,
      countries: schedule?.countries || [],
      dateFrom: startsAt.slice(0, 10),
      dateThrough: endsAt.slice(0, 10),
      startTime: startsAt.slice(11, 16),
      endTime: endsAt.slice(11, 16),
      enabled: schedule?.enabled ?? true,
    };
  });
  const [error, setError] = useState('');

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const update = (patch) => {
    setError('');
    setDraft((previous) => ({ ...previous, ...patch }));
  };

  const close = () => {
    dialogRef.current?.close();
    onClose();
  };

  const submit = (event) => {
    event.preventDefault();
    const { dateFrom, dateThrough, startTime, endTime, ...fields } = draft;
    if (!dateFrom || !dateThrough || !startTime || !endTime) {
      setError('Choose both the start and end dates and times.');
      return;
    }
    const next = { ...fields, name: fields.name.trim() };
    const dateTimes = { startsAt: dateFrom + 'T' + startTime, endsAt: dateThrough + 'T' + endTime };
    for (const [key, value] of Object.entries(dateTimes)) {
      const date = new Date(value);
      if (toDatetimeLocalValue(date) !== value) {
        setError('Choose a valid start and end time in your time zone.');
        return;
      }
      next[key] = value === toDatetimeLocalValue(schedule?.[key]) ? schedule[key] : date.toISOString();
    }
    setError(onSubmit(next, close) || '');
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 sm:max-h-[calc(100dvh-2rem)] dark:border-zinc-700 dark:bg-[#14171c] dark:text-zinc-100"
    >
      <form onSubmit={submit} className="flex max-h-[calc(100dvh-1rem)] flex-col sm:max-h-[calc(100dvh-2rem)]">
        <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5 dark:border-zinc-700">
          <h3 id={titleId} className="text-base font-extrabold">{schedule ? 'Edit Theme Schedule' : 'Schedule a Theme'}</h3>
          <button type="button" onClick={close} aria-label="Close theme schedule editor" className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800">
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <label className="block text-xs font-bold">
            Event name
            <input className={fieldClass} required maxLength={80} value={draft.name} placeholder="Eid al-Fitr or Christmas" onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label className="block text-xs font-bold">
            Theme
            <select className={fieldClass} value={draft.themeId} onChange={(event) => update({ themeId: event.target.value })}>
              {themes.map((theme) => <option key={theme.id} value={theme.id}>{theme.name}</option>)}
            </select>
          </label>
          <div>
            <label className="block text-xs font-bold">
              Countries
              <select
                className={fieldClass}
                value=""
                onChange={(event) => update({ countries: [...draft.countries, event.target.value] })}
              >
                <option value="" disabled>Add a country</option>
                {countryOptions.filter(({ id }) => !draft.countries.includes(id)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            {draft.countries.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {draft.countries.map((code) => (
                  <li key={code}>
                    <button type="button" aria-label={`Remove ${countryNames.of(code)}`} onClick={() => update({ countries: draft.countries.filter((country) => country !== code) })} className="flex cursor-pointer items-center gap-1.5 rounded-full bg-theme-accent-soft px-2.5 py-1 text-xs font-bold text-theme-secondary hover:opacity-75 dark:bg-theme-primary/15 dark:text-theme-dark-accent">
                      {countryNames.of(code)} <X className="size-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <fieldset className="space-y-3">
            <legend className="mb-1 text-xs font-semibold text-slate-600 dark:text-zinc-300">Times use {scheduleTimeZone}</legend>
            <AdminDateRangeField
              title="Theme schedule dates"
              dateFrom={draft.dateFrom}
              dateThrough={draft.dateThrough}
              onRangeChange={(dateFrom, dateThrough) => update({ dateFrom, dateThrough })}
              emptyLabel="Select dates"
            />
            <div className="grid grid-cols-2 gap-3">
              {timeFields.map(({ key, label }) => (
                <label key={key} className="block min-w-0 text-xs font-semibold">
                  {label}
                  <input
                    type="time"
                    className={fieldClass}
                    value={draft[key]}
                    onChange={(event) => update({ [key]: event.target.value })}
                    required
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-theme-primary" checked={draft.enabled} onChange={(event) => update({ enabled: event.target.checked })} />
            Enable this schedule
          </label>
          {error && <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        </div>

        <footer className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5 dark:border-zinc-700">
          <button type="button" onClick={close} className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800">Cancel</button>
          <button type="submit" className="cursor-pointer rounded-lg bg-theme-primary px-4 py-2 text-xs font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover">Review Schedule</button>
        </footer>
      </form>
    </dialog>
  );
}
