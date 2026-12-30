import { BookOpen, Clock, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';

const chromeTone = (darkMode) => darkMode
  ? 'bg-[#2b2b2b] text-zinc-100 border-zinc-700'
  : 'bg-[#bdbdbd] text-slate-900 border-white/70';

export function MockExamHeader({
  title, section, timer, counter, questionTimer, darkMode, isFullscreen, onFullscreen, onThemeChange, children,
}) {
  return (
    <>
      <header className={`flex min-h-12 shrink-0 items-center justify-between gap-3 border-b px-4 py-1 sm:px-6 ${chromeTone(darkMode)}`}>
        <h1 className="line-clamp-2 min-w-0 text-sm font-medium [overflow-wrap:anywhere] sm:line-clamp-1 sm:text-base" title={title}>NinetyPTE - {title}</h1>
        {timer && (
          <div className="shrink-0 text-right text-[11px] font-medium leading-tight tabular-nums">
            <p className="flex items-center justify-end gap-1.5">
              <Clock aria-hidden="true" className="size-3 opacity-80" />
              <span>Time Remaining <strong className={darkMode ? 'text-[#4dd0e1]' : 'text-[#0c6c8a]'}>{timer}</strong></span>
            </p>
            {questionTimer && <p className="mt-0.5">Question <strong>{questionTimer}</strong></p>}
            {counter && <p className="mt-0.5 flex items-center justify-end gap-1.5"><BookOpen aria-hidden="true" className="size-3 opacity-75" />{counter}</p>}
          </div>
        )}
      </header>
      <div className="flex min-h-10 shrink-0 items-center justify-between gap-3 bg-[#00738e] px-4 text-white sm:px-6">
        <span className="min-w-0 truncate text-xs font-medium">{section}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {children}
          {onFullscreen && <button type="button" onClick={onFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="grid h-11 w-10 cursor-pointer place-items-center rounded-sm hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white">
            {isFullscreen ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
          </button>}
          {onThemeChange && <button type="button" onClick={onThemeChange}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="grid h-11 w-10 cursor-pointer place-items-center rounded-sm hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white">
            {darkMode ? <Sun aria-hidden="true" className="size-4 text-amber-200" /> : <Moon aria-hidden="true" className="size-4" />}
          </button>}
        </div>
      </div>
    </>
  );
}

export function MockExamFooter({ darkMode, onExit, onNext, nextLabel, exitLabel = 'Save & Exit', exitDisabled, nextDisabled, children }) {
  return (
    <footer className={`flex min-h-12 shrink-0 items-stretch justify-between border-t ${chromeTone(darkMode)}`}>
      <div className="flex shrink-0 items-center border-r border-white/70 px-2 sm:border-r-2 sm:px-5">
        <button type="button" onClick={onExit} disabled={exitDisabled}
          className={`min-h-9 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium shadow-2xs transition disabled:cursor-default disabled:opacity-50 sm:px-4 ${darkMode
            ? 'border-zinc-500 bg-zinc-700 text-zinc-100 hover:bg-zinc-600'
            : 'border-slate-300 bg-[#e9e9e9] text-slate-700 hover:bg-white'}`}>
          {exitLabel}
        </button>
      </div>
      <div className="flex min-w-0 flex-1 items-center px-2 text-[11px] sm:px-4">{children}</div>
      {onNext && <div className="flex shrink-0 items-center border-l border-white/70 px-2 sm:border-l-2 sm:px-6">
        <button type="button" onClick={onNext} disabled={nextDisabled}
          className="min-h-9 min-w-18 cursor-pointer rounded-full border border-[#0b4a7b] bg-linear-to-b from-[#49a0c4] to-[#125a82] px-3 py-1 text-xs font-bold text-white shadow-sm transition hover:from-[#3d92b6] hover:to-[#0d4c6e] disabled:cursor-default disabled:opacity-50 sm:min-w-[84px] sm:px-5">
          {nextLabel}
        </button>
      </div>}
    </footer>
  );
}
