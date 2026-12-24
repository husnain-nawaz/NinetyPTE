import { useId } from 'react';
import { Search } from 'lucide-react';
import { SUPPORT_CASE_BIN_STATES } from '../../../backend/shared/supportWorkspace.js';
import { BUTTON, FIELD, KIND_LABELS, RETENTION_LABELS, STATUS_LABELS } from './supportUi';

const dateLabels = { updated: 'Last updated', created: 'Created', resolved: 'Resolved', trashed: 'Moved to Recycle Bin' };

function SelectFilter({ label, name, options, query, onChange }) {
  const id = useId();
  return <div className="min-w-0 text-xs font-semibold">
    <label htmlFor={id}>{label}</label>
    <select id={id} name={name} className={FIELD} value={query[name]} onChange={onChange}>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  </div>;
}

export default function SupportCaseFilters({ query, draftSearch, isAdmin, agents, today, onChange, onSearch, onSearchInput, onReset }) {
  const agentOptions = agents.map(({ userId, name }) => [String(userId), name]);
  if (query.agent && query.agent !== 'unassigned' && !agentOptions.some(([id]) => id === query.agent)) {
    agentOptions.push([query.agent, `Account #${query.agent}`]);
  }
  return <div className="space-y-3">
    <form onSubmit={onSearch} className="flex items-end gap-2">
      <label className="min-w-0 flex-1 text-xs font-semibold">Search cases
        <input className={FIELD} type="search" maxLength={120} placeholder="Subject, customer or reference" value={draftSearch}
          onChange={(event) => onSearchInput(event.target.value)} />
      </label>
      <button type="submit" aria-label="Search cases" className={BUTTON}><Search aria-hidden="true" className="size-4" /></button>
    </form>
    <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-3">
      <SelectFilter label="Status" name="status" query={query} onChange={onChange} options={[["", 'All statuses'], ...Object.entries(STATUS_LABELS)]} />
      <SelectFilter label="Type" name="kind" query={query} onChange={onChange} options={[["", 'All types'], ...Object.entries(KIND_LABELS)]} />
      {isAdmin && <SelectFilter label="Agent" name="agent" query={query} onChange={onChange}
        options={[["", 'All agents'], ['unassigned', 'Unassigned'], ...agentOptions]} />}
      {isAdmin && query.view === 'recycle_bin' && <SelectFilter label="Recycle Bin stage" name="binState" query={query} onChange={onChange}
        options={[["", 'All stages'], ...SUPPORT_CASE_BIN_STATES.map((state) => [state, RETENTION_LABELS[state]])]} />}
      <SelectFilter label="Date field" name="dateField" query={query} onChange={onChange} options={Object.entries(dateLabels)} />
      <label className="min-w-0 text-xs font-semibold">From date
        <input type="date" name="from" className={FIELD} value={query.from} max={query.to || today} onChange={onChange} />
      </label>
      <label className="min-w-0 text-xs font-semibold">To date
        <input type="date" name="to" className={FIELD} value={query.to} min={query.from || undefined} max={today} onChange={onChange} />
      </label>
      <SelectFilter label="Sort order" name="sort" query={query} onChange={onChange} options={[
        ['newest', 'Newest first'], ['oldest', 'Oldest first'],
      ]} />
      <button type="button" className={`${BUTTON} justify-self-start`} onClick={onReset}>Clear filters</button>
    </div>
    <p className="text-xs text-slate-600 dark:text-zinc-400">Dates follow Pakistan time.</p>
  </div>;
}
