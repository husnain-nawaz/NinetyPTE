import { useEffect, useState } from 'react';
import { CalendarDays, Settings2, Target } from 'lucide-react';
import AdminCalendar from '../../../ApexPanel/components/AdminCalendar';
import { formatCalendarDate, parseCalendarDay } from '../../../ApexPanel/components/adminCalendarDates';
import { DASHBOARD_TARGETS, DASHBOARD_TARGET_SKILLS, DEFAULT_DASHBOARD_TARGETS } from '../../../backend/shared/dashboardPreferences.js';
import PortalDialog from '../PortalDialog';
import { DashboardCountUp, DashboardMetric } from './DashboardMetric';
import { saveDashboardPreferences } from './dashboardHomeApi';

const EMPTY_COUNTDOWN = [0, 0, 0, 0];
const UNITS = ['Days', 'Hours', 'Minutes', 'Seconds'];

function countdownAt(examDate) {
  if (!examDate) return EMPTY_COUNTDOWN;
  const seconds = Math.max(0, Math.floor((new Date(`${examDate}T00:00:00`) - Date.now()) / 1000));
  return [Math.floor(seconds / 86_400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}

export function localDashboardDay(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function CountdownNumbers({ examDate, pending }) {
  const [values, setValues] = useState(() => countdownAt(examDate));
  useEffect(() => {
    if (!examDate) return;
    const interval = setInterval(() => setValues(countdownAt(examDate)), 1000);
    return () => clearInterval(interval);
  }, [examDate]);

  return <div className="grid grid-cols-4 gap-2 text-center">
    {UNITS.map((unit, index) => <div key={unit} className="min-w-0">
      <div className="home-accent-ink text-lg font-bold tabular-nums sm:text-xl xl:text-2xl">
        <DashboardMetric pending={pending} value={values[index]} format="clock" animateUpdates={false} className="w-[2ch]" />
      </div>
      <span className="home-muted block text-[9px] min-[370px]:text-[10px] sm:text-xs">{unit}</span>
    </div>)}
  </div>;
}

function TargetSettings({ presets, targetId, onChange }) {
  const target = presets.find(({ id }) => id === targetId);
  return <>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Score target preset">
      {presets.map(({ id, label }) => <button key={id} type="button" aria-pressed={targetId === id} onClick={() => onChange(id)}
        className={`home-button min-h-10 ${targetId === id ? 'home-selected' : 'home-secondary'}`}>{label}</button>)}
    </div>
    <div className="mt-5 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
      {DASHBOARD_TARGET_SKILLS.map((skill, index) => <div key={skill} data-home-skill={skill} className="home-tile home-tinted rounded-xl px-2 py-3">
        <p className="home-tone-ink mb-2 text-xs font-semibold sm:text-sm">{skill}</p>
        <div className="home-tone-ink relative mx-auto grid size-14 place-items-center rounded-full text-base font-bold tabular-nums" style={{ background: `conic-gradient(var(--home-tone) ${target.scores[index] / 90 * 100}%, var(--home-track) 0)` }}>
          <span className="home-tile grid size-[46px] place-items-center rounded-full"><DashboardCountUp value={target.scores[index]} /></span>
        </div>
      </div>)}
    </div>
  </>;
}

function DashboardSettingsDialog({ mode, track, targetId, examDate, onClose, onSaved }) {
  const today = localDashboardDay();
  const [selection, setSelection] = useState(mode === 'target' ? targetId : examDate);
  const [focusDay, setFocusDay] = useState(() => parseCalendarDay(examDate && examDate >= today ? examDate : today));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isTarget = mode === 'target';

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      onSaved(await saveDashboardPreferences(track, { [isTarget ? 'targetId' : 'examDate']: selection }));
    } catch (failure) {
      setError(failure.message || 'Could not save this setting.');
    } finally {
      setSaving(false);
    }
  }

  return <PortalDialog title={isTarget ? 'Set your score target' : 'Select exam date'} onClose={onClose} busy={saving}>
    <form onSubmit={save} className="p-5">
      {isTarget ? <TargetSettings presets={DASHBOARD_TARGETS[track]} targetId={selection} onChange={setSelection} />
        : <>
          <div className="home-tile rounded-xl p-3 sm:p-4">
            <AdminCalendar focusedDay={focusDay} onFocusDay={setFocusDay} startDate={selection} onSelectDay={setSelection} minDate={today} />
          </div>
          <div className="mt-3 flex min-h-8 items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="home-muted" role="status">{selection ? formatCalendarDate(selection) : 'Choose your exam date.'}</span>
            {selection && <button type="button" onClick={() => setSelection('')} className="home-accent-ink min-h-9 cursor-pointer rounded-md font-semibold hover:bg-(--home-subtle)">Clear date</button>}
          </div>
        </>}
      {error && <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" disabled={saving} onClick={onClose} className="home-button home-secondary">Cancel</button>
        <button type="submit" className="home-button home-primary" disabled={saving || selection === (isTarget ? targetId : examDate)}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  </PortalDialog>;
}

export default function DashboardHomeSettings({ track, preferences, pending, onSave }) {
  const [dialog, setDialog] = useState(null);
  const presets = DASHBOARD_TARGETS[track];
  const target = presets.find(({ id }) => id === preferences?.targetId) ?? presets.find(({ id }) => id === DEFAULT_DASHBOARD_TARGETS[track]);
  const examDate = preferences?.examDate ?? '';
  const [min, max] = [Math.min(...target.scores), Math.max(...target.scores)];

  return <section className="home-panel grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 p-2.5 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)] sm:gap-3 sm:p-3" aria-label="Exam preferences">
    <div data-home-tone="peach" className="home-tile home-tinted flex flex-col rounded-xl p-2.5 sm:p-3.5">
      <div className="flex items-center justify-between gap-1">
        <h2 className="text-xs font-bold sm:text-sm">Your Target</h2>
        <button type="button" className="home-icon-button" aria-label="Edit target score" title="Edit target score" disabled={pending} onClick={() => setDialog('target')}><Settings2 className="size-4" /></button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-1.5 text-center" aria-busy={pending}>
        <Target aria-hidden="true" className="home-tone-ink size-5" />
        <p className="home-tone-ink text-base leading-none font-bold tabular-nums sm:text-lg"><DashboardMetric pending={pending} value={min} total={max} format={min === max ? 'count' : 'range'} className="w-[6ch]" /></p>
        <p className="home-muted text-xs"><DashboardMetric pending={pending} value={target.label} className="w-[6ch]" /></p>
      </div>
    </div>
    <div className="home-tile flex flex-col gap-2 rounded-xl p-2.5 sm:p-3.5">
      <div className="flex items-center justify-between gap-1">
        <h2 className="text-xs font-bold sm:text-sm xl:text-base">Exam Countdown</h2>
        <button type="button" className="home-icon-button" aria-label="Set exam date" title="Set exam date" disabled={pending} onClick={() => setDialog('date')}><CalendarDays className="size-4" /></button>
      </div>
      <div className="my-auto" aria-busy={pending}><CountdownNumbers key={examDate} examDate={examDate} pending={pending} /></div>
      <p className="home-muted text-center text-xs"><DashboardMetric pending={pending} value={examDate ? formatCalendarDate(examDate) : 'No date selected'} className="w-[12ch]" /></p>
    </div>
    {dialog && <DashboardSettingsDialog mode={dialog} track={track} targetId={target.id} examDate={examDate} onClose={() => setDialog(null)}
      onSaved={(value) => { onSave(value); setDialog(null); }} />}
  </section>;
}
