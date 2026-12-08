import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Scale } from 'lucide-react';
import {
  formatCompactINR,
  formatDisplayDate,
  formatINR,
} from '../../engine/formatters.ts';
import type {
  ComplianceAnalysisResult,
  MessageTone,
} from '../../engine/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';
import { ComplianceComposer } from './ComplianceComposer.tsx';

export function ComplianceShieldPanel({
  compliance,
  onNotify,
}: {
  compliance: ComplianceAnalysisResult;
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

  const handleCopy = async (text: string, channel: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied ${channel} message to clipboard.`);
    } catch {
      onNotify('Clipboard copy blocked — please select and copy manually.', 'amber');
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700">
            <Scale className="h-5 w-5" aria-hidden="true" />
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
        <div className="lg:col-span-6 overflow-x-auto">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Unpaid Invoices by Statutory Urgency (Select to Compose)
          </h3>
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Unpaid invoices ranked by MSMED Act Section 15 and Section 43B(h) statutory urgency
            </caption>
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2.5">Invoice</th>
                <th scope="col" className="px-3 py-2.5">Limit</th>
                <th scope="col" className="px-3 py-2.5">Status</th>
                <th scope="col" className="px-3 py-2.5 text-right">Sec 16 Int.</th>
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
                      className={selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'}
                    >
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoiceId(rep.invoiceId)}
                          aria-pressed={selected}
                          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                        >
                          <div className="font-semibold text-slate-900 underline-offset-2 hover:underline">
                            {rep.invoiceId}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {rep.buyerName} · {formatCompactINR(rep.totalAmount)}
                          </div>
                        </button>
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
                            icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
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
                            icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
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

        <div className="lg:col-span-6">
          <ComplianceComposer
            activeReport={activeReport}
            selectedTone={selectedTone}
            onSelectTone={setSelectedTone}
            isEligibleFor43bh={compliance.isEligibleFor43bh}
            udyamCategory={compliance.udyamCategory}
            onCopy={(text, channel) => void handleCopy(text, channel)}
          />
        </div>
      </div>
    </Card>
  );
}
