import { Trash2 } from 'lucide-react';
import { formatDisplayDate, formatINR } from '../../engine/formatters.ts';
import type { Buyer, Invoice } from '../../engine/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';
import { AddInvoiceForm } from './AddInvoiceForm.tsx';

export function InvoicesTableCard({
  invoices,
  buyers,
  referenceDate,
  selectedBuyerId,
  onSelectBuyerId,
  onChangeInvoices,
  onNotify,
}: {
  invoices: Invoice[];
  buyers: Buyer[];
  referenceDate: string;
  selectedBuyerId: string;
  onSelectBuyerId: (id: string) => void;
  onChangeInvoices: (nextInvoices: Invoice[]) => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  const buyerNameById = new Map(buyers.map((b) => [b.id, b.name]));

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="mb-3 text-base font-bold text-slate-900">
        Receivables / Invoices ({invoices.length})
      </h2>

      <AddInvoiceForm
        buyers={buyers}
        referenceDate={referenceDate}
        selectedBuyerId={selectedBuyerId}
        onSelectBuyerId={onSelectBuyerId}
        onAddInvoice={(inv) => {
          onChangeInvoices([...invoices, inv]);
          onNotify(`Added invoice ${inv.id}.`);
        }}
      />

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">
            Receivable invoices ledger with status and early-payment eligibility
          </caption>
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-2.5">Invoice ID</th>
              <th scope="col" className="px-3 py-2.5">Buyer</th>
              <th scope="col" className="px-3 py-2.5 text-right">Base + GST</th>
              <th scope="col" className="px-3 py-2.5 text-right">Total ₹</th>
              <th scope="col" className="px-3 py-2.5">Due Date</th>
              <th scope="col" className="px-3 py-2.5">Status</th>
              <th scope="col" className="px-3 py-2.5">Early-Pay</th>
              <th scope="col" className="px-3 py-2.5 text-right">Delete</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 tabular-nums">
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                  No invoices in ledger.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">
                    {inv.id}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">
                    {buyerNameById.get(inv.buyerId) ?? inv.buyerId}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600">
                    {formatINR(inv.baseAmount)} ({inv.gstRatePercent}%)
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                    {formatINR(inv.totalAmount)}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">
                    {formatDisplayDate(inv.dueDate)}
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      aria-label={`Toggle status for ${inv.id} (currently ${inv.status})`}
                      onClick={() =>
                        onChangeInvoices(
                          invoices.map((i) =>
                            i.id === inv.id
                              ? {
                                  ...i,
                                  status:
                                    i.status === 'unpaid' ? 'paid' : 'unpaid',
                                }
                              : i
                          )
                        )
                      }
                      className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <Badge tone={inv.status === 'paid' ? 'emerald' : 'amber'}>
                        {inv.status}
                      </Badge>
                    </button>
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={`Early pay eligible for ${inv.id}`}
                      checked={inv.earlyPayEligible}
                      onChange={(e) =>
                        onChangeInvoices(
                          invoices.map((i) =>
                            i.id === inv.id
                              ? { ...i, earlyPayEligible: e.target.checked }
                              : i
                          )
                        )
                      }
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Delete invoice ${inv.id}`}
                      onClick={() =>
                        onChangeInvoices(invoices.filter((i) => i.id !== inv.id))
                      }
                      className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
