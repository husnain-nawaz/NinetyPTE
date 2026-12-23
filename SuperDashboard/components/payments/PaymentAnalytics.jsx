import { useCallback, useMemo, useState } from 'react';
import { CircleDollarSign, Clock3, ReceiptText, RotateCcw } from 'lucide-react';
import { ChartSkeleton, LoadingNumber } from '../../../frontend/src/components/common/LoadingSkeleton';
import BarChart from '../../plugins/chart-js/BarChart';
import { formatAmount, formatCount, formatProvider, paymentInput, paymentStatuses, paymentSurface } from './paymentDisplay';

const chartDates = {
  day: new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' }),
  month: new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit', timeZone: 'UTC' }),
  year: new Intl.DateTimeFormat(undefined, { year: 'numeric', timeZone: 'UTC' }),
};

function bucketDate(bucket) {
  const day = bucket.length === 4 ? bucket + '-01-01' : bucket.length === 7 ? bucket + '-01' : bucket;
  return new Date(day + 'T00:00:00Z');
}

function trendBuckets(trend, period) {
  if (!trend.length) return [];
  const start = bucketDate(trend[0].period);
  const last = bucketDate(trend.at(-1).period);
  const buckets = [];
  while (start <= last) {
    buckets.push(start.toISOString().slice(0, { year: 4, month: 7, day: 10 }[period]));
    if (period === 'year') start.setUTCFullYear(start.getUTCFullYear() + 1);
    else if (period === 'month') start.setUTCMonth(start.getUTCMonth() + 1);
    else start.setUTCDate(start.getUTCDate() + 1);
  }
  return buckets;
}

function PaymentTotals({ report }) {
  const summary = report?.summary || [];
  const totals = Object.fromEntries(Object.keys(paymentStatuses).map((status) => [
    status,
    summary.filter((row) => row.status === status).reduce((count, row) => count + row.count, 0),
  ]));
  const paid = summary.filter(({ status }) => status === 'paid');
  const refunded = summary.filter(({ status }) => status === 'refunded');

  const cards = [
    { label: 'Transactions', Icon: ReceiptText, count: report ? Object.values(totals).reduce((total, count) => total + count, 0) : null, detail: formatCount(totals.failed) + ' failed' },
    { label: 'Paid', Icon: CircleDollarSign, count: totals.paid, detail: paid.map(({ amount, currency }) => formatAmount(amount, currency)).join(' · ') },
    { label: 'Pending', Icon: Clock3, count: totals.pending },
    { label: 'Refunded', Icon: RotateCcw, count: totals.refunded, detail: refunded.map(({ amount, currency }) => formatAmount(amount, currency)).join(' · ') },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map(({ label, Icon, count, detail }) => (
        <div key={label} className={paymentSurface + ' space-y-2 p-3.5 sm:p-4'}>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-zinc-300">
            <Icon aria-hidden="true" className="size-4 shrink-0 text-cyan-700 dark:text-cyan-300" />
            {label}
          </div>
          <p className="text-2xl font-bold tracking-tight tabular-nums">
            <LoadingNumber loading={!report} value={formatCount(count ?? 0)} />
          </p>
          {report && detail && <p className="text-xs font-medium text-slate-600 [overflow-wrap:anywhere] dark:text-zinc-400">{detail}</p>}
        </div>
      ))}
    </div>
  );
}

function PaymentActivity({ report, darkMode }) {
  const [measure, setMeasure] = useState('transactions');
  const [currency, setCurrency] = useState('');
  const trend = report?.trend;
  const period = report?.period || 'day';
  const currencies = (report?.summary || []).filter((row) => row.status === 'paid').map((row) => row.currency);
  const chartCurrency = currencies.includes(currency) ? currency : currencies[0];
  const money = measure === 'amount' && Boolean(chartCurrency);
  const valueFormatter = useCallback((amount) => formatAmount(amount, chartCurrency, true), [chartCurrency]);

  const chart = useMemo(() => {
    const buckets = trendBuckets(trend || [], period);
    const values = new Map(buckets.map((key) => [key, { paid: 0, pending: 0, failed: 0, refunded: 0 }]));
    for (const row of trend || []) {
      const bucket = values.get(row.period);
      if (money) {
        if (row.status === 'paid' && row.currency === chartCurrency) bucket.paid += Number(row.amount);
      } else if (Object.hasOwn(bucket, row.status)) {
        bucket[row.status] += Number(row.count);
      }
    }
    const codes = money ? ['paid'] : Object.keys(paymentStatuses);
    const series = codes.map((status) => ({
      label: money ? 'Paid amount' : paymentStatuses[status].label,
      backgroundColor: paymentStatuses[status].color,
      data: buckets.map((key) => values.get(key)[status]),
    }));
    return {
      buckets,
      captions: buckets.map((key) => chartDates[period].format(bucketDate(key))),
      series,
    };
  }, [trend, period, money, chartCurrency]);

  return (
    <section aria-labelledby="payment-activity" className={paymentSurface + ' space-y-4 p-4 sm:p-5'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="payment-activity" className="text-base font-bold">Payment activity</h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">By transaction date in UTC</p>
        </div>
        {report?.trend?.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <select aria-label="Chart measure" value={money ? 'amount' : 'transactions'} onChange={(event) => setMeasure(event.target.value)} className={paymentInput + ' w-auto!'}>
              <option value="transactions">Transactions</option>
              <option value="amount" disabled={!currencies.length}>Paid amount</option>
            </select>
            {money && currencies.length > 1 && (
              <select aria-label="Chart currency" value={chartCurrency} onChange={(event) => setCurrency(event.target.value)} className={paymentInput + ' w-auto!'}>
                {currencies.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            )}
          </div>
        )}
      </div>
      {!report ? <ChartSkeleton label="Loading payment activity" className="h-56 sm:h-64" />
        : !chart.buckets.length ? <p className="py-14 text-center text-sm text-slate-600 dark:text-zinc-400">No transactions in this view.</p>
          : (
            <>
              <BarChart
                labels={chart.captions}
                datasets={chart.series}
                darkMode={darkMode}
                stacked={!money}
                formatValue={money ? valueFormatter : undefined}
                description={money ? 'Paid amount by transaction date in ' + chartCurrency : 'Transactions by date and payment status'}
                className="h-56 sm:h-64"
              />
              <details className="text-xs">
                <summary className="cursor-pointer font-semibold text-cyan-800 dark:text-cyan-300">View chart data</summary>
                <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-zinc-800">
                  <table aria-label="Payment activity data" className="w-full min-w-max text-left tabular-nums">
                    <thead className="bg-slate-50 dark:bg-zinc-900">
                      <tr>
                        <th scope="col" className="px-3 py-2">Date</th>
                        {chart.series.map(({ label }) => <th key={label} scope="col" className="px-3 py-2">{label}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                      {chart.buckets.map((key, index) => (
                        <tr key={key}>
                          <th scope="row" className="px-3 py-2 font-medium">{chart.captions[index]}</th>
                          {chart.series.map(({ label, data }) => (
                            <td key={label} className="px-3 py-2">{money ? formatAmount(data[index], chartCurrency) : formatCount(data[index])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
    </section>
  );
}

function PaymentSources({ report, provider, onSelectProvider }) {
  const sources = report?.sources.filter((source) => !provider || source.provider === provider) || [];
  const total = sources.reduce((count, source) => count + source.count, 0);
  const leading = sources.slice(0, 7);
  const otherCount = sources.slice(7).reduce((count, source) => count + source.count, 0);
  if (otherCount) leading.push({ provider: null, count: otherCount });
  return (
    <section aria-labelledby="payment-sources" className={paymentSurface + ' space-y-4 p-4 sm:p-5'}>
      <div>
        <h2 id="payment-sources" className="text-base font-bold">Payment sources</h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">Transactions by recorded provider</p>
      </div>
      {!report ? <ChartSkeleton label="Loading payment sources" className="h-56 sm:h-64" />
        : !leading.length ? <p className="py-14 text-center text-sm text-slate-600 dark:text-zinc-400">No sources in this view.</p>
          : (
            <ul className="space-y-2">
              {leading.map(({ provider: source, count }) => {
                const label = source ? formatProvider(source) : 'Other providers';
                const labelAndBar = (
                  <>
                    <span className="flex justify-between gap-3 text-sm">
                      <span className="truncate font-semibold">{label}</span>
                      <span className="shrink-0 tabular-nums">{formatCount(count)}</span>
                    </span>
                    <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                      <span className="block h-full rounded-full bg-cyan-600 dark:bg-cyan-400" style={{ width: (count * 100 / total) + '%' }} />
                    </span>
                  </>
                );
                return (
                  <li key={source || 'other-providers'}>
                    {source ? (
                      <button
                        type="button"
                        aria-label={label + ', ' + formatCount(count) + ' transactions'}
                        aria-pressed={provider === source}
                        onClick={() => onSelectProvider(provider === source ? '' : source)}
                        className="w-full cursor-pointer space-y-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-cyan-600 aria-pressed:bg-cyan-50 dark:hover:bg-zinc-900 dark:aria-pressed:bg-cyan-400/10"
                      >
                        {labelAndBar}
                      </button>
                    ) : <div className="space-y-1.5 px-2 py-1.5">{labelAndBar}</div>}
                  </li>
                );
              })}
            </ul>
          )}
    </section>
  );
}

export default function PaymentAnalytics({ report, darkMode, provider, onSelectProvider }) {
  return (
    <>
      <PaymentTotals report={report} />
      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <PaymentActivity report={report} darkMode={darkMode} />
        <PaymentSources report={report} provider={provider} onSelectProvider={onSelectProvider} />
      </div>
    </>
  );
}
