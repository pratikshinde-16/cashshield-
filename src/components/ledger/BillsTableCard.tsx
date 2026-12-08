import { Lock, Trash2 } from 'lucide-react';
import { formatDisplayDate, formatINR } from '../../engine/formatters.ts';
import { NON_DEFERRABLE_CATEGORIES } from '../../engine/forecast.ts';
import type { Bill } from '../../engine/types.ts';
import { Badge, Card } from '../ui/Primitives.tsx';
import { AddBillForm } from './AddBillForm.tsx';

export function BillsTableCard({
  bills,
  referenceDate,
  onChangeBills,
  onNotify,
}: {
  bills: Bill[];
  referenceDate: string;
  onChangeBills: (nextBills: Bill[]) => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="mb-3 text-base font-bold text-slate-900">
        Fixed Bills &amp; Payables ({bills.length})
      </h2>

      <AddBillForm
        referenceDate={referenceDate}
        onAddBill={(bill) => {
          onChangeBills([...bills, bill]);
          onNotify(`Added bill ${bill.title}.`);
        }}
      />

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">
            Fixed bills and supplier payables with deferral guardrails
          </caption>
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-2.5">Payable</th>
              <th scope="col" className="px-3 py-2.5">Category</th>
              <th scope="col" className="px-3 py-2.5 text-right">Amount ₹</th>
              <th scope="col" className="px-3 py-2.5">Due Date</th>
              <th scope="col" className="px-3 py-2.5">Recurring</th>
              <th scope="col" className="px-3 py-2.5">Deferrable</th>
              <th scope="col" className="px-3 py-2.5 text-right">Delete</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 tabular-nums">
            {bills.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                  No fixed bills in ledger.
                </td>
              </tr>
            ) : (
              bills.map((bill) => {
                const locked = NON_DEFERRABLE_CATEGORIES.has(bill.category);
                return (
                  <tr key={bill.id}>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {bill.title}
                    </td>
                    <td className="px-3 py-2.5 uppercase text-[11px] font-semibold text-slate-600">
                      {bill.category}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                      {formatINR(bill.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {formatDisplayDate(bill.dueDate)}
                    </td>
                    <td className="px-3 py-2.5">
                      {bill.recurringMonthly ? 'Monthly' : 'One-off'}
                    </td>
                    <td className="px-3 py-2.5">
                      {locked ? (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Locked
                        </span>
                      ) : bill.isDeferrable ? (
                        <Badge tone="blue">
                          Up to {bill.maxDeferDays}d ({bill.deferralFeePercent}%)
                        </Badge>
                      ) : (
                        'No'
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Delete bill ${bill.title}`}
                        onClick={() =>
                          onChangeBills(bills.filter((b) => b.id !== bill.id))
                        }
                        className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
