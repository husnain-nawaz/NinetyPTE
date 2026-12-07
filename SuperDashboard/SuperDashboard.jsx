import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Globe, LogOut, Megaphone, Menu, Moon, Palette, ShieldCheck, Sun } from 'lucide-react';
import { usePortal } from '../PTEDashboard/shared/portalContext';
import { clearUserSession, getStoredUser } from '../frontend/src/utils/auth';
import AiScoringPanel from './components/AiScoringPanel';
import MediaLibrary from './components/MediaLibrary';
import QuestionBankManager from './components/QuestionBankManager';
import SuperAdminSidebar from './components/SuperAdminSidebar';
import SuperOverviewPanel from './components/SuperOverviewPanel';
import PromotionsManagerPanel from './components/promotions/PromotionsManagerPanel';
import ThemeManagerPanel from './components/theme/ThemeManagerPanel';
import UsersDirectoryPanel from './components/UsersDirectoryPanel';
import { PRACTICE_SKILL_GROUPS } from './data/practiceTasksMeta';
import { fetchAiScoringStatus, fetchQuestionSummary } from './services/superAdminApi';

/**
 * SuperDashboard — Super Admin workspace with sidebar navigation for managing
 * PTE Academic & Core practice questions (text/audio/images/answers) and AI scoring.
 */
export default function SuperDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { portalDarkMode: darkMode, setPortalDarkMode } = usePortal();
  const user = getStoredUser() || {};

  const selectedSkill = searchParams.get('skill');
  const selectedTaskSlug = searchParams.get('task');
  const requestedView = searchParams.get('view');
  const validTask = PRACTICE_SKILL_GROUPS.some((group) => group.skill === selectedSkill &&
    group.tasks.some((task) => task.slug === selectedTaskSlug));
  const activeView = requestedView === 'users' || requestedView === 'library' || requestedView === 'ai-scoring' ||
    requestedView === 'promotions' || requestedView === 'theme' ||
    (requestedView === 'questions' && validTask) ? requestedView : 'overview';
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [summaryCounts, setSummaryCounts] = useState({ academic: [], core: [] });
  const [aiStatus, setAiStatus] = useState(null);

  const refreshMetadata = useCallback(async () => {
    try {
      const [summary, status] = await Promise.all([
        fetchQuestionSummary().catch(() => ({ academic: [], core: [] })),
        fetchAiScoringStatus().catch(() => null),
      ]);
      setSummaryCounts(summary || { academic: [], core: [] });
      if (status) setAiStatus(status);
    } catch {
      // Ignore background metadata fetch errors
    }
  }, []);

  useEffect(() => {
    refreshMetadata();
  }, [refreshMetadata]);

  const setActiveView = (view) => setSearchParams(view === 'overview' ? {} : { view });
  const handleSelectTask = (skill, task) => setSearchParams({ view: 'questions', skill, task });

  const handleLogout = () => {
    clearUserSession();
    navigate('/login');
  };

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        darkMode ? 'bg-[#090b0f] text-zinc-100' : 'bg-slate-50 text-slate-800'
      }`}
    >
      {/* Super Admin Topbar */}
      <header
        className={`h-16 border-b px-4 sm:px-6 flex items-center justify-between shadow-xs transition-colors ${
          darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open admin sidebar"
            className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-zinc-700 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <Link to="/" className="inline-flex items-center hover:opacity-85 transition">
            <span className={`text-xl font-black tracking-tight ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              ninety<span className="text-cyan-500 font-extrabold">pte</span>
            </span>
          </Link>
          <span className="inline-flex items-center gap-1 text-[11px] bg-slate-900 text-white px-2.5 py-0.5 rounded font-bold uppercase tracking-wider ml-1 border border-zinc-700/70">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
            Super Admin
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveView('promotions')}
            aria-label="Promotional Modals"
            aria-pressed={activeView === 'promotions'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              activeView === 'promotions'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                : darkMode
                  ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                  : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Promotions</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('theme')}
            aria-label="Website Theme"
            aria-pressed={activeView === 'theme'}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              activeView === 'theme'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                : darkMode
                  ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                  : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Theme</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalDarkMode((prev) => !prev)}
            aria-label="Toggle dark mode"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-cyan-300 hover:border-cyan-400'
                : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
          </button>

          <Link
            to="/dashboard"
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-zinc-200 hover:text-cyan-300 hover:border-cyan-400'
                : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Student Portal</span>
          </Link>

          <div className={`hidden md:flex items-center gap-2 text-xs ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>
            <div className="w-7 h-7 rounded-full bg-slate-900 text-cyan-300 flex items-center justify-center font-bold border border-zinc-700">
              H
            </div>
            <span className={`font-semibold ${darkMode ? 'text-white' : 'text-slate-800'}`}>{user.email}</span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-zinc-200 hover:text-rose-400 hover:border-rose-500/60'
                : 'border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50'
            }`}
            title="Log out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <SuperAdminSidebar
          darkMode={darkMode}
          activeView={activeView}
          selectedSkill={selectedSkill}
          selectedTaskSlug={selectedTaskSlug}
          summaryCounts={summaryCounts}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onSelectOverview={() => setActiveView('overview')}
          onSelectUsers={() => setActiveView('users')}
          onSelectAiScoring={() => setActiveView('ai-scoring')}
          onSelectLibrary={() => setActiveView('library')}
          onSelectPromotions={() => setActiveView('promotions')}
          onSelectTheme={() => setActiveView('theme')}
          onSelectTask={handleSelectTask}
        />

        <main className="min-w-0 flex-1 overflow-y-auto p-5 sm:p-8">
          <div className="max-w-5xl mx-auto">
            {activeView === 'overview' && (
              <SuperOverviewPanel
                darkMode={darkMode}
                summaryCounts={summaryCounts}
                aiStatus={aiStatus}
                onSelectTask={handleSelectTask}
                onSelectAiScoring={() => setActiveView('ai-scoring')}
                onSelectPromotions={() => setActiveView('promotions')}
                onSelectTheme={() => setActiveView('theme')}
              />
            )}

            {activeView === 'users' && <UsersDirectoryPanel darkMode={darkMode} />}

            {activeView === 'ai-scoring' && <AiScoringPanel darkMode={darkMode} />}

            {activeView === 'promotions' && <PromotionsManagerPanel darkMode={darkMode} />}

            {activeView === 'theme' && <ThemeManagerPanel darkMode={darkMode} />}

            {activeView === 'library' && (
              <section aria-labelledby="library-heading" className="space-y-5">
                <h1 id="library-heading" className="text-2xl font-extrabold">Library</h1>
                <MediaLibrary />
              </section>
            )}

            {activeView === 'questions' && (
              <QuestionBankManager
                key={`${selectedSkill}-${selectedTaskSlug}`}
                darkMode={darkMode}
                skill={selectedSkill}
                taskSlug={selectedTaskSlug}
                onDataChanged={refreshMetadata}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
