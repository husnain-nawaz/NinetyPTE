import { useId } from 'react';
import { Search, X } from 'lucide-react';
import { SUPPORT_CASE_BIN_STATES, SUPPORT_CASE_REASONS } from '../../../backend/shared/supportWorkspace.js';
import AdminDateSort from '../AdminDateSort';
import { formatCalendarRange } from '../adminCalendarDates';
import { BUTTON, FIELD, KIND_LABELS, RETENTION_LABELS, STATUS_LABELS } from './supportUi';

const dateLabels = { updated: 'Last updated', created: 'Created', resolved: 'Resolved', trashed: 'Moved to Recycle Bin' };

function SelectFilter({ label, name, options, query, onChange }) {
  const id = useId();
  return <div className="min-w-0 flex-1 basis-28 text-xs font-semibold">
    <label htmlFor={id}>{label}</label>
    <select id={id} name={name} className={FIELD} value={query[name]} onChange={(event) => onChange({ [name]: event.target.value })}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  </div>;
}

export default function SupportCaseFilters({ query, draftSearch, isAdmin, agents, today, onChange, onSearch, onSearchInput, onReset }) {
  const agentOptions = agents.map(({ userId, name }) => [String(userId), name]);
  const dateRange = formatCalendarRange(query.from, query.to);
  if (query.agent && !agentOptions.some(([id]) => id === query.agent)) {
    agentOptions.push([query.agent, `Account #${query.agent}`]);
  }
  return <div className="space-y-2">
    <form onSubmit={onSearch} className="flex items-end gap-2">
      <label className="min-w-0 flex-1 text-xs font-semibold">Search cases
        <input className={FIELD} type="search" maxLength={120} placeholder="Subject, customer or reference" value={draftSearch}
          onChange={(event) => onSearchInput(event.target.value)} />
      </label>
      <button type="submit" aria-label="Search cases" className={`${BUTTON} size-11 shrink-0 p-0`}><Search aria-hidden="true" className="size-4" /></button>
    </form>
    <div className="flex flex-wrap items-end gap-2">
      <SelectFilter label="Status" name="status" query={query} onChange={onChange} options={[["", 'All statuses'], ...Object.entries(STATUS_LABELS)]} />
      <SelectFilter label="Type" name="kind" query={query} onChange={onChange} options={[["", 'All types'], ...Object.entries(KIND_LABELS)]} />
      <SelectFilter label="Reason" name="reasonCode" query={query} onChange={onChange} options={[["", 'All reasons'], ...Object.entries(SUPPORT_CASE_REASONS)]} />
      {isAdmin && <SelectFilter label="Agent" name="agent" query={query} onChange={onChange}
        options={[["", 'All agents'], ...agentOptions]} />}
      {isAdmin && query.view === 'recycle_bin' && <SelectFilter label="Recycle Bin stage" name="binState" query={query} onChange={onChange}
        options={[["", 'All stages'], ...SUPPORT_CASE_BIN_STATES.map((state) => [state, RETENTION_LABELS[state]])]} />}
      <div className="flex min-w-0 flex-1 basis-56 items-end gap-2">
        <SelectFilter label="Date field" name="dateField" query={query} onChange={onChange} options={Object.entries(dateLabels)} />
        <AdminDateSort className="size-11" sortLabel={`Sort by ${dateLabels[query.dateField].toLowerCase()} date`} calendarTitle="Case dates (Pakistan time)"
          dateOrder={query.sort} dateFrom={query.from} dateThrough={query.to} maxDate={today}
          onToggleOrder={() => onChange({ sort: query.sort === 'newest' ? 'oldest' : 'newest' })}
          onRangeChange={(from, to) => onChange({ from, to })} />
        <button type="button" className={`${BUTTON} size-11 shrink-0 p-0`} aria-label="Clear filters" title="Clear filters" onClick={onReset}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
    <p className="text-xs text-slate-600 dark:text-zinc-400">{dateRange ? `${dateRange} · Pakistan time` : 'Dates follow Pakistan time.'}</p>
  </div>;
}
