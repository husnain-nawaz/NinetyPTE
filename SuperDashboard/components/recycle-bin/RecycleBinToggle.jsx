import { ArrowLeft, Trash2 } from 'lucide-react';
import { recycleButton } from './recycleBinStyles';

export default function RecycleBinToggle({ active, onClick, disabled, className = recycleButton }) {
  const Icon = active ? ArrowLeft : Trash2;
  const label = active ? 'Back to list' : 'Recycle Bin';
  return (
    <button type="button" title={label} className={`${className} max-sm:size-11 max-sm:justify-center max-sm:px-0`} onClick={onClick} disabled={disabled}>
      <Icon aria-hidden="true" className="size-4" /><span className="sr-only sm:not-sr-only">{label}</span>
    </button>
  );
}
