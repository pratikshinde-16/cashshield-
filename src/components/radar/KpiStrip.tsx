import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Landmark,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
  formatCompactINR,
  formatDisplayDate,
  formatINR,
} from '../../engine/formatters.ts';
import type { ForecastResult, RiskAnalysisResult } from '../../engine/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';

export function KpiStrip({
  startingCash,
  safetyBuffer,
  forecast,
  risk,
  onEditStartingCash,
}: {
  startingCash: number;
  safetyBuffer: number;
  forecast: ForecastResult;
  risk: RiskAnalysisResult;
  onEditStartingCash: () => void;
}) {
  const lateInvoiceCount = risk.buyerProfiles.reduce(
    (sum, b) => sum + (b.avgDelayDays > 0 ? b.unpaidInvoiceCount : 0),
    0
  );

  return (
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
            <Wallet className="h-5 w-5" aria-hidden="true" />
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
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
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
            <TrendingDown className="h-5 w-5" aria-hidden="true" />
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
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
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
            <CalendarClock className="h-5 w-5" aria-hidden="true" />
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
            <Landmark className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 text-xs text-slate-600 tabular-nums">
          {forecast.nextGstHit
            ? `${formatDisplayDate(forecast.nextGstHit.date)} · Out ${formatCompactINR(forecast.nextGstHit.outputGst)} − ITC ${formatCompactINR(forecast.nextGstHit.itcApplied)}`
            : 'No 20th GST due in window'}
        </div>
      </Card>
    </div>
  );
}
