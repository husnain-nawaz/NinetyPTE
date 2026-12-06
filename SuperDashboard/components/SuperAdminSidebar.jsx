import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Cpu,
  Headphones,
  LayoutDashboard,
  Library,
  Mic,
  PenTool,
  X,
} from 'lucide-react';
import { PRACTICE_SKILL_GROUPS } from '../data/practiceTasksMeta';

const SKILL_ICONS = {
  speaking: Mic,
  writing: PenTool,
  reading: BookOpen,
  listening: Headphones,
};

/**
 * Super Admin sidebar navigation organizing Overview, Gemini AI Scoring,
 * and every PTE Practice task grouped by skill.
 */
export default function SuperAdminSidebar({
  darkMode,
  activeView,
  selectedSkill,
  selectedTaskSlug,
  summaryCounts = {},
  mobileOpen = false,
  onCloseMobile,
  onSelectOverview,
  onSelectAiScoring,
  onSelectLibrary,
  onSelectTask,
}) {
  const [expandedSkills, setExpandedSkills] = useState({
    speaking: true,
    writing: true,
    reading: activeView === 'questions' && selectedSkill === 'reading',
    listening: activeView === 'questions' && selectedSkill === 'listening',
  });

  const toggleSkill = (skill) => {
    setExpandedSkills((prev) => ({ ...prev, [skill]: !prev[skill] }));
  };

  const countMap = {};
  for (const row of summaryCounts.combined || []) {
    countMap[`${row.skill}/${row.taskSlug}`] = Number(row.total || 0);
  }

  const navContent = (
    <div className="flex flex-col h-full">
      <div
        className={`px-4 py-3.5 border-b flex items-center justify-between ${
          darkMode ? 'border-zinc-800' : 'border-slate-200'
        }`}
      >
        <span
          className={`text-[11px] font-extrabold uppercase tracking-wider ${
            darkMode ? 'text-zinc-400' : 'text-slate-500'
          }`}
        >
          Admin Navigation
        </span>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden p-1 rounded hover:bg-slate-200/50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-3 space-y-1.5 overflow-y-auto flex-1">
        <button
          type="button"
          onClick={() => {
            onSelectOverview();
            onCloseMobile?.();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeView === 'overview'
              ? 'bg-cyan-500/15 text-cyan-500 border border-cyan-500/30'
              : darkMode
                ? 'text-zinc-300 hover:bg-zinc-800/70'
                : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" />
          <span>Overview</span>
        </button>

        <button
          type="button"
          aria-current={activeView === 'library' ? 'page' : undefined}
          onClick={() => {
            onSelectLibrary();
            onCloseMobile?.();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeView === 'library'
              ? 'bg-cyan-500/15 text-cyan-500 border border-cyan-500/30'
              : darkMode
                ? 'text-zinc-300 hover:bg-zinc-800/70'
                : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Library className="w-4 h-4 shrink-0" />
          <span>Library</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectAiScoring();
            onCloseMobile?.();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeView === 'ai-scoring'
              ? 'bg-cyan-500/15 text-cyan-500 border border-cyan-500/30'
              : darkMode
                ? 'text-zinc-300 hover:bg-zinc-800/70'
                : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Cpu className="w-4 h-4 shrink-0" />
          <span>AI Scoring (Gemini)</span>
        </button>

        <div className="pt-3 pb-1 px-2">
          <p
            className={`text-[10px] font-extrabold uppercase tracking-wider ${
              darkMode ? 'text-zinc-500' : 'text-slate-400'
            }`}
          >
            Practice Question Bank
          </p>
        </div>

        {PRACTICE_SKILL_GROUPS.map((group) => {
          const Icon = SKILL_ICONS[group.skill] || BookOpen;
          const isOpen = Boolean(expandedSkills[group.skill]);
          return (
            <div key={group.skill} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleSkill(group.skill)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  darkMode
                    ? 'text-zinc-200 hover:bg-zinc-800/60'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-3.5 h-3.5 text-cyan-500" />
                  <span>{group.label}</span>
                </span>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                )}
              </button>

              {isOpen && (
                <div className="pl-4 space-y-0.5">
                  {group.tasks.map((task) => {
                    const isSelected =
                      activeView === 'questions' &&
                      selectedSkill === group.skill &&
                      selectedTaskSlug === task.slug;
                    const count = countMap[`${group.skill}/${task.slug}`] || 0;
                    return (
                      <button
                        key={`${group.skill}-${task.slug}`}
                        type="button"
                        onClick={() => {
                          onSelectTask(group.skill, task.slug);
                          onCloseMobile?.();
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer text-left ${
                          isSelected
                            ? 'bg-cyan-500 text-white shadow-2xs'
                            : darkMode
                              ? 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">{task.title}</span>
                        {count > 0 && (
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                              isSelected
                                ? 'bg-white/25 text-white'
                                : darkMode
                                  ? 'bg-zinc-800 text-cyan-400'
                                  : 'bg-cyan-50 text-cyan-700'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:flex lg:flex-col w-72 shrink-0 border-r ${
          darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={onCloseMobile} />
          <aside
            className={`relative z-10 w-72 max-w-[85vw] h-full border-r shadow-2xl ${
              darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
            }`}
          >
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
