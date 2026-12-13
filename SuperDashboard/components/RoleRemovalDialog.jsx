import { ShieldMinus } from 'lucide-react';
import AccountConfirmationDialog from './AccountConfirmationDialog';

export default function RoleRemovalDialog({ user, roleNames, hasAdditions, onCancel, onConfirm }) {
  const actionLabel = roleNames.length === 1 ? 'Remove role' : 'Remove roles';

  return (
    <AccountConfirmationDialog
      title={`${actionLabel}?`}
      description={<>Confirm removal from <strong className="font-semibold">{user.email}</strong>.</>}
      confirmLabel={actionLabel}
      icon={ShieldMinus}
      danger
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <ul aria-label="Roles to remove" className="list-disc space-y-1 rounded-lg bg-slate-50 py-2 pr-3 pl-8 text-sm [overflow-wrap:anywhere] dark:bg-zinc-800">
        {roleNames.map((name) => <li key={name}>{name}</li>)}
      </ul>
      {hasAdditions && <p className="text-xs text-slate-600 dark:text-zinc-400">Confirming also saves the roles you’re adding.</p>}
    </AccountConfirmationDialog>
  );
}
