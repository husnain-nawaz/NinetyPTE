import { useId } from 'react';
import { ArrowLeft, Eye, Save } from 'lucide-react';

export const promotionPanel = 'min-w-0 rounded-2xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#14171c]';
export const promotionInput = 'block min-h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-600/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-500';
export const promotionPrimary = 'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-50';
export const promotionSecondary = 'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:cursor-default disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800';

export default function PromotionEditorLayout({
  title, sections, section, onSectionChange, saving, saveDisabled, saveLabel, onSave, onCancel,
  error, previewOpen, onTogglePreview, preview, children,
}) {
  const headingId = useId();
  const selected = sections.find(({ id }) => id === section);

  return (
    <section aria-labelledby={headingId} className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded text-sm font-medium text-slate-600 hover:text-cyan-700 focus-visible:outline-2 focus-visible:outline-cyan-600 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-cyan-300"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to promotions
          </button>
          <h1 id={headingId} className="text-2xl font-bold tracking-tight break-words text-slate-950 sm:text-3xl dark:text-white">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onTogglePreview} aria-pressed={previewOpen} className={promotionSecondary}>
            <Eye aria-hidden="true" className="size-4" />
            {previewOpen ? 'Hide preview' : 'Preview'}
          </button>
          <button type="button" onClick={onSave} disabled={saving || saveDisabled} className={promotionPrimary}>
            <Save aria-hidden="true" className="size-4" />
            {saving ? 'Saving…' : saveLabel}
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>
      )}

      {previewOpen && preview}

      <div className="grid items-start gap-4 md:grid-cols-[10rem_minmax(0,1fr)] lg:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Editor sections" className={`${promotionPanel} grid grid-cols-2 gap-1 p-2 sm:grid-cols-4 md:grid-cols-1`}>
          {sections.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSectionChange(id)}
              aria-current={section === id ? 'true' : undefined}
              className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-600 aria-current:bg-cyan-50 aria-current:text-cyan-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:aria-current:bg-cyan-400/10 dark:aria-current:text-cyan-200"
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </button>
          ))}
        </nav>

        <fieldset disabled={saving} className={`${promotionPanel} space-y-5 p-4 sm:p-6`}>
          <legend className="sr-only">{selected.label}</legend>
          <h2 className="text-lg font-semibold tracking-tight text-slate-950 dark:text-white">{selected.label}</h2>
          {children}
        </fieldset>
      </div>
    </section>
  );
}
