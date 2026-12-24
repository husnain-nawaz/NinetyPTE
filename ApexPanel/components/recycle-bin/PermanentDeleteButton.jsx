import { Trash2 } from 'lucide-react';
import { recycleAction } from './recycleBinStyles';

export default function PermanentDeleteButton({ label, onClick, disabled }) {
  return (
    <button type="button" data-apex-action="delete" aria-haspopup="dialog" aria-label={`Delete permanently: ${label}`} title="Delete permanently"
      disabled={disabled} onClick={onClick} className={`${recycleAction} max-sm:size-11`}>
      <Trash2 aria-hidden="true" className="size-3.5" />
    </button>
  );
}
