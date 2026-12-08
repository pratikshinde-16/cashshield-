import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Mail,
  MessageSquare,
  Printer,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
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
  formatDisplayDate,
  formatINR,
  formatShortDate,
} from '../engine/formatters.ts';
import { NON_DEFERRABLE_CATEGORIES } from '../engine/forecast.ts';
import type {
  ComplianceAnalysisResult,
  ForecastResult,
  ManualLeverChoice,
  MessageTone,
  RescueLever,
  RescueOutcome,
  RescuePlanResult,
} from '../engine/types.ts';
import { Badge, Card } from './ui/Primitives.tsx';

const OUTCOME_META: Record<
  RescueOutcome,
  { label: string; tone: 'emerald' | 'blue' | 'amber' | 'slate' }
> = {
  full_buffer: { label: 'Full Buffer Restored', tone: 'emerald' },
  solvency_only: { label: 'Solvency Restored (Below Buffer)', tone: 'blue' },
  partial: { label: 'Partial Mitigation — Capital Gap Remains', tone: 'amber' },
  not_needed: { label: 'Already Safe — No Rescue Needed', tone: 'slate' },
};

const TONE_LABELS: Record<MessageTone, string> = {
  polite: 'Polite Nudge',
  firm: 'Firm Reminder',
  formal_43bh: 'Formal 43B(h) Notice',
};

export function RescuePlannerTab({
  forecast,
  safetyBuffer,
  rescuePlan,
  isManualMode,
  manualChoices,
  compliance,
  onComputeAutoRescue,
  onResetRescue,
  onUpdateManualChoice,
  onExportForecastCsv,
  onPrintReport,
  onNotify,
}: {
  forecast: ForecastResult;
  safetyBuffer: number;
  rescuePlan: RescuePlanResult;
  isManualMode: boolean;
  manualChoices: ManualLeverChoice[];
  compliance: ComplianceAnalysisResult;
  onComputeAutoRescue: () => void;
  onResetRescue: () => void;
  onUpdateManualChoice: (choice: ManualLeverChoice) => void;
  onExportForecastCsv: () => void;
  onPrintReport: () => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(
    () => compliance.reports[0]?.invoiceId ?? ''
  );
  const [selectedTone, setSelectedTone] = useState<MessageTone>('polite');

  const activeReport = useMemo(() => {
    return (
      compliance.reports.find((r) => r.invoiceId === selectedInvoiceId) ??
      compliance.reports[0] ??
      null
    );
  }, [compliance.reports, selectedInvoiceId]);

  // Group available levers by targetKey so user sees 1 row per invoice/bill
  const leverTargets = useMemo(() => {
    const grouped = new Map<string, RescueLever[]>();
    for (const lever of rescuePlan.availableLevers) {
      const arr = grouped.get(lever.targetKey) ?? [];
      arr.push(lever);
      grouped.set(lever.targetKey, arr);
    }
    return Array.from(grouped.entries()).map(([targetKey, variants]) => ({
      targetKey,
      variants,
      primary: variants[0]!,
    }));
  }, [rescuePlan.availableLevers]);

  const choiceMap = useMemo(() => {
    const map = new Map<string, ManualLeverChoice>();
    for (const c of manualChoices) {
      map.set(c.targetKey, c);
    }
    return map;
  }, [manualChoices]);

  // Deduplicated non-deferrable obligations for display with Lock icon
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
        after: rescuePlan.rescuedDaily[idx]?.rescuedBalance ?? pt.realisticBalance,
      })),
    [forecast.daily, rescuePlan.rescuedDaily]
  );

  const outcomeMeta = OUTCOME_META[rescuePlan.outcome];

  const handleCopy = async (text: string, channel: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied ${channel} message to clipboard.`);
    } catch {
      onNotify('Clipboard copy blocked — please select and copy manually.', 'amber');
    }
  };

  return (
    <div className="space-y-6">
      {/* Auto-Pilot Rescue Hero Bar */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Cheapest Rescue Plan Optimizer
              </h2>
              <Badge tone={outcomeMeta.tone}>{outcomeMeta.label}</Badge>
              {isManualMode && <Badge tone="indigo">Custom Manual Mix</Badge>}
            </div>
            <p className="text-xs text-slate-600">
              Evaluates early-payment invoice discounts and deferrable supplier
              bills to protect payroll, EMI, rent, and GST at the lowest rupee
              cost.
            </p>
            {rescuePlan.outcome === 'partial' && (
              <p className="text-xs font-semibold text-amber-800 tabular-nums">
                Remaining Shortfall: {formatINR(rescuePlan.remainingShortfall)}{' '}
                — Additional working capital or customer collection acceleration
                is required beyond available levers.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onComputeAutoRescue}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Sparkles className="h-4 w-4" />
              Compute Cheapest Rescue Plan
            </button>
            <button
              type="button"
              onClick={onResetRescue}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Plan
            </button>
            <button
              type="button"
              onClick={onExportForecastCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="h-4 w-4" />
              Forecast CSV
            </button>
            <button
              type="button"
              onClick={onPrintReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Printer className="h-4 w-4" />
              Print / PDF Report
            </button>
          </div>
        </div>
      </Card>

      {/* ROI Comparison Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 border-rose-200 bg-rose-50/30">
          <p className="text-xs font-semibold uppercase tracking-wider text-rose-800">
            Cost of Doing Nothing
          </p>
          <p className="mt-1.5 text-2xl font-bold text-rose-900 tabular-nums">
            {formatINR(rescuePlan.costOfDoingNothing)}
          </p>
          <div className="mt-3 space-y-1.5 border-t border-rose-200/70 pt-3 text-xs text-slate-700 tabular-nums">
            <div className="flex justify-between">
              <span>Emergency 24% Bridge Interest</span>
              <span className="font-semibold">
                {formatINR(rescuePlan.doingNothing.emergencyBridgeInterest)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>EMI Bounce &amp; Penal Charges</span>
              <span className="font-semibold">
                {formatINR(
                  rescuePlan.doingNothing.emiBounceCharges +
                    rescuePlan.doingNothing.emiPenalInterest
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span>GST Late Interest &amp; ₹50/d Fee</span>
              <span className="font-semibold">
                {formatINR(
                  rescuePlan.doingNothing.gstLateInterest +
                    rescuePlan.doingNothing.gstLateFee
                )}
              </span>
            </div>
            {rescuePlan.doingNothing.bufferErosionCost > 0 && (
              <div className="flex justify-between">
                <span>Safety Buffer Strain</span>
                <span className="font-semibold">
                  {formatINR(rescuePlan.doingNothing.bufferErosionCost)}
                </span>
              </div>
            )}
          </div>
        </Card>

        <Card className="p-5 border-blue-200 bg-blue-50/30">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-800">
            Cost of Rescue Plan
          </p>
          <p className="mt-1.5 text-2xl font-bold text-blue-900 tabular-nums">
            {formatINR(rescuePlan.costOfRescue)}
          </p>
          <div className="mt-3 space-y-1.5 border-t border-blue-200/70 pt-3 text-xs text-slate-700 tabular-nums">
            {rescuePlan.actions.length === 0 ? (
              <p className="text-slate-600">
                No rescue levers currently applied.
              </p>
            ) : (
              rescuePlan.actions.map((act) => (
                <div key={act.id} className="flex justify-between gap-2">
                  <span className="truncate">{act.label}</span>
                  <span className="font-semibold shrink-0">
                    {formatINR(act.cost)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-5 border-emerald-300 bg-emerald-50/60">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
            Net Cash Protected / Saved
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-900 tabular-nums">
            {formatINR(rescuePlan.netSavings)}
          </p>
          <div className="mt-3 space-y-1.5 border-t border-emerald-200 pt-3 text-xs text-emerald-950 tabular-nums">
            <div className="flex justify-between">
              <span>Unrescued Min Balance</span>
              <span className="font-semibold text-rose-700">
                {formatINR(rescuePlan.beforeMinBalance)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Rescued Min Balance</span>
              <span className="font-bold text-emerald-800">
                {formatINR(rescuePlan.afterMinBalance)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Safety Buffer Target</span>
              <span className="font-semibold">{formatINR(safetyBuffer)}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Before vs After Mini Chart + Manual Lever Controls */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="p-5 xl:col-span-5">
          <h3 className="text-sm font-bold text-slate-900">
            Before vs. After Cash Curve
          </h3>
          <p className="mb-3 text-xs text-slate-600">
            Red: Unrescued Realistic · Blue: Post-Rescue Projection
          </p>
          <div className="h-64 w-full">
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

          {/* Locked Non-Deferrable Guardrail List */}
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800">
              <Lock className="h-3.5 w-3.5 text-slate-600" />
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

        <Card className="p-5 xl:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Interactive Rescue Levers (Manual Override)
              </h3>
              <p className="text-xs text-slate-600">
                Toggle early-payment invoice discounts or supplier bill splits
                to simulate custom rescue mixes live
              </p>
            </div>
          </div>

          {leverTargets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              No eligible early-pay invoices or deferrable supplier bills are
              available in this forecast window.
            </div>
          ) : (
            <div className="space-y-3">
              {leverTargets.map(({ targetKey, primary }) => {
                const choice = choiceMap.get(targetKey);
                const enabled = Boolean(choice?.enabled);
                const activeAction = rescuePlan.actions.find(
                  (a) => a.targetKey === targetKey
                );

                return (
                  <div
                    key={targetKey}
                    className={`rounded-xl border p-3.5 transition ${
                      enabled
                        ? 'border-blue-300 bg-blue-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) =>
                            onUpdateManualChoice({
                              targetKey,
                              enabled: e.target.checked,
                              discountRatePercent:
                                choice?.discountRatePercent ??
                                primary.discountRatePercent ??
                                1.5,
                              splitPercent:
                                choice?.splitPercent ??
                                primary.splitPercent ??
                                100,
                            })
                          }
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {primary.type === 'early_discount'
                              ? `Accelerate ${primary.invoiceId} (${primary.buyerName})`
                              : primary.label.replace(/Defer (50%|100%) of /, '')}
                          </div>
                          <div className="text-xs text-slate-600 tabular-nums">
                            {activeAction
                              ? `${activeAction.detail} · Moved ${formatDisplayDate(activeAction.originalDate)} → ${formatDisplayDate(activeAction.newDate)}`
                              : `${primary.detail} · Base amount: ${formatINR(primary.amountAffected)}`}
                          </div>
                        </div>
                      </label>

                      <div className="flex items-center gap-3 shrink-0">
                        {primary.type === 'early_discount' ? (
                          <div className="flex items-center gap-1.5">
                            <label
                              htmlFor={`rate-${targetKey}`}
                              className="text-xs font-medium text-slate-600"
                            >
                              Discount:
                            </label>
                            <select
                              id={`rate-${targetKey}`}
                              value={
                                choice?.discountRatePercent ??
                                primary.discountRatePercent ??
                                1.5
                              }
                              onChange={(e) =>
                                onUpdateManualChoice({
                                  targetKey,
                                  enabled: true,
                                  discountRatePercent: Number(e.target.value),
                                })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                            >
                              <option value={1}>1.0%</option>
                              <option value={1.5}>1.5%</option>
                              <option value={2}>2.0%</option>
                              <option value={2.5}>2.5%</option>
                              <option value={3}>3.0%</option>
                              <option value={4}>4.0%</option>
                              <option value={5}>5.0%</option>
                            </select>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <label
                              htmlFor={`split-${targetKey}`}
                              className="text-xs font-medium text-slate-600"
                            >
                              Deferral:
                            </label>
                            <select
                              id={`split-${targetKey}`}
                              value={choice?.splitPercent ?? 100}
                              onChange={(e) =>
                                onUpdateManualChoice({
                                  targetKey,
                                  enabled: true,
                                  splitPercent:
                                    Number(e.target.value) === 50 ? 50 : 100,
                                })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                            >
                              <option value={50}>50% Split</option>
                              <option value={100}>100% Full</option>
                            </select>
                          </div>
                        )}

                        <span className="min-w-[74px] text-right text-xs font-bold text-slate-800 tabular-nums">
                          {activeAction
                            ? formatINR(activeAction.cost)
                            : formatINR(primary.cost)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* MSME Section 43B(h) Legal Shield & Follow-Up Generator */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  MSME Section 43B(h) &amp; MSMED Act Shield
                </h2>
                <Badge tone={compliance.isEligibleFor43bh ? 'emerald' : 'amber'}>
                  {compliance.eligibilityHeadline}
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 max-w-4xl">
                {compliance.eligibilityNotice}
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right tabular-nums">
            <div className="text-xs text-slate-500">
              Statutory Rate (3× RBI)
            </div>
            <div className="text-sm font-bold text-slate-900">
              {compliance.annualStatutoryRatePercent.toFixed(2)}% p.a.
            </div>
            <div className="text-xs text-rose-700 font-semibold">
              Accrued Sec 16: {formatINR(compliance.totalAccruedInterest)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Statutory Urgency Table */}
          <div className="lg:col-span-6 overflow-x-auto">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Unpaid Invoices by Statutory Urgency (Click to Compose)
            </h3>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Invoice</th>
                  <th className="px-3 py-2.5">Limit</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Sec 16 Int.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {compliance.reports.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                      No unpaid invoices found.
                    </td>
                  </tr>
                ) : (
                  compliance.reports.map((rep) => {
                    const selected = activeReport?.invoiceId === rep.invoiceId;
                    return (
                      <tr
                        key={rep.invoiceId}
                        onClick={() => setSelectedInvoiceId(rep.invoiceId)}
                        className={`cursor-pointer transition ${
                          selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">
                            {rep.invoiceId}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {rep.buyerName} · {formatCompactINR(rep.totalAmount)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          <div>{rep.statutoryLimitDays}d cap</div>
                          <div className="text-[11px] text-slate-500">
                            {formatDisplayDate(rep.statutoryDueDate)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {rep.riskStatus === 'breached' ? (
                            <Badge
                              tone="rose"
                              icon={<AlertTriangle className="h-3 w-3" />}
                            >
                              Breached +{rep.daysPastStatutoryLimit}d
                            </Badge>
                          ) : rep.riskStatus === 'approaching_7d' ? (
                            <Badge tone="amber">
                              Due in {rep.daysUntilStatutoryLimit}d
                            </Badge>
                          ) : (
                            <Badge
                              tone="emerald"
                              icon={<CheckCircle2 className="h-3 w-3" />}
                            >
                              {rep.daysUntilStatutoryLimit}d left
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                          {formatINR(rep.accruedStatutoryInterest)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Message Composer Card */}
          <div className="lg:col-span-6">
            {activeReport ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Follow-Up Composer: {activeReport.invoiceId}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {activeReport.buyerName} ({activeReport.contactName}) ·{' '}
                      {formatINR(activeReport.totalAmount)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(['polite', 'firm', 'formal_43bh'] as MessageTone[]).map(
                      (tone) => {
                        const msgObj = activeReport.messages[tone];
                        const isSelected = selectedTone === tone;
                        return (
                          <button
                            key={tone}
                            type="button"
                            disabled={!msgObj.enabled}
                            title={msgObj.disabledReason ?? TONE_LABELS[tone]}
                            onClick={() => setSelectedTone(tone)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                              !msgObj.enabled
                                ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400'
                                : isSelected
                                  ? 'bg-slate-900 text-white'
                                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {TONE_LABELS[tone]}
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>

                {!compliance.isEligibleFor43bh && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      Formal 43B(h) Notice is disabled for{' '}
                      <strong>{compliance.udyamCategory}</strong> entities.
                      Switch to Udyam Micro/Small in Ledger settings if
                      applicable.
                    </span>
                  </div>
                )}

                {(() => {
                  const activeMsg = activeReport.messages[selectedTone].enabled
                    ? activeReport.messages[selectedTone]
                    : activeReport.messages.polite;
                  return (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                            <MessageSquare className="h-3.5 w-3.5" />
                            WhatsApp Draft
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(activeMsg.whatsapp, 'WhatsApp')
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <Copy className="h-3 w-3" />
                            Copy for WhatsApp
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                          {activeMsg.whatsapp}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
                            <Mail className="h-3.5 w-3.5" />
                            Email Draft
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                `Subject: ${activeMsg.emailSubject}\n\n${activeMsg.emailBody}`,
                                'Email'
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <Copy className="h-3 w-3" />
                            Copy for Email
                          </button>
                        </div>
                        <p className="mb-1 text-xs font-semibold text-slate-900">
                          Subject: {activeMsg.emailSubject}
                        </p>
                        <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                          {activeMsg.emailBody}
                        </p>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Add unpaid invoices in Ledger &amp; Data Manager to generate
                follow-up templates.
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
