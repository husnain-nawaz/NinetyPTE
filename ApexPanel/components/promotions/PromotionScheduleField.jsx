import { toDatetimeLocalValue } from '../../../frontend/src/promotions/promoPresets';
import AdminDateRangeField from '../AdminDateRangeField';

export default function PromotionScheduleField({ startsAt, endsAt, onChange }) {
  const dateFrom = toDatetimeLocalValue(startsAt).slice(0, 10);
  const dateThrough = toDatetimeLocalValue(endsAt).slice(0, 10);

  function applyDates(from, through) {
    onChange({
      startsAt: from ? new Date(`${from}T00:00:00.000`).toISOString() : '',
      endsAt: through ? new Date(`${through}T23:59:59.999`).toISOString() : '',
    });
  }

  return (
    <div className="max-w-xl">
      <AdminDateRangeField
        title="Schedule dates"
        dateFrom={dateFrom}
        dateThrough={dateThrough}
        onRangeChange={applyDates}
        emptyLabel="No date limit"
        allowReapply
      />
    </div>
  );
}
