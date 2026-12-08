import { Download, Printer, RotateCcw, Sparkles } from 'lucide-react';
import { formatINR } from '../../engine/formatters.ts';
import type { RescueOutcome, RescuePlanResult } from '../../engine/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';

const OUTCOME_META: Record<
  RescueOutcome,
  { label: string; tone: 'emerald' | 'blue' | 'amber' | 'slate' }
> = {
  full_buffer: { label: 'Full Buffer Restored', tone: 'emerald' },
  solvency_only: { label: 'Solvency Restored (Below Buffer)', tone: 'blue' },
  partial: { label: 'Partial Mitigation — Capital Gap Remains', tone: 'amber' },
  not_needed: { label: 'Already Safe — No Rescue Needed', tone: 'slate' },
};

export function RescueHeroBar({
  rescuePlan,
  isManualMode,
  onComputeAutoRescue,
  onResetRescue,
  onExportForecastCsv,
  onPrintReport,
}: {
  rescuePlan: RescuePlanResult;
  isManualMode: boolean;
  onComputeAutoRescue: () => void;
  onResetRescue: () => void;
  onExportForecastCsv: () => void;
  onPrintReport: () => void;
}) {
  const outcomeMeta = OUTCOME_META[rescuePlan.outcome];

  return (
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
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Compute Cheapest Rescue Plan
          </button>
          <button
            type="button"
            onClick={onResetRescue}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset Plan
          </button>
          <button
            type="button"
            onClick={onExportForecastCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Forecast CSV
          </button>
          <button
            type="button"
            onClick={onPrintReport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-900 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print / PDF Report
          </button>
        </div>
      </div>
    </Card>
  );
}
