import { Check, Search } from 'lucide-react';
import { useState } from 'react';
import { DASHBOARD_PERMISSIONS, isRoleAssignablePermission } from '../../backend/shared/dashboardPermissions.js';

const labels = new Map(DASHBOARD_PERMISSIONS.map(({ id, label }) => [id, label]));
const groups = [...new Set(DASHBOARD_PERMISSIONS.map(({ group }) => group))];

export default function RolePermissionPicker({ permissions, readOnly, disabled, onToggle }) {
  const [search, setSearch] = useState('');
  const selected = new Set(permissions);
  const filter = search.trim().toLowerCase();
  const available = DASHBOARD_PERMISSIONS.filter(({ id, label, group, description }) => readOnly
    ? selected.has(id)
    : isRoleAssignablePermission(id) && `${label} ${group} ${description}`.toLowerCase().includes(filter));
  const needsBase = DASHBOARD_PERMISSIONS.some(({ id, requires }) => requires && selected.has(id) && !selected.has(requires));

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-4">
      <legend className="mb-2 text-sm font-bold">Feature access · {permissions.length}{readOnly ? ' permissions' : ' selected'}</legend>
      {!readOnly && <label className="relative block">
        <Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-500" />
        <input type="search" aria-label="Search permissions" placeholder="Search features and permissions" value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
      </label>}
      {needsBase && <p className="rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-300">
        Access marked “Requires” takes effect when the user also has the listed permission, either in this role or in another assigned role.
      </p>}
      {!available.length && <p className="text-sm text-slate-600 dark:text-zinc-400">{readOnly ? 'No feature access.' : 'No permissions match your search.'}</p>}
      {groups.map((group) => {
        const groupPermissions = available.filter((permission) => permission.group === group);
        if (!groupPermissions.length) return null;
        return (
          <section key={group} aria-label={group}>
            <h3 className="mb-2 text-xs font-bold text-slate-600 dark:text-zinc-400">{group}</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {groupPermissions.map(({ id, label, description, requires }) => {
                const text = <span className="min-w-0">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-600 dark:text-zinc-400">{description}</span>
                  {requires && <span className="mt-1.5 block text-[11px] font-semibold text-slate-600 dark:text-zinc-400">Requires {labels.get(requires)}</span>}
                </span>;
                const card = 'flex min-w-0 items-start gap-2 rounded-xl border px-3 py-2.5';
                if (readOnly) return (
                  <div key={id} className={`${card} border-slate-200 dark:border-zinc-800`}>
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-theme-primary dark:text-theme-dark-accent" />
                    {text}
                  </div>
                );
                return (
                  <label key={id} className={`${card} cursor-pointer border-slate-200 hover:border-theme-primary has-checked:border-theme-primary/60 has-checked:bg-theme-accent-soft/45 dark:border-zinc-800 dark:has-checked:bg-zinc-800/60`}>
                    <input type="checkbox" aria-label={label} className="mt-0.5 size-4 shrink-0 accent-theme-primary"
                      checked={selected.has(id)} onChange={() => onToggle(id)} />
                    {text}
                  </label>
                );
              })}
            </div>
          </section>
        );
      })}
    </fieldset>
  );
}
