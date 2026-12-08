import { useMemo } from 'react';
import { Lock } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatCompactINR,
  formatINR,
  formatShortDate,
} from '../../engine/formatters.ts';
import { NON_DEFERRABLE_CATEGORIES } from '../../engine/forecast.ts';
import type { ForecastResult, RescuePlanResult } from '../../engine/types.ts';
import { Card } from '../ui/Primitives.tsx';

export function RescueMiniCurveCard({
  forecast,
  safetyBuffer,
  rescuePlan,
}: {
  forecast: ForecastResult;
  safetyBuffer: number;
  rescuePlan: RescuePlanResult;
}) {
  const lockedBills = useMemo(() => {
    const seen = new Set<string>();
    return forecast.scheduledBills.filter((occ) => {
      if (!NON_DEFERRABLE_CATEGORIES.has(occ.category) && occ.isDeferrable) {
        return false;
      }
      if (seen.has(occ.billId)) return false;
      seen.add(occ.billId);
      return !occ.isDeferrable;
    });
  }, [forecast.scheduledBills]);

  const miniChartData = useMemo(
    () =>
      forecast.daily.map((pt, idx) => ({
        shortDate: formatShortDate(pt.date),
        before: pt.realisticBalance,
        after:
          rescuePlan.rescuedDaily[idx]?.rescuedBalance ?? pt.realisticBalance,
      })),
    [forecast.daily, rescuePlan.rescuedDaily]
  );

  const miniChartLabel = `Before and after rescue cash curve. Unrescued minimum balance ${formatINR(rescuePlan.beforeMinBalance)}, post-rescue minimum balance ${formatINR(rescuePlan.afterMinBalance)}.`;

  return (
    <Card className="p-5 xl:col-span-5">
      <h3 className="text-sm font-bold text-slate-900">
        Before vs. After Cash Curve
      </h3>
      <p className="mb-3 text-xs text-slate-600">
        Red: Unrescued Realistic · Blue: Post-Rescue Projection
      </p>
      <div role="img" aria-label={miniChartLabel} className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={miniChartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis
              dataKey="shortDate"
              tick={{ fontSize: 10, fill: '#475569' }}
              interval={10}
            />
            <YAxis
              tickFormatter={(v: number) => formatCompactINR(v)}
              tick={{ fontSize: 10, fill: '#475569' }}
              width={64}
            />
            <Tooltip
              formatter={(value: number) => formatINR(value)}
              labelClassName="font-bold text-xs"
            />
            <ReferenceLine y={0} stroke="#0F172A" strokeWidth={1} />
            <ReferenceLine
              y={safetyBuffer}
              stroke="#D97706"
              strokeDasharray="3 3"
            />
            <Line
              type="monotone"
              dataKey="before"
              name="Before Rescue"
              stroke="#DC2626"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="after"
              name="After Rescue"
              stroke="#1D4ED8"
              strokeWidth={2.5}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800">
          <Lock className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          <span>Locked Obligations (Never Deferred)</span>
        </div>
        <p className="mb-2 text-[11px] text-slate-600">
          Payroll, Rent, Bank EMIs, Utilities, and Statutory GST are strictly
          protected from automated or manual deferral.
        </p>
        <div className="space-y-1 text-xs tabular-nums">
          {lockedBills.map((b) => (
            <div
              key={b.billId}
              className="flex items-center justify-between text-slate-700"
            >
              <span className="truncate">{b.title}</span>
              <span className="font-semibold shrink-0">
                {formatINR(b.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
