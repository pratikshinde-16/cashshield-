import { useMemo } from 'react';
import { formatDisplayDate, formatINR } from '../../engine/formatters.ts';
import type {
  ForecastResult,
  ManualLeverChoice,
  RescueLever,
  RescuePlanResult,
} from '../../engine/types.ts';
import { Card } from '../ui/Primitives.tsx';
import { RescueMiniCurveCard } from './RescueMiniCurveCard.tsx';

export function RescueLeversPanel({
  forecast,
  safetyBuffer,
  rescuePlan,
  manualChoices,
  onUpdateManualChoice,
}: {
  forecast: ForecastResult;
  safetyBuffer: number;
  rescuePlan: RescuePlanResult;
  manualChoices: ManualLeverChoice[];
  onUpdateManualChoice: (choice: ManualLeverChoice) => void;
}) {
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

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <RescueMiniCurveCard
        forecast={forecast}
        safetyBuffer={safetyBuffer}
        rescuePlan={rescuePlan}
      />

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
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
  );
}
