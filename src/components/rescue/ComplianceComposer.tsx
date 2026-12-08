import { Copy, Mail, MessageSquare, ShieldAlert } from 'lucide-react';
import { formatINR } from '../../engine/formatters.ts';
import type {
  InvoiceComplianceReport,
  MessageTone,
  UdyamCategory,
} from '../../engine/types.ts';

const TONE_LABELS: Record<MessageTone, string> = {
  polite: 'Polite Nudge',
  firm: 'Firm Reminder',
  formal_43bh: 'Formal 43B(h) Notice',
};

export function ComplianceComposer({
  activeReport,
  selectedTone,
  onSelectTone,
  isEligibleFor43bh,
  udyamCategory,
  onCopy,
}: {
  activeReport: InvoiceComplianceReport | null;
  selectedTone: MessageTone;
  onSelectTone: (tone: MessageTone) => void;
  isEligibleFor43bh: boolean;
  udyamCategory: UdyamCategory;
  onCopy: (text: string, channel: string) => void;
}) {
  if (!activeReport) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        Add unpaid invoices in Ledger &amp; Data Manager to generate follow-up
        templates.
      </div>
    );
  }

  const activeMsg = activeReport.messages[selectedTone].enabled
    ? activeReport.messages[selectedTone]
    : activeReport.messages.polite;

  return (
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

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Message tone">
          {(['polite', 'firm', 'formal_43bh'] as MessageTone[]).map((tone) => {
            const msgObj = activeReport.messages[tone];
            const isSelected = selectedTone === tone;
            return (
              <button
                key={tone}
                type="button"
                disabled={!msgObj.enabled}
                aria-pressed={isSelected}
                title={msgObj.disabledReason ?? TONE_LABELS[tone]}
                onClick={() => onSelectTone(tone)}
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
          })}
        </div>
      </div>

      {!isEligibleFor43bh && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <span>
            Formal 43B(h) Notice is disabled for{' '}
            <strong>{udyamCategory}</strong> entities. Switch to Udyam
            Micro/Small in Ledger settings if applicable.
          </span>
        </div>
      )}

      <div className="space-y-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              WhatsApp Draft
            </span>
            <button
              type="button"
              onClick={() => onCopy(activeMsg.whatsapp, 'WhatsApp')}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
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
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              Email Draft
            </span>
            <button
              type="button"
              onClick={() =>
                onCopy(
                  `Subject: ${activeMsg.emailSubject}\n\n${activeMsg.emailBody}`,
                  'Email'
                )
              }
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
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
    </div>
  );
}
