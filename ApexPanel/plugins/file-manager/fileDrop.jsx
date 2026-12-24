import { Upload } from 'lucide-react';
export { useFileDrop } from '../../../frontend/src/hooks/useFileDrop';

export function FileDropOverlay({ label }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-1 z-30 grid place-items-center rounded-xl border-2 border-dashed border-teal-500 bg-teal-50/90 text-teal-900 dark:border-teal-400 dark:bg-teal-950/95 dark:text-teal-100">
      <div className="flex items-center gap-3 rounded-xl bg-white px-5 py-3 text-sm font-bold shadow-lg dark:bg-zinc-900">
        <Upload className="size-5" />
        {label}
      </div>
    </div>
  );
}
