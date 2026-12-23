import { useState } from 'react';
import { CalendarClock, Pause, Pencil, Play, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { findThemeScheduleConflict, getThemeScheduleConflictMessage, getThemeScheduleStatus, validateThemeSchedules } from '../../../backend/shared/themeSchedules.js';
import { TableRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { DEFAULT_THEME, EVENT_THEME_PRESETS, PREBUILT_THEME_TEMPLATES, useTheme } from '../../../frontend/src/theme';
import { notify } from '../../../frontend/src/notifications';
import { countryNames } from '../../../frontend/src/utils/countryRegions';
import RecycleBinToggle from '../recycle-bin/RecycleBinToggle';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';
import RecycleBinConfirmation from '../recycle-bin/RecycleBinConfirmation';
import { eventSchedulesRecycleBin } from '../recycle-bin/uiRecycleBinApi';
import useRecycleBin from '../recycle-bin/useRecycleBin';
import ThemeScheduleEditor, { scheduleTimeZone } from './ThemeScheduleEditor';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const statusStyles = {
  Active: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  Scheduled: 'bg-theme-accent-soft text-theme-secondary dark:bg-theme-primary/15 dark:text-theme-dark-accent',
  Paused: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  Ended: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300',
};
const cellClass = 'px-4 py-3.5';
const loadingCells = ['h-4 w-28', 'h-4 w-24', 'h-5 w-12', 'h-9 w-32', 'h-5 w-16', 'ml-auto h-8 w-24'];
const actionClass = 'inline-grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:cursor-default disabled:opacity-50';

export default function ThemeSchedulesPanel({ editor, onEditorChange, onRequestChange, onStatus }) {
  const { siteThemeConfig, scheduleTime, themeLoading, themeSaving, saveWebsiteTheme, refreshWebsiteTheme } = useTheme();
  const { eventSchedules, customThemes } = siteThemeConfig;
  const themes = [DEFAULT_THEME, ...PREBUILT_THEME_TEMPLATES, ...EVENT_THEME_PRESETS, ...customThemes];
  const themeById = new Map(themes.map((theme) => [theme.id, theme]));
  const busy = themeLoading || themeSaving;
  const [query, setQuery] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const bin = useRecycleBin(showDeleted, eventSchedulesRecycleBin, async (schedule, action) => {
    onStatus(action === 'restore' ? `Restored “${schedule.name}”.` : `Permanently deleted “${schedule.name}”.`);
    if (action === 'restore') await refreshWebsiteTheme({ force: true });
  });
  const displayedSchedules = showDeleted ? bin.items : eventSchedules;
  const schedulesLoading = showDeleted ? bin.loading : themeLoading && eventSchedules.length === 0;
  const needle = query.trim().toLowerCase();
  const rows = displayedSchedules
    .map((schedule) => ({
      ...schedule,
      theme: themeById.get(schedule.themeId) || schedule.archivedTheme,
      countryLabel: schedule.countries.map((code) => countryNames.of(code)).join(', '),
      status: getThemeScheduleStatus(schedule, scheduleTime),
    }))
    .filter((row) => [row.name, row.theme?.name, row.countryLabel, row.countries.join(' ')].some((text) => text?.toLowerCase().includes(needle)))
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));

  const requestSaveSchedule = (next, previous, { onSaved, toggle = false } = {}) => {
    const deleting = !next;
    const event = next || previous;
    const action = deleting ? 'Delete' : toggle ? (next.enabled ? 'Enable' : 'Pause') : 'Save';
    const confirmationMessage = deleting
      ? 'This moves the event schedule to the Recycle Bin. Visitors will use another active schedule or the main theme.'
      : next.enabled
        ? 'This schedule will apply the selected theme to visitors in the chosen countries during the event.'
        : 'This schedule will stay paused and visitors will use the main website theme or another active event.';

    onRequestChange({
      title: `${action} Theme Schedule?`,
      message: confirmationMessage,
      itemLabel: event.name,
      confirmLabel: deleting ? 'Move to Recycle Bin' : `${action} Schedule`,
      destructive: deleting,
      run: async (config) => {
        const saved = config.eventSchedules.find(({ id }) => id === event.id);
        if (previous && JSON.stringify(saved) !== JSON.stringify(previous)) {
          throw new Error('This schedule changed in another session. Close the editor and reopen the latest schedule.');
        }

        const otherSchedules = config.eventSchedules.filter(({ id }) => id !== event.id);
        if (next) {
          const conflict = findThemeScheduleConflict(next, otherSchedules);
          if (conflict) throw new Error(getThemeScheduleConflictMessage(conflict));
        }
        await saveWebsiteTheme({ ...config, eventSchedules: deleting ? otherSchedules : [...otherSchedules, next] });
        onSaved?.();
        const message = `“${event.name}” schedule ${deleting ? 'moved to the Recycle Bin' : toggle ? (next.enabled ? 'enabled' : 'paused') : 'saved'}.`;
        onStatus(message);
        const activity = { recordAdmin: true, section: 'Theme' };
        if (deleting) notify.deleted(message, activity);
        else if (previous) notify.updated(message, activity);
        else notify.created(message, activity);
      },
    });
  };

  const submitSchedule = (draft, onSaved) => {
    try {
      const others = eventSchedules.filter(({ id }) => id !== draft.id);
      const validated = validateThemeSchedules([...others, draft], new Set(themeById.keys()));
      requestSaveSchedule(validated.at(-1), editor.schedule, { onSaved });
    } catch (error) {
      return error.message;
    }
  };

  return (
    <section aria-labelledby="event-theme-heading" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#14171c]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 sm:p-5 dark:border-zinc-800">
        <div>
          <h2 id="event-theme-heading" className="flex items-center gap-2 text-sm font-black">
            <CalendarClock aria-hidden="true" className="size-4 text-theme-primary dark:text-theme-dark-accent" />
            Event Theme Schedules
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-zinc-400">Show a theme in selected countries for a set time. Dates are shown in {scheduleTimeZone}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RecycleBinToggle active={showDeleted} disabled={busy} onClick={() => {
            setQuery('');
            setShowDeleted(!showDeleted);
            if (!showDeleted) bin.reload();
          }} />
          {!showDeleted && <button type="button" aria-haspopup="dialog" disabled={busy} onClick={() => onEditorChange({ schedule: null })} className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-theme-primary px-3 py-2 text-xs font-bold text-theme-on-primary hover:bg-theme-primary-hover hover:text-theme-on-primary-hover disabled:opacity-50">
            <Plus aria-hidden="true" className="size-4" /> Schedule Theme
          </button>}
        </div>
      </header>

      {displayedSchedules.length > 0 && (
        <div className="border-b border-slate-200 px-4 py-3 sm:px-5 dark:border-zinc-800">
          <label className="flex w-full max-w-sm items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-slate-500 focus-within:border-theme-primary dark:border-zinc-700 dark:text-zinc-400">
            <Search aria-hidden="true" className="size-4 shrink-0" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search event themes" placeholder="Search events, themes or countries" className="min-w-0 w-full text-sm text-slate-900 outline-none dark:text-zinc-100" />
          </label>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs text-slate-700 dark:text-zinc-300" aria-labelledby="event-theme-heading" aria-busy={schedulesLoading}>
          <thead className="bg-slate-50 text-slate-600 dark:bg-zinc-900 dark:text-zinc-400">
            <tr>
              {['Event', 'Theme', 'Countries', 'Schedule', 'Status', 'Actions'].map((label) => (
                <th key={label} scope="col" className={`px-4 py-2.5 font-bold ${label === 'Actions' ? 'text-right' : ''}`}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
            {schedulesLoading && <TableRowsSkeleton cells={loadingCells} count={1} cellClassName={cellClass} />}
            {rows.map((row) => {
              const schedule = eventSchedules.find(({ id }) => id === row.id);
              return (
                <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/70">
                  <th scope="row" className={`${cellClass} max-w-44 wrap-break-word font-extrabold text-slate-900 dark:text-zinc-100`}>{row.name}</th>
                  <td className={cellClass}>
                    <span className="flex items-center gap-2 font-semibold">
                      {row.theme && <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: row.theme.tokens?.primary || row.theme.swatches?.[1] || row.theme.primary }} aria-hidden="true" />}
                      {row.theme?.name || 'Theme unavailable'}
                    </span>
                  </td>
                  <td className={`${cellClass} min-w-28`}>
                    <span className="flex flex-wrap gap-1" aria-label={row.countryLabel} title={row.countryLabel}>
                      {row.countries.slice(0, 3).map((code) => <span key={code} className="rounded-md border border-slate-200 px-1.5 py-0.5 font-semibold dark:border-zinc-700">{code}</span>)}
                      {row.countries.length > 3 && <span className="px-0.5 py-0.5">+{row.countries.length - 3}</span>}
                    </span>
                  </td>
                  <td className={`${cellClass} whitespace-nowrap`}>
                    <time dateTime={row.startsAt} className="block font-semibold">{dateFormat.format(new Date(row.startsAt))}</time>
                    <time dateTime={row.endsAt} className="mt-1 block text-slate-500 dark:text-zinc-400">to {dateFormat.format(new Date(row.endsAt))}</time>
                  </td>
                  <td className={cellClass}><span className={`rounded-full px-2.5 py-1 font-bold ${statusStyles[row.status]}`}>{row.status}</span></td>
                  <td className={cellClass}>
                    <div className="flex justify-end gap-1">
                      {showDeleted ? <>
                        <button type="button" className={actionClass} aria-haspopup="dialog" aria-label={`Restore ${row.name}`} title="Restore schedule" onClick={() => bin.requestRestore(row)}><RotateCcw aria-hidden="true" className="size-4" /></button>
                        <PermanentDeleteButton label={row.name} onClick={() => bin.requestPurge(row)} />
                      </> : <>
                      <button type="button" className={actionClass} disabled={busy} aria-haspopup="dialog" aria-label={`Edit ${row.name}`} title="Edit schedule" onClick={() => onEditorChange({ schedule })}><Pencil aria-hidden="true" className="size-4" /></button>
                      <button type="button" className={actionClass} disabled={busy} aria-haspopup="dialog" aria-label={`${row.enabled ? 'Pause' : 'Enable'} ${row.name}`} title={row.enabled ? 'Pause schedule' : 'Enable schedule'} onClick={() => requestSaveSchedule({ ...schedule, enabled: !schedule.enabled }, schedule, { toggle: true })}>
                        {row.enabled ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
                      </button>
                      <button type="button" className={`${actionClass} text-rose-600 dark:text-rose-400`} disabled={busy} aria-haspopup="dialog" aria-label={`Delete ${row.name}`} title="Delete schedule" onClick={() => requestSaveSchedule(null, schedule)}><Trash2 aria-hidden="true" className="size-4" /></button>
                      </>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {schedulesLoading && <p role="status" className="sr-only">Loading event schedules…</p>}
      {!schedulesLoading && rows.length === 0 && (
        <p className="px-4 py-7 text-center text-sm text-slate-500 dark:text-zinc-400" role="status">
          {displayedSchedules.length ? 'No schedules match your search.' : showDeleted ? (bin.error || 'No deleted schedules.') : 'No event themes scheduled yet.'}
          {showDeleted && bin.error && <button type="button" className="ml-2 font-semibold underline" onClick={bin.reload}>Retry</button>}
        </p>
      )}

      {editor && <ThemeScheduleEditor schedule={editor.schedule} preset={editor.preset} themes={themes} onSubmit={submitSchedule} onClose={() => onEditorChange(null)} />}
      <RecycleBinConfirmation bin={bin} restoreMessage="This schedule will return paused. Restore its custom theme first if it was also deleted." />
    </section>
  );
}
