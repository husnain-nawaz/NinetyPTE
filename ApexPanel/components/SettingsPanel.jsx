import { ApexPanelPageHeading } from './ApexPanelPagePin';
import { useEffect, useRef } from 'react';
import { ChevronRight, Cpu, Moon, Palette, PanelLeftClose, PanelLeftOpen, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { usePortal } from '../../PTEDashboard/shared/portalContext';
import DashboardLinksSettings from './DashboardLinksSettings';
import FaviconSettings from './FaviconSettings';
import SearchVisibilitySettings from './SearchVisibilitySettings';
import WebsiteAdministratorSettings from './WebsiteAdministratorSettings';

const appearanceOptions = [
  { value: false, label: 'Light', Icon: Sun },
  { value: true, label: 'Dark', Icon: Moon },
];
const sidebarOptions = [
  { value: false, label: 'Expanded', Icon: PanelLeftOpen },
  { value: true, label: 'Compact', Icon: PanelLeftClose },
];
const managementOptions = [
  { view: 'profile', label: 'Profile and password', description: 'Edit your contact details, photo, and password.', Icon: UserRound },
  { view: 'theme', label: 'Website theme', description: 'Manage the site theme and default appearance for visitors.', Icon: Palette },
  { view: 'roles', label: 'Roles and permissions', description: 'Manage staff access to ApexPanel.', Icon: ShieldCheck },
  { view: 'ai-scoring', label: 'AI scoring', description: 'Manage Gemini scoring settings and daily limits.', Icon: Cpu },
];
const cardClass = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-zinc-800 dark:bg-[#14171c]';
const descriptionClass = 'text-xs leading-relaxed text-slate-600 dark:text-zinc-400';
const focusClass = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 dark:focus-visible:outline-cyan-400';

function Preference({ label, description, options, value, onChange, disabled }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0">
        <h3 className="text-sm font-bold">{label}</h3>
        <p className={descriptionClass}>{description}</p>
      </div>
      <div role="group" aria-label={label} className="inline-flex max-w-full gap-1 rounded-xl bg-slate-100 p-1 dark:bg-zinc-950">
        {options.map(({ value: option, label: optionLabel, Icon }) => (
          <button
            key={optionLabel}
            type="button"
            aria-pressed={value === option}
            disabled={disabled}
            onClick={() => onChange(option)}
            className={`inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-transparent px-2.5 text-xs font-semibold text-slate-600 enabled:cursor-pointer enabled:hover:text-cyan-800 aria-pressed:border-cyan-200 aria-pressed:bg-white aria-pressed:text-cyan-800 aria-pressed:shadow-xs disabled:opacity-70 dark:text-zinc-300 dark:enabled:hover:text-cyan-200 dark:aria-pressed:border-cyan-800 dark:aria-pressed:bg-zinc-800 dark:aria-pressed:text-cyan-200 ${focusClass}`}
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            {optionLabel}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function SettingsPanel({ canUse, canManageWebsite, canManageAdministrators, sidebarCollapsed, onSidebarChange, onSelectView }) {
  const { portalDarkMode, setPortalDarkMode, appearanceLocked } = usePortal();
  const headingRef = useRef(null);
  const availableOptions = managementOptions.filter(({ view }) => canUse(view));

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section aria-labelledby="apex-settings-heading" className="space-y-5">
      <ApexPanelPageHeading id="apex-settings-heading" ref={headingRef} tabIndex={-1} className="text-2xl font-extrabold tracking-tight sm:text-3xl">
        Settings
      </ApexPanelPageHeading>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <section aria-labelledby="apex-preferences-heading" className={cardClass}>
          <h2 id="apex-preferences-heading" className="text-base font-bold">Preferences</h2>
          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            <Preference label="Appearance" options={appearanceOptions} value={portalDarkMode} onChange={setPortalDarkMode}
              disabled={Boolean(appearanceLocked)} description={appearanceLocked ? 'Appearance is set by the website theme.' : 'Choose light or dark mode for this browser.'} />
            <Preference label="Desktop sidebar" options={sidebarOptions} value={sidebarCollapsed} onChange={onSidebarChange}
              description="Show navigation labels or use a compact icon rail." />
          </div>
        </section>
        {availableOptions.length > 0 && <section aria-labelledby="apex-management-settings-heading" className={`${cardClass} space-y-2`}>
          <h2 id="apex-management-settings-heading" className="text-base font-bold">Management settings</h2>
          <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
            {availableOptions.map(({ view, label, description, Icon }) => (
              <li key={view}>
                <button type="button" onClick={() => onSelectView(view)}
                  className={`flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-slate-50 dark:hover:bg-zinc-900 ${focusClass}`}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className={`block ${descriptionClass}`}>{description}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-500 dark:text-zinc-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>}
        {canUse('dashboard-content') && <DashboardLinksSettings className={`${cardClass} space-y-4 xl:col-span-2`} />}
        {canManageAdministrators && <section aria-labelledby="apex-administrators-heading" className={`${cardClass} space-y-3`}>
          <h2 id="apex-administrators-heading" className="text-base font-bold">Website administrators</h2>
          <WebsiteAdministratorSettings />
        </section>}
        {canManageWebsite && <>
          <section aria-labelledby="apex-favicon-heading" className={`${cardClass} space-y-3`}>
            <h2 id="apex-favicon-heading" className="text-base font-bold">Website favicon</h2>
            <FaviconSettings />
          </section>
          <section aria-labelledby="apex-search-visibility-heading" className={`${cardClass} space-y-3`}>
            <h2 id="apex-search-visibility-heading" className="text-base font-bold">Search engine visibility</h2>
            <SearchVisibilitySettings />
          </section>
        </>}
      </div>
    </section>
  );
}
