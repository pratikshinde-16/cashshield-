import { formatINR } from '../../engine/formatters.ts';
import type { RescuePlanResult } from '../../engine/types.ts';
import { Card } from '../ui/Primitives.tsx';

export function RoiComparisonCards({
  rescuePlan,
  safetyBuffer,
}: {
  rescuePlan: RescuePlanResult;
  safetyBuffer: number;
}) {
  return (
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
  );
}
