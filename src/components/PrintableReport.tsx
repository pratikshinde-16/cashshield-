import { formatDisplayDate, formatINR } from '../engine/formatters.ts';
import type {
  ComplianceAnalysisResult,
  ForecastResult,
  LedgerState,
  RescuePlanResult,
  RiskAnalysisResult,
} from '../engine/types.ts';

export function PrintableReport({
  state,
  forecast,
  rescuePlan,
  risk,
  compliance,
}: {
  state: LedgerState;
  forecast: ForecastResult;
  rescuePlan: RescuePlanResult;
  risk: RiskAnalysisResult;
  compliance: ComplianceAnalysisResult;
}) {
  return (
    <div className="print-only space-y-6 bg-white p-2 text-slate-900">
      <div className="border-b-2 border-slate-900 pb-3 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">
            CashShield — 60-Day Cash-Flow Rescue Action Plan
          </h1>
          <p className="text-sm text-slate-700">
            {state.business.name} · {state.business.location}
          </p>
        </div>
        <div className="text-right text-xs tabular-nums">
          <div>Reference Date: {formatDisplayDate(state.business.referenceDate)}</div>
          <div>
            Udyam Category: {state.business.udyamCategory.toUpperCase()}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 text-xs tabular-nums print-break-avoid">
        <div className="rounded border border-slate-300 p-3">
          <div className="text-slate-600">Opening Bank Cash</div>
          <div className="mt-1 text-base font-bold">
            {formatINR(state.business.startingCash)}
          </div>
        </div>
        <div className="rounded border border-slate-300 p-3">
          <div className="text-slate-600">Unrescued Low Point</div>
          <div className="mt-1 text-base font-bold">
            {formatINR(forecast.crunch.lowestRealisticPoint.balance)}
          </div>
          <div>{formatDisplayDate(forecast.crunch.lowestRealisticPoint.date)}</div>
        </div>
        <div className="rounded border border-slate-300 p-3">
          <div className="text-slate-600">Rescued Low Point</div>
          <div className="mt-1 text-base font-bold">
            {formatINR(rescuePlan.afterMinBalance)}
          </div>
          <div>Buffer: {formatINR(state.business.safetyBuffer)}</div>
        </div>
        <div className="rounded border border-slate-300 p-3">
          <div className="text-slate-600">Net Cash Protected</div>
          <div className="mt-1 text-base font-bold">
            {formatINR(rescuePlan.netSavings)}
          </div>
          <div>Rescue Cost: {formatINR(rescuePlan.costOfRescue)}</div>
        </div>
      </div>

      <div className="rounded border border-slate-300 p-3 text-xs print-break-avoid">
        <div className="font-bold uppercase tracking-wider text-slate-700 mb-1">
          Executive Summary
        </div>
        <p>{risk.executiveSummary}</p>
      </div>

      <div className="print-break-avoid">
        <h2 className="mb-2 text-sm font-bold">Recommended Rescue Actions</h2>
        {rescuePlan.actions.length === 0 ? (
          <p className="text-xs text-slate-600">No rescue actions selected.</p>
        ) : (
          <table className="w-full border-collapse border border-slate-300 text-xs tabular-nums">
            <caption className="sr-only">
              Recommended cash-flow rescue actions and schedule shifts
            </caption>
            <thead>
              <tr className="bg-slate-100">
                <th scope="col" className="border border-slate-300 px-2 py-1.5 text-left">
                  Action
                </th>
                <th scope="col" className="border border-slate-300 px-2 py-1.5 text-left">
                  Schedule Shift
                </th>
                <th scope="col" className="border border-slate-300 px-2 py-1.5 text-right">
                  Amount Affected
                </th>
                <th scope="col" className="border border-slate-300 px-2 py-1.5 text-right">
                  Cost
                </th>
              </tr>
            </thead>
            <tbody>
              {rescuePlan.actions.map((act) => (
                <tr key={act.id}>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {act.label}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5">
                    {formatDisplayDate(act.originalDate)} →{' '}
                    {formatDisplayDate(act.newDate)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right">
                    {formatINR(act.amountAffected)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right">
                    {formatINR(act.cost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="print-break-avoid">
        <h2 className="mb-2 text-sm font-bold">
          Priority Buyer Follow-Up &amp; Section 43B(h) Tracker
        </h2>
        <table className="w-full border-collapse border border-slate-300 text-xs tabular-nums">
          <caption className="sr-only">
            Priority buyer follow-up and Section 43B(h) statutory tracker
          </caption>
          <thead>
            <tr className="bg-slate-100">
              <th scope="col" className="border border-slate-300 px-2 py-1.5 text-left">
                Invoice
              </th>
              <th scope="col" className="border border-slate-300 px-2 py-1.5 text-left">
                Buyer
              </th>
              <th scope="col" className="border border-slate-300 px-2 py-1.5 text-right">
                Amount
              </th>
              <th scope="col" className="border border-slate-300 px-2 py-1.5 text-left">
                Statutory Limit
              </th>
              <th scope="col" className="border border-slate-300 px-2 py-1.5 text-right">
                Sec 16 Interest
              </th>
            </tr>
          </thead>
          <tbody>
            {compliance.reports.map((rep) => (
              <tr key={rep.invoiceId}>
                <td className="border border-slate-300 px-2 py-1.5">
                  {rep.invoiceId}
                </td>
                <td className="border border-slate-300 px-2 py-1.5">
                  {rep.buyerName}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right">
                  {formatINR(rep.totalAmount)}
                </td>
                <td className="border border-slate-300 px-2 py-1.5">
                  {formatDisplayDate(rep.statutoryDueDate)} (
                  {rep.daysPastStatutoryLimit > 0
                    ? `Breached +${rep.daysPastStatutoryLimit}d`
                    : `${rep.daysUntilStatutoryLimit}d left`}
                  )
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right">
                  {formatINR(rep.accruedStatutoryInterest)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
