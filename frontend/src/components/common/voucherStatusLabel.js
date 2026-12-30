export function voucherStatusLabel(status) {
  if (status === 'pending') return 'Awaiting issue';
  return status ? status[0].toUpperCase() + status.slice(1) : 'Inactive';
}
