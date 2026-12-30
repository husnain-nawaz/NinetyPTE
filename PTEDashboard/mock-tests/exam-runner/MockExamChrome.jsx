import { BookOpen, Clock, Maximize2, Minimize2, Moon, Sun } from 'lucide-react';

const chromeTone = (darkMode) => darkMode
  ? 'bg-[#2b2b2b] text-zinc-100 border-zinc-700'
  : 'bg-[#bdbdbd] text-slate-900 border-white/70';

export function MockExamHeader({
  title, section, timer, counter, darkMode, isFullscreen, onFullscreen, onThemeChange, children,
}) {
  return (
    <>
      <header className={`h-11 px-4 sm:px-6 flex items-center justify-between border-b shrink-0 ${chromeTone(darkMode)}`}>
        <h1 className="text-sm sm:text-base font-medium truncate" title={title}>NinetyPTE - {title}</h1>
        {timer && (
          <div className="text-right text-[11px] leading-tight shrink-0">
            <p className="inline-flex items-center justify-end gap-1.5 font-medium">
              <Clock aria-hidden="true" className="w-3 h-3 opacity-80" />
              <span>Time Remaining:{' '}
                <span className={`font-semibold ${darkMode ? 'text-[#4dd0e1]' : 'text-[#0c6c8a]'}`}>{timer}</span>
              </span>
            </p>
            {counter && <p className="flex items-center justify-end gap-1.5 font-medium mt-0.5">
              <BookOpen aria-hidden="true" className="w-3 h-3 opacity-75" />{counter}
            </p>}
          </div>
        )}
      </header>
      <div className="h-9 bg-[#00738e] text-white px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
        <span className="text-[11px] font-medium opacity-95 truncate">{section}</span>
        <div className="flex items-center gap-3.5">
          {children}
          {onFullscreen && <button type="button" onClick={onFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="text-white hover:opacity-80 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-white">
            {isFullscreen ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
          </button>}
          {onThemeChange && <button type="button" onClick={onThemeChange}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className={`hover:opacity-85 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${darkMode ? 'text-[#facc15]' : 'text-white'}`}>
            {darkMode ? <Sun aria-hidden="true" className="w-4 h-4" /> : <Moon aria-hidden="true" className="w-4 h-4" />}
          </button>}
        </div>
      </div>
    </>
  );
}

export function MockExamFooter({ darkMode, onExit, onNext, nextLabel, exitLabel = 'Save & Exit', exitDisabled, nextDisabled, children }) {
  return (
    <footer className={`h-12 flex items-stretch justify-between border-t shrink-0 ${chromeTone(darkMode)}`}>
      <div className="border-r-2 border-white/85 px-4 sm:px-5 flex items-center shrink-0">
        <button type="button" onClick={onExit} disabled={exitDisabled}
          className={`rounded-full border px-4 py-1 text-xs font-medium shadow-2xs transition cursor-pointer disabled:cursor-default disabled:opacity-50 ${darkMode
            ? 'border-zinc-500 bg-zinc-700 text-zinc-100 hover:bg-zinc-600'
            : 'border-slate-300 bg-[#e9e9e9] text-slate-600 hover:bg-white'}`}>
          {exitLabel}
        </button>
      </div>
      <div className="flex-1 px-4 flex items-center text-[11px] opacity-80 truncate">{children}</div>
      {onNext && <div className="border-l-2 border-white/85 px-4 sm:px-6 flex items-center shrink-0">
        <button type="button" onClick={onNext} disabled={nextDisabled}
          className="min-w-[84px] rounded-full border border-[#0b4a7b] bg-linear-to-b from-[#49a0c4] to-[#125a82] hover:from-[#3d92b6] hover:to-[#0d4c6e] px-5 py-1 text-xs font-bold text-white shadow-sm disabled:cursor-default disabled:opacity-50 cursor-pointer transition">
          {nextLabel}
        </button>
      </div>}
    </footer>
  );
}
