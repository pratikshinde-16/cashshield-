import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  formatCompactINR,
  formatDisplayDate,
  formatINR,
} from '../engine/formatters.ts';
import type { ForecastResult, RescuePlanResult } from '../engine/types.ts';
import { Badge } from './ui/Primitives.tsx';

export function ExecutiveBanner({
  forecast,
  safetyBuffer,
  summaryText,
  rescuePlan,
  isRescueActive,
  onRunCheapestRescue,
}: {
  forecast: ForecastResult;
  safetyBuffer: number;
  summaryText: string;
  rescuePlan: RescuePlanResult | null;
  isRescueActive: boolean;
  onRunCheapestRescue: () => void;
}) {
  const { crunch } = forecast;

  const isCrunch = crunch.status === 'crunch';
  const isBufferBreach = crunch.status === 'buffer_breach';

  const containerStyle = isCrunch
    ? 'border-rose-300 bg-gradient-to-r from-rose-50 via-white to-rose-50/40'
    : isBufferBreach
      ? 'border-amber-300 bg-gradient-to-r from-amber-50 via-white to-amber-50/40'
      : 'border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-emerald-50/40';

  const badgeTone = isCrunch ? 'rose' : isBufferBreach ? 'amber' : 'emerald';
  const badgeIcon = isCrunch ? (
    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
  ) : isBufferBreach ? (
    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
  ) : (
    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
  );

  const badgeLabel = isCrunch
    ? 'CASH CRUNCH DETECTED'
    : isBufferBreach
      ? 'SAFETY BUFFER BREACH'
      : '60-DAY HEALTHY';

  const headline =
    isCrunch && crunch.firstNegativeDate
      ? `CASH CRUNCH: ${formatCompactINR(crunch.peakShortfall)} peak shortfall starting ${formatDisplayDate(crunch.firstNegativeDate)} (Day ${crunch.firstNegativeDayIndex ?? 0})`
      : isBufferBreach && crunch.firstBufferBreachDate
        ? `BUFFER BREACH: Drops below ${formatINR(safetyBuffer)} floor on ${formatDisplayDate(crunch.firstBufferBreachDate)} (Low: ${formatCompactINR(crunch.lowestRealisticPoint.balance)})`
        : `HEALTHY CASHFLOW: Minimum 60-day balance stays at ${formatCompactINR(crunch.lowestRealisticPoint.balance)} (above ${formatCompactINR(safetyBuffer)} buffer)`;

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Executive liquidity status"
      className={`rounded-xl border p-4 sm:p-5 shadow-sm ${containerStyle}`}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={badgeTone} icon={badgeIcon}>
              {badgeLabel}
            </Badge>
            {isRescueActive && rescuePlan && (
              <Badge
                tone="blue"
                icon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Rescue Overlay Active · After-Min:{' '}
                {formatCompactINR(rescuePlan.afterMinBalance)}
              </Badge>
            )}
          </div>
          <h1 className="text-base sm:text-lg font-bold text-slate-900 tabular-nums">
            {headline}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-700">
            {summaryText}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRunCheapestRescue}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>
              {isRescueActive ? 'View Active Rescue Plan' : 'Run Cheapest Rescue'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
