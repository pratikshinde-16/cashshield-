import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  Landmark,
  ShieldAlert,
  TrendingDown,
  Wallet,
} from 'lucide-react';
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
} from '../engine/formatters.ts';
import type {
  BuyerGrade,
  ForecastResult,
  RescuePlanResult,
  RiskAnalysisResult,
  ScenarioApplication,
  ScenarioId,
} from '../engine/types.ts';
import { Badge, Card } from './ui/Primitives.tsx';

interface ChartPoint {
  dayIndex: number;
  date: string;
  shortDate: string;
  expectedBalance: number;
  realisticBalance: number;
  rescuedBalance?: number;
  gstPayable: number;
  outputGst: number;
  itcApplied: number;
  expectedInflow: number;
  realisticInflow: number;
  realisticOutflow: number;
  eventsSummary: Array<{
    label: string;
    amount: number;
    direction: 'inflow' | 'outflow';
  }>;
}

const GRADE_TONE: Record<BuyerGrade, 'emerald' | 'blue' | 'amber' | 'rose'> = {
  A: 'emerald',
  B: 'blue',
  C: 'amber',
  D: 'rose',
};

const SCENARIOS: Array<{ id: ScenarioId; label: string; hint: string }> = [
  { id: 'base', label: 'Base Reality', hint: 'Trailing buyer delays' },
  {
    id: 'top_buyer_delay',
    label: 'Top Buyer +15d Late',
    hint: 'Anchor customer shock',
  },
  {
    id: 'growth_order',
    label: 'Accept New ₹8L Order',
    hint: '-₹3L Day 3 / +₹8L Day 52',
  },
];

function CustomForecastTooltip({
  active,
  payload,
  showRescue,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  showRescue: boolean;
}) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="w-72 rounded-xl border border-slate-200 bg-white p-3.5 text-xs shadow-xl">
      <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1.5">
        <span className="font-bold text-slate-900">
          {formatDisplayDate(pt.date)}
        </span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600 tabular-nums">
          Day {pt.dayIndex}
        </span>
      </div>

      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-emerald-700 font-medium">
            <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-emerald-600" />
            Expected (Due Date)
          </span>
          <span className="font-semibold text-emerald-800">
            {formatINR(pt.expectedBalance)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-rose-700 font-medium">
            <span className="inline-block h-0.5 w-3 bg-rose-600" />
            Realistic (Delayed)
          </span>
          <span
            className={`font-bold ${pt.realisticBalance < 0 ? 'text-rose-700' : 'text-slate-900'}`}
          >
            {formatINR(pt.realisticBalance)}
          </span>
        </div>

        {showRescue && pt.rescuedBalance !== undefined && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-blue-700 font-medium">
              <span className="inline-block h-1 w-3 rounded bg-blue-700" />
              Post-Rescue
            </span>
            <span className="font-bold text-blue-800">
              {formatINR(pt.rescuedBalance)}
            </span>
          </div>
        )}
      </div>

      {pt.gstPayable > 0 && (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900 tabular-nums">
          <div className="font-semibold">GST Due (20th GSTR-3B)</div>
          <div>
            Output {formatINR(pt.outputGst)} − ITC {formatINR(pt.itcApplied)} ={' '}
            <span className="font-bold">{formatINR(pt.gstPayable)}</span>
          </div>
        </div>
      )}

      {pt.eventsSummary.length > 0 && (
        <div className="mt-2 border-t border-slate-100 pt-2 space-y-1">
          <div className="font-semibold text-slate-600 uppercase tracking-wider text-[10px]">
            Cash Movements Today
          </div>
          {pt.eventsSummary.slice(0, 5).map((ev, i) => (
            <div
              key={`${ev.label}-${i}`}
              className="flex items-center justify-between gap-2 tabular-nums"
            >
              <span className="truncate text-slate-700">{ev.label}</span>
              <span
                className={
                  ev.direction === 'inflow'
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-rose-700'
                }
              >
                {ev.direction === 'inflow' ? '+' : '-'}
                {formatINR(ev.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CashRadarTab({
  startingCash,
  safetyBuffer,
  forecast,
  risk,
  scenarioApp,
  activeScenario,
  onSelectScenario,
  onSafetyBufferChange,
  onEditStartingCash,
  rescuePlan,
  isRescueOverlayActive,
  onClearRescueOverlay,
}: {
  startingCash: number;
  safetyBuffer: number;
  forecast: ForecastResult;
  risk: RiskAnalysisResult;
  scenarioApp: ScenarioApplication;
  activeScenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  onSafetyBufferChange: (value: number) => void;
  onEditStartingCash: () => void;
  rescuePlan: RescuePlanResult | null;
  isRescueOverlayActive: boolean;
  onClearRescueOverlay: () => void;
}) {
  const showRescue = Boolean(isRescueOverlayActive && rescuePlan);

  const chartData: ChartPoint[] = forecast.daily.map((d, idx) => {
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

  const lateInvoiceCount = risk.buyerProfiles.reduce(
    (sum, b) => sum + (b.avgDelayDays > 0 ? b.unpaidInvoiceCount : 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Current Bank Cash
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(startingCash)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-600 tabular-nums">
              Buffer: {formatCompactINR(safetyBuffer)}
            </span>
            <button
              type="button"
              onClick={onEditStartingCash}
              className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Cash
            </button>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Lowest 60-Day Point
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums ${
                  forecast.crunch.lowestRealisticPoint.balance < 0
                    ? 'text-rose-700'
                    : forecast.crunch.lowestRealisticPoint.balance < safetyBuffer
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {formatINR(forecast.crunch.lowestRealisticPoint.balance)}
              </p>
            </div>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-700">
              <TrendingDown className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 tabular-nums">
              {formatDisplayDate(forecast.crunch.lowestRealisticPoint.date)} (Day{' '}
              {forecast.crunch.lowestRealisticPoint.dayIndex})
            </span>
            <Badge
              tone={
                forecast.crunch.status === 'crunch'
                  ? 'rose'
                  : forecast.crunch.status === 'buffer_breach'
                    ? 'amber'
                    : 'emerald'
              }
              icon={
                forecast.crunch.status === 'safe' ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <AlertTriangle className="h-3 w-3" />
                )
              }
            >
              {forecast.crunch.status === 'crunch'
                ? 'Crunch'
                : forecast.crunch.status === 'buffer_breach'
                  ? 'Low Buffer'
                  : 'Safe'}
            </Badge>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Cash Locked in Late Bills
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
                {formatINR(forecast.cashLockedInLateBills)}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
              <CalendarClock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 text-xs text-slate-600 tabular-nums">
            {lateInvoiceCount} delayed open invoices
            {forecast.cashDelayedBeyond60Days > 0
              ? ` · ${formatCompactINR(forecast.cashDelayedBeyond60Days)} pushed >60d`
              : ''}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Next GST Hit (20th)
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
                {forecast.nextGstHit
                  ? formatINR(forecast.nextGstHit.netGstPayable)
                  : '₹0'}
              </p>
            </div>
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-700">
              <Landmark className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 text-xs text-slate-600 tabular-nums">
            {forecast.nextGstHit
              ? `${formatDisplayDate(forecast.nextGstHit.date)} · Out ${formatCompactINR(forecast.nextGstHit.outputGst)} − ITC ${formatCompactINR(forecast.nextGstHit.itcApplied)}`
              : 'No 20th GST due in window'}
          </div>
        </Card>
      </div>

      {/* Interactive Control Strip */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                1-Click Stress-Test Scenarios
              </span>
              {scenarioApp.badgeText && (
                <Badge tone="amber">{scenarioApp.badgeText}</Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {SCENARIOS.map((sc) => {
                const active = activeScenario === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectScenario(sc.id)}
                    className={`rounded-lg border px-3.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? 'border-blue-700 bg-blue-50 text-blue-900 ring-1 ring-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{sc.label}</div>
                    <div className="text-[11px] text-slate-500">{sc.hint}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-600">{scenarioApp.description}</p>
          </div>

          <div className="w-full lg:w-80 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="safety-buffer-slider"
                className="text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Safety Buffer Floor
              </label>
              <span className="text-sm font-bold text-amber-800 tabular-nums">
                {formatINR(safetyBuffer)}
              </span>
            </div>
            <input
              id="safety-buffer-slider"
              type="range"
              min={0}
              max={500000}
              step={25000}
              value={safetyBuffer}
              onChange={(e) => onSafetyBufferChange(Number(e.target.value))}
              className="w-full accent-amber-600 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
              <span>₹0</span>
              <span>₹2.50L</span>
              <span>₹5.00L</span>
            </div>
          </div>
        </div>
      </Card>

      {/* Hero 60-Day Cash Flow Survival Chart */}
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
                  className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-700 hover:bg-blue-100"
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

        <div className="h-[340px] sm:h-[380px] w-full" aria-label="60-day cash flow survival chart">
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
                content={<CustomForecastTooltip showRescue={showRescue} />}
              />

              {/* Zero Solvency Line */}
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

              {/* Safety Buffer Line */}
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

              {/* Cash Crash Date Pin */}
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

              {/* 20th-of-Month Net GST Markers */}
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
      </Card>

      {/* Buyer Risk & Concentration Panel */}
      <div className="space-y-4">
        {risk.concentrationWarning && (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-xl border border-rose-300 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-rose-900">
                    Buyer Concentration Risk Alert
                  </span>
                  <Badge tone="rose">
                    {risk.concentrationLevel.toUpperCase()}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-rose-800">
                  {risk.concentrationWarning}
                </p>
              </div>
            </div>
            <div className="text-xs font-semibold text-rose-900 tabular-nums shrink-0">
              Grade C/D Exposure: {risk.gradeCDExposurePercent.toFixed(1)}% (
              {formatCompactINR(risk.gradeCDExposureAmount)})
            </div>
          </div>
        )}

        <Card className="overflow-hidden">
          <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Buyer Credit Reliability &amp; Exposure Scorecard
              </h2>
              <p className="text-xs text-slate-600">
                Deterministic A–D grading based on trailing 3 settled invoices
              </p>
            </div>
            <div className="text-xs font-medium text-slate-600 tabular-nums">
              Total Open Receivables:{' '}
              <span className="font-bold text-slate-900">
                {formatINR(risk.totalOpenReceivables)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-5 py-3">Buyer</th>
                  <th className="px-4 py-3">Credit Grade</th>
                  <th className="px-4 py-3">Avg Delay (Last 3)</th>
                  <th className="px-4 py-3 text-right">Open Exposure</th>
                  <th className="px-4 py-3 text-right">Share %</th>
                  <th className="px-5 py-3">Agreement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {risk.buyerProfiles.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-8 text-center text-sm text-slate-500"
                    >
                      No buyers configured yet. Add buyers and invoices in the
                      Ledger &amp; Data Manager tab.
                    </td>
                  </tr>
                ) : (
                  risk.buyerProfiles.map((bp) => (
                    <tr key={bp.buyerId} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">
                          {bp.buyerName}
                        </div>
                        <div className="text-xs text-slate-500">
                          {bp.contactName} · {bp.unpaidInvoiceCount} open invoice(s)
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          tone={GRADE_TONE[bp.grade]}
                          icon={
                            bp.grade === 'A' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : bp.grade === 'D' ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )
                          }
                        >
                          Grade {bp.grade} · {bp.gradeLabel}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums">
                        <div className="font-semibold text-slate-900">
                          +{bp.avgDelayDays} days
                        </div>
                        <div className="text-xs text-slate-500">
                          Trailing: [{bp.lastThreeDelays.join('d, ')}d]
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold text-slate-900 tabular-nums">
                        {formatINR(bp.unpaidExposure)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <span
                          className={`font-semibold ${
                            bp.sharePercent >= 40
                              ? 'text-rose-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {bp.sharePercent.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-700">
                        {bp.creditTermsLabel}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
