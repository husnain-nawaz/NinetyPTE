import { Archive, ArrowLeft } from 'lucide-react';
import { recycleButton } from './recycleBinStyles';

export default function RecycleBinToggle({ active, onClick, disabled, className = recycleButton, backLabel = 'Back to list' }) {
  const Icon = active ? ArrowLeft : Archive;
  const label = active ? backLabel : 'Recycle Bin';
  return (
    <button type="button" data-apex-action="recycle-bin" title={label} className={`${className} max-sm:size-11 max-sm:justify-center max-sm:px-0`} onClick={onClick} disabled={disabled}>
      <Icon aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">{label}</span>
    </button>
  );
}
