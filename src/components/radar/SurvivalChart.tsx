import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatCompactINR,
  formatDisplayDate,
  formatINR,
  formatShortDate,
} from '../../engine/formatters.ts';
import type { ForecastResult, RescuePlanResult } from '../../engine/types.ts';
import { Card } from '../ui/Primitives.tsx';
import { SurvivalChartSrTable } from './SurvivalChartSrTable.tsx';
import {
  SurvivalChartTooltip,
  type SurvivalChartPoint,
} from './SurvivalChartTooltip.tsx';

export function SurvivalChart({
  startingCash,
  safetyBuffer,
  forecast,
  rescuePlan,
  isRescueOverlayActive,
  onClearRescueOverlay,
}: {
  startingCash: number;
  safetyBuffer: number;
  forecast: ForecastResult;
  rescuePlan: RescuePlanResult | null;
  isRescueOverlayActive: boolean;
  onClearRescueOverlay: () => void;
}) {
  const showRescue = Boolean(isRescueOverlayActive && rescuePlan);

  const chartData: SurvivalChartPoint[] = forecast.daily.map((d, idx) => {
    const rescuePt = showRescue ? rescuePlan?.rescuedDaily[idx] : undefined;
    return {
      dayIndex: d.dayIndex,
      date: d.date,
      shortDate: formatShortDate(d.date),
      expectedBalance: d.expectedBalance,
      realisticBalance: d.realisticBalance,
      rescuedBalance: rescuePt?.rescuedBalance,
      gstPayable: d.gstEvent?.netGstPayable ?? 0,
      outputGst: d.gstEvent?.outputGst ?? 0,
      itcApplied: d.gstEvent?.itcApplied ?? 0,
      expectedInflow: d.expectedInflow,
      realisticInflow: d.realisticInflow,
      realisticOutflow: d.realisticOutflow,
      eventsSummary: d.realisticEvents.map((e) => ({
        label: e.label,
        amount: e.amount,
        direction: e.direction,
      })),
    };
  });

  const gstMarkerDates = forecast.gstEvents
    .filter((g) => g.netGstPayable > 0)
    .map((g) => ({
      shortDate: formatShortDate(g.date),
      netGst: g.netGstPayable,
    }));

  const crunchShortDate = forecast.crunch.firstNegativeDate
    ? formatShortDate(forecast.crunch.firstNegativeDate)
    : null;

  const day60Point = forecast.daily[forecast.daily.length - 1];
  const chartAriaLabel = `60-day cash flow survival chart from ${formatDisplayDate(forecast.referenceDate)} to ${formatDisplayDate(forecast.horizonEndDate)}. Starting cash ${formatINR(startingCash)}. Lowest realistic balance is ${formatINR(forecast.crunch.lowestRealisticPoint.balance)} on ${formatDisplayDate(forecast.crunch.lowestRealisticPoint.date)} (Day ${forecast.crunch.lowestRealisticPoint.dayIndex}), versus safety buffer ${formatINR(safetyBuffer)}. Day 60 realistic balance is ${formatINR(day60Point?.realisticBalance ?? 0)}.`;

  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            60-Day Cash-Flow Survival Projection
          </h2>
          <p className="text-xs text-slate-600">
            Comparing nominal due-date expectations vs. actual buyer-delay reality
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-emerald-600" />
            Expected (Due Date)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-rose-800">
            <span className="inline-block h-0.5 w-5 bg-rose-600" />
            Realistic (Delayed)
          </span>
          {showRescue && (
            <span className="inline-flex items-center gap-2 font-semibold text-blue-800">
              <span className="inline-block h-1 w-5 rounded bg-blue-700" />
              Post-Rescue
              <button
                type="button"
                onClick={onClearRescueOverlay}
                className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-700 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Hide
              </button>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dotted border-amber-600" />
            Buffer ({formatCompactINR(safetyBuffer)})
          </span>
        </div>
      </div>

      <div
        role="img"
        aria-label={chartAriaLabel}
        className="h-[340px] sm:h-[380px] w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 18, right: 16, left: 8, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis
              dataKey="shortDate"
              tick={{ fontSize: 11, fill: '#475569' }}
              interval={6}
            />
            <YAxis
              tickFormatter={(v: number) => formatCompactINR(v)}
              tick={{ fontSize: 11, fill: '#475569' }}
              width={72}
            />
            <Tooltip
              content={<SurvivalChartTooltip showRescue={showRescue} />}
            />

            <ReferenceLine
              y={0}
              stroke="#0F172A"
              strokeWidth={1.5}
              label={{
                value: '₹0 Solvency',
                position: 'insideBottomLeft',
                fill: '#0F172A',
                fontSize: 11,
                fontWeight: 600,
              }}
            />

            {safetyBuffer > 0 && (
              <ReferenceLine
                y={safetyBuffer}
                stroke="#D97706"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `Safety Buffer (${formatCompactINR(safetyBuffer)})`,
                  position: 'insideTopRight',
                  fill: '#B45309',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
            )}

            {crunchShortDate && (
              <ReferenceLine
                x={crunchShortDate}
                stroke="#DC2626"
                strokeDasharray="3 3"
                label={{
                  value: `Crunch (${crunchShortDate})`,
                  position: 'top',
                  fill: '#B91C1C',
                  fontSize: 11,
                  fontWeight: 700,
                }}
              />
            )}

            {gstMarkerDates.map((gm) => (
              <ReferenceLine
                key={gm.shortDate}
                x={gm.shortDate}
                stroke="#D97706"
                strokeDasharray="2 3"
                label={{
                  value: `GST (${formatCompactINR(gm.netGst)})`,
                  position: 'insideTopRight',
                  fill: '#92400E',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            ))}

            <Line
              type="monotone"
              dataKey="expectedBalance"
              name="Expected (Due Date)"
              stroke="#059669"
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              dataKey="realisticBalance"
              name="Realistic (Delayed)"
              stroke="#DC2626"
              strokeWidth={2.75}
              dot={false}
              activeDot={{ r: 5 }}
            />
            {showRescue && (
              <Line
                type="monotone"
                dataKey="rescuedBalance"
                name="Post-Rescue Balance"
                stroke="#1D4ED8"
                strokeWidth={3}
                dot={false}
                activeDot={{ r: 6 }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <SurvivalChartSrTable
        startingCash={startingCash}
        safetyBuffer={safetyBuffer}
        forecast={forecast}
        rescuePlan={rescuePlan}
        showRescue={showRescue}
      />
    </Card>
  );
}
