import { Link, useNavigate } from 'react-router-dom';
import { Globe, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';
import { usePortal } from '../PTEDashboard/shared/portalContext';
import { clearUserSession, getStoredUser } from '../frontend/src/utils/auth';

/**
 * SuperDashboard — dedicated Super Admin workspace for managing the upper public
 * website pages and layout (separate from the student PTEDashboard portal).
 * Intentionally blank scaffold ready to be molded to requirements.
 */
export default function SuperDashboard() {
  const navigate = useNavigate();
  const { portalDarkMode: darkMode, setPortalDarkMode } = usePortal();
  const user = getStoredUser() || {};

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
        className={`h-16 border-b px-6 flex items-center justify-between shadow-xs transition-colors ${
          darkMode ? 'bg-[#0d0f12] border-zinc-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <Link to="/" className="inline-flex items-center hover:opacity-85 transition">
            <span
              className={`text-xl font-black tracking-tight ${
                darkMode ? 'text-white' : 'text-slate-900'
              }`}
            >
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
            onClick={() => setPortalDarkMode((prev) => !prev)}
            aria-label="Toggle dark mode"
            title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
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
            to="/"
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
              darkMode
                ? 'border-zinc-700 bg-[#1a1f28] text-zinc-200 hover:text-cyan-300 hover:border-cyan-400'
                : 'border-slate-200 text-slate-600 hover:text-cyan-700 hover:border-cyan-200 hover:bg-cyan-50'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>View Website</span>
          </Link>

          <div className={`flex items-center gap-2 text-xs ${darkMode ? 'text-zinc-300' : 'text-slate-600'}`}>
            <div className="w-7 h-7 rounded-full bg-slate-900 text-cyan-300 flex items-center justify-center font-bold border border-zinc-700">
              H
            </div>
            <span className={`font-semibold hidden sm:inline ${darkMode ? 'text-white' : 'text-slate-800'}`}>
              {user.email}
            </span>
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

      {/* Blank Workspace for SuperDashboard */}
      <main className="flex-1 p-6 sm:p-10">
        <div
          className={`max-w-7xl mx-auto h-full min-h-[420px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-8 text-center ${
            darkMode ? 'border-zinc-800 bg-[#14171c]' : 'border-slate-300 bg-white/60'
          }`}
        >
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-cyan-400 flex items-center justify-center mb-3 shadow-xs border border-zinc-700/70">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-slate-700'}`}>
            SuperDashboard is ready.
          </p>
          <p className={`text-xs mt-1 max-w-md ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
            Exclusive control workspace for the upper public website pages (outside PTEDashboard). Only accessible to Super Admin.
          </p>
        </div>
      </main>
    </div>
  );
}
