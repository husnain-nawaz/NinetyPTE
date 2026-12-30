import { voucherStatusLabel } from './voucherStatusLabel';

const neutral = ['bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-zinc-300', 'bg-slate-500'];
const active = ['bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200', 'bg-emerald-500'];
const closed = ['bg-rose-50 text-rose-800 dark:bg-rose-400/10 dark:text-rose-200', 'bg-rose-500'];
const statuses = {
  pending: ['bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200', 'bg-amber-500'],
  issued: active,
  available: active,
  used: ['bg-sky-50 text-sky-800 dark:bg-sky-400/10 dark:text-sky-200', 'bg-sky-500'],
  cancelled: closed,
  revoked: closed,
};

export default function VoucherStatus({ status }) {
  const [color, dot] = statuses[status] ?? neutral;
  return <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>
    <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
    {voucherStatusLabel(status)}
  </span>;
}
