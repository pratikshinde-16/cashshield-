import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import { formatCompactINR, formatINR } from '../../engine/formatters.ts';
import type { BuyerGrade, RiskAnalysisResult } from '../../engine/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';

const GRADE_TONE: Record<BuyerGrade, 'emerald' | 'blue' | 'amber' | 'rose'> = {
  A: 'emerald',
  B: 'blue',
  C: 'amber',
  D: 'rose',
};

export function BuyerScorecard({ risk }: { risk: RiskAnalysisResult }) {
  return (
    <div className="space-y-4">
      {risk.concentrationWarning && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-2 rounded-xl border border-rose-300 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-700"
              aria-hidden="true"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-rose-900">
                  Buyer Concentration Risk Alert
                </span>
                <Badge tone="rose">{risk.concentrationLevel.toUpperCase()}</Badge>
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
            <caption className="sr-only">
              Buyer credit reliability grades and open receivable concentration
            </caption>
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th scope="col" className="px-5 py-3">Buyer</th>
                <th scope="col" className="px-4 py-3">Credit Grade</th>
                <th scope="col" className="px-4 py-3">Avg Delay (Last 3)</th>
                <th scope="col" className="px-4 py-3 text-right">Open Exposure</th>
                <th scope="col" className="px-4 py-3 text-right">Share %</th>
                <th scope="col" className="px-5 py-3">Agreement</th>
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
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : bp.grade === 'D' ? (
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3 w-3" aria-hidden="true" />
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
  );
}
