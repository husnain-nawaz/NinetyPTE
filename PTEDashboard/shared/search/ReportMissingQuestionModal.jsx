import { useState } from 'react';
import { X } from 'lucide-react';

/**
 * Modal letting students submit a missing exam question report from the Question Search page.
 */
export default function ReportMissingQuestionModal({ defaultTaskTitle = '', onClose, onSubmitted }) {
  const [taskName, setTaskName] = useState(defaultTaskTitle);
  const [examVenue, setExamVenue] = useState('');
  const [details, setDetails] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!details.trim()) return;
    onSubmitted?.({
      taskName: taskName.trim(),
      examVenue: examVenue.trim(),
      details: details.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Report New Question"
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#181c23] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#45d0c7] px-5 py-3 text-white flex items-center justify-between">
          <span className="w-6" />
          <h3 className="text-sm sm:text-base font-extrabold">Report New Question</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report modal"
            className="w-6 h-6 rounded-full bg-white text-[#45d0c7] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-zinc-200 block">
              Module / Task
            </label>
            <input
              type="text"
              value={taskName}
              onChange={(e) => setTaskName(e.target.value)}
              placeholder="e.g. Read Aloud"
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 dark:bg-zinc-900 px-3.5 py-2 text-xs sm:text-sm text-slate-700 dark:text-zinc-100 focus:outline-none focus:border-[#45d0c7]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-zinc-200 block">
              Exam Venue / Date (optional)
            </label>
            <input
              type="text"
              value={examVenue}
              onChange={(e) => setExamVenue(e.target.value)}
              placeholder="e.g. Pearson Center, Dec 2026"
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 dark:bg-zinc-900 px-3.5 py-2 text-xs sm:text-sm text-slate-700 dark:text-zinc-100 focus:outline-none focus:border-[#45d0c7]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-zinc-200 block">
              Question Title or Memory <span className="text-rose-500">(Required)</span>
            </label>
            <textarea
              rows={4}
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share keywords, title, or what you remember from the exam..."
              className="w-full rounded-lg border border-slate-200 dark:border-zinc-700 dark:bg-zinc-900 px-3.5 py-2 text-xs sm:text-sm text-slate-700 dark:text-zinc-100 focus:outline-none focus:border-[#45d0c7]"
            />
          </div>

          <div className="flex justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-slate-300 dark:border-zinc-600 px-6 py-2 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-full bg-[#45d0c7] hover:bg-[#32b9b0] px-7 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Submit Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
