import { Check, Pencil, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { getRoyalSapphireDarkBrand } from '../../../frontend/src/theme/themePresets';
import PermanentDeleteButton from '../recycle-bin/PermanentDeleteButton';

/**
 * Miniature dual Light + Dark preview card for built-in templates and saved custom themes.
 */
export default function ThemeTemplateCard({
  theme,
  badgeLabel,
  isActive,
  darkMode,
  busy,
  onApply,
  onCustomize,
  onDelete,
  onRestore,
  onPurge,
}) {
  const tokens = theme.tokens || {};
  const darkBrand = getRoyalSapphireDarkBrand(theme.id, tokens);

  return (
    <div
      className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition ${
        isActive
          ? 'border-cyan-500 ring-2 ring-cyan-500/20'
          : darkMode
            ? 'border-zinc-800 bg-[#14171c] hover:border-zinc-700'
            : 'border-slate-200 bg-white hover:border-slate-300'
      } ${darkMode && isActive ? 'bg-[#14171c]' : !darkMode && isActive ? 'bg-white' : ''}`}
    >
      <div className="space-y-3">
        {/* Dual Light + Dark mini preview strip */}
        <div className="grid grid-cols-2 gap-2">
          {/* Light preview */}
          <div
            className="rounded-xl border border-slate-200/80 p-2 overflow-hidden"
            style={{ backgroundColor: tokens.lightBg || '#f8fafc' }}
          >
            <div
              className="h-2.5 rounded-md mb-2"
              style={{
                background: `linear-gradient(90deg, ${tokens.navbarFrom}, ${tokens.navbarVia}, ${tokens.navbarTo})`,
              }}
            />
            <div
              className="rounded-md p-1.5 border border-slate-200/70 space-y-1.5"
              style={{ backgroundColor: tokens.lightSurface || '#ffffff' }}
            >
              <div className="h-1.5 w-10 rounded-full" style={{ backgroundColor: tokens.secondary }} />
              <div className="flex items-center justify-between gap-1">
                <span className="h-2.5 w-8 rounded-full" style={{ backgroundColor: tokens.primary }} />
                <span className="text-[8px] font-bold text-slate-400">Light</span>
              </div>
            </div>
          </div>

          {/* Dark preview */}
          <div
            className="rounded-xl p-2 overflow-hidden border"
            style={{
              backgroundColor: tokens.darkCanvas || '#090b0f',
              borderColor: tokens.darkBorder || '#252b37',
            }}
          >
            <div
              className="h-2.5 rounded-md mb-2"
              style={{
                background: `linear-gradient(90deg, ${tokens.navbarFrom}, ${tokens.navbarVia}, ${tokens.navbarTo})`,
              }}
            />
            <div
              className="rounded-md p-1.5 border space-y-1.5"
              style={{
                backgroundColor: tokens.darkSurface || '#14171c',
                borderColor: tokens.darkBorder || '#252b37',
              }}
            >
              <div className="h-1.5 w-10 rounded-full" style={{ backgroundColor: darkBrand?.darkAccent ?? tokens.darkAccent }} />
              <div className="flex items-center justify-between gap-1">
                <span className="h-2.5 w-8 rounded-full" style={{ backgroundColor: darkBrand?.primary ?? tokens.primary }} />
                <span className="text-[8px] font-bold" style={{ color: tokens.darkMutedText || '#94a3b8' }}>
                  Dark
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className={`text-sm font-extrabold truncate ${darkMode ? 'text-white' : 'text-slate-900'}`}>
                {theme.name}
              </h3>
              {badgeLabel && (
                <span
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    darkMode ? 'bg-zinc-800 text-zinc-300' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  {badgeLabel}
                </span>
              )}
            </div>
            {theme.description && (
              <p className={`text-[11px] mt-1 line-clamp-2 ${darkMode ? 'text-zinc-400' : 'text-slate-500'}`}>
                {theme.description}
              </p>
            )}
          </div>

          {isActive && (
            <span className="inline-flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-500 border border-cyan-500/30 text-[10px] font-extrabold">
              <Check className="w-3 h-3" />
              Active
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          disabled={busy || isActive}
          onClick={() => (onRestore || onApply)(theme)}
          aria-haspopup={onRestore ? 'dialog' : undefined}
          aria-label={onRestore ? `Restore ${theme.name}` : undefined}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:cursor-default ${
            isActive
              ? 'bg-cyan-500/15 text-cyan-500 border border-cyan-500/30'
              : 'bg-cyan-500 hover:bg-cyan-600 text-white'
          } disabled:opacity-80`}
        >
          {onRestore && <RotateCcw aria-hidden="true" className="size-3.5" />}
          {onRestore ? 'Restore' : isActive ? 'Applied' : 'Apply Theme'}
        </button>
        {onPurge && <PermanentDeleteButton label={theme.name} disabled={busy} onClick={() => onPurge(theme)} />}

        {!onRestore && <button
          type="button"
          disabled={busy}
          aria-haspopup="dialog"
          onClick={() => onCustomize(theme)}
          title="Open in the custom theme builder"
          className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
            darkMode
              ? 'border-zinc-700 text-zinc-300 hover:border-cyan-400 hover:text-cyan-300'
              : 'border-slate-200 text-slate-700 hover:border-cyan-400 hover:text-cyan-700'
          }`}
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>Edit</span>
        </button>}

        {!onRestore && onDelete && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(theme)}
            title="Delete custom theme"
            aria-label={`Delete ${theme.name}`}
            className={`inline-flex items-center justify-center p-2 rounded-xl border text-xs transition cursor-pointer ${
              darkMode
                ? 'border-zinc-700 text-zinc-400 hover:text-rose-400 hover:border-rose-500/50'
                : 'border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-300'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
