import { X } from 'lucide-react';
import MediaLibrary from '../MediaLibrary';

/**
 * Reusable Media Library image picker modal for embedding uploaded promotional images.
 */
export default function PromoImageModal({ open, darkMode, onClose, onSelectImage }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose promotional image from Media Library"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl border p-5 shadow-2xl ${
          darkMode ? 'border-zinc-800 bg-[#0d0f12] text-zinc-100' : 'border-slate-200 bg-white text-slate-900'
        }`}
      >
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-zinc-800">
          <div>
            <h2 className="text-base font-black">Select or Upload Promotional Image</h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Images uploaded here are saved in MySQL Media Library and embedded cleanly into your promo modal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media picker"
            className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <MediaLibrary
            fixedPurpose="image"
            onSelect={(item) => {
              if (item?.fileUrl) onSelectImage(item.fileUrl);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
