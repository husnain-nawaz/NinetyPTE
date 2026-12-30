import { useEffect, useId, useRef, useState } from 'react';
import { Check, Search, UserRound } from 'lucide-react';
import { formatAccountNumber } from '../../../backend/shared/accountNumber.js';
import { ListRowsSkeleton } from '../../../frontend/src/components/common/LoadingSkeleton';
import { fieldClass, labelClass } from '../commerce/recordDisplay';
import { fetchVoucherStudents } from './voucherApi';

function StudentIdentity({ student }) {
  return <div className="min-w-0 space-y-0.5">
    <p className="text-sm font-bold wrap-anywhere text-slate-950 dark:text-white">{student.name}</p>
    <p className="text-xs wrap-anywhere text-slate-600 dark:text-zinc-400">{student.email}</p>
    <p className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-zinc-400">
      <span className="font-mono">{formatAccountNumber(student.accountNumber)}</span>
      {student.phone && <span>{student.phone}</span>}
    </p>
  </div>;
}

export default function VoucherStudentPicker({ student, onSelect }) {
  const id = useId();
  const inputRef = useRef(null);
  const changeRef = useRef(null);
  const focusAfterChange = useRef(false);
  const [text, setText] = useState('');
  const [expanded, setExpanded] = useState(true);
  const [highlight, setHighlight] = useState(-1);
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const search = text.trim();
  const searching = expanded && search.length >= 2 && !student;
  const current = result?.search === search ? result : null;
  const accounts = current?.items ?? [];
  const listId = `${id}-results`;
  const active = accounts[highlight];

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const items = await fetchVoucherStudents(search, controller.signal);
        if (!controller.signal.aborted) setResult({ search, items });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ search, error: error.message || 'Could not search students.' });
      }
    }, 220);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [retry, search, searching]);

  useEffect(() => {
    if (focusAfterChange.current) {
      focusAfterChange.current = false;
      (student ? changeRef.current : inputRef.current)?.focus({ preventScroll: true });
    }
  }, [student]);

  useEffect(() => {
    if (searching && active) document.getElementById(`${id}-${active.id}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, id, searching]);

  function choose(account) {
    setText('');
    setResult(null);
    setHighlight(-1);
    focusAfterChange.current = true;
    onSelect(account);
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && searching) {
      event.preventDefault();
      event.stopPropagation();
      setExpanded(false);
      setHighlight(-1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (searching && active) choose(active);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (search.length < 2) return;
      event.preventDefault();
      setExpanded(true);
      if (accounts.length) setHighlight((index) => event.key === 'ArrowDown'
        ? Math.min(index + 1, accounts.length - 1) : index < 0 ? accounts.length - 1 : Math.max(index - 1, 0));
    }
  }

  if (student) return <div>
    <p className={labelClass}>Student</p>
    <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-xl border border-theme-primary/30 bg-theme-accent-soft p-3 dark:bg-white/5">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white text-theme-secondary dark:bg-white/10 dark:text-theme-dark-accent"><Check aria-hidden="true" className="size-5" /></span>
      <div className="min-w-0 flex-1"><StudentIdentity student={student} /></div>
      <button type="button" ref={changeRef} onClick={() => { focusAfterChange.current = true; onSelect(null); }}
        className="min-h-11 cursor-pointer rounded-lg px-2.5 text-xs font-bold text-theme-secondary hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-theme-primary dark:text-theme-dark-accent dark:hover:bg-white/10">Change student</button>
    </div>
  </div>;

  return <div>
    <label className={labelClass} htmlFor={id}>Find a student</label>
    <div className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500 dark:text-zinc-400" />
      <input ref={inputRef} id={id} type="search" className={`${fieldClass} pl-9`} role="combobox" aria-autocomplete="list" aria-expanded={searching}
        aria-controls={searching ? listId : undefined} aria-activedescendant={searching && active ? `${id}-${active.id}` : undefined}
        maxLength={190} autoComplete="off" spellCheck={false} placeholder="Name, email, phone, or account #" value={text}
        onFocus={() => setExpanded(true)} onKeyDown={handleKey} onChange={(event) => {
          setText(event.target.value);
          setHighlight(-1);
          setExpanded(true);
        }} />
    </div>
    {searching && <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
      {!current && <ListRowsSkeleton label="Searching students" count={2} className="px-2" />}
      {current?.error && <p className="px-3 text-xs font-semibold text-rose-700 dark:text-rose-300" role="alert">
        {current.error}{' '}<button type="button" className="min-h-11 cursor-pointer px-1 underline" onClick={() => { setResult(null); setRetry((value) => value + 1); }}>Retry</button>
      </p>}
      {current?.items?.length === 0 && <p className="px-3 py-3 text-xs text-slate-600 dark:text-zinc-400" role="status">No active students found.</p>}
      <ul id={listId} role="listbox" aria-label="Matching students" aria-busy={!current} className="max-h-56 divide-y divide-slate-100 overflow-y-auto overscroll-contain dark:divide-zinc-800">
        {accounts.map((account, index) => <li key={account.id} id={`${id}-${account.id}`} role="option" aria-selected={highlight === index}
          onMouseDown={(event) => event.preventDefault()} onClick={() => choose(account)}
          className={`flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-theme-accent-soft dark:hover:bg-white/10 ${highlight === index ? 'bg-theme-accent-soft dark:bg-white/10' : ''}`}>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-zinc-300"><UserRound aria-hidden="true" className="size-4" /></span>
          <StudentIdentity student={account} />
        </li>)}
      </ul>
    </div>}
  </div>;
}
