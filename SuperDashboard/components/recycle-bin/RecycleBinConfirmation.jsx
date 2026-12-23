import RecycleRecordConfirmation from './RecycleRecordConfirmation';

export default function RecycleBinConfirmation({ bin, restoreMessage, purgeMessage }) {
  if (!bin.target) return null;
  const { item, action } = bin.target;
  return <RecycleRecordConfirmation label={item.name} action={action} message={action === 'restore' ? restoreMessage : purgeMessage}
    onClose={bin.closeConfirmation} onConfirm={bin.confirmAction} />;
}
