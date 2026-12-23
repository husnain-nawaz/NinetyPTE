import { ArrowLeft, Trash2 } from 'lucide-react';
import { recycleButton } from './recycleBinStyles';

export default function RecycleBinToggle({ active, onClick, disabled, className = recycleButton }) {
  const Icon = active ? ArrowLeft : Trash2;
  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>
      <Icon aria-hidden="true" className="size-4" /> {active ? 'Back to list' : 'Recycle Bin'}
    </button>
  );
}
