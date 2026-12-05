import { BookOpen, Headphones, Mic, PenLine } from 'lucide-react';
import { SKILL_THEME } from './questionSearchCatalog';

const SKILL_ICONS = {
  speaking: Mic,
  writing: PenLine,
  reading: BookOpen,
  listening: Headphones,
};

/**
 * Four-column single-select task radio grid matching Speaking, Writing, Reading, and Listening modules.
 */
export default function SearchModuleSelector({ columns, selectedTaskKey, onSelectTask }) {
  return (
    <section aria-label="Module filter" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
      {columns.map(({ skill, items }) => {
        const theme = SKILL_THEME[skill] || SKILL_THEME.speaking;
        const Icon = SKILL_ICONS[skill] || Mic;

        return (
          <div key={skill} className="space-y-3">
            <div className="flex items-center gap-2.5 pb-1">
              <span
                className={`size-9 rounded-full border-2 ${theme.border} ${theme.badgeBg} text-white flex items-center justify-center shrink-0 shadow-2xs`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <h2 className={`text-base font-bold ${theme.text}`}>{theme.label}</h2>
            </div>

            <ul className="space-y-2.5">
              {items.map((item) => {
                const active = selectedTaskKey === item.key;
                return (
                  <li key={item.key}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSelectTask(item.key)}
                      className="group w-full flex items-center gap-2.5 text-left cursor-pointer py-0.5"
                    >
                      <span
                        className={`size-3.5 rounded-full border flex items-center justify-center shrink-0 transition ${
                          active
                            ? 'border-[#ef8a52] bg-white'
                            : 'border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-900 group-hover:border-[#ef8a52]/70'
                        }`}
                      >
                        {active && <span className="size-2 rounded-full bg-[#ef8a52]" />}
                      </span>
                      <span
                        className={`text-[11px] sm:text-xs tracking-wide uppercase transition ${
                          active
                            ? 'font-bold text-slate-900 dark:text-zinc-50'
                            : 'font-semibold text-slate-600 dark:text-zinc-300 group-hover:text-slate-900 dark:group-hover:text-zinc-100'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
