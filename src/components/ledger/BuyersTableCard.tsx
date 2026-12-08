import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  MAX_BUYER_DELAY_DAYS,
  MAX_TEXT_FIELD_LENGTH,
} from '../../engine/constants.ts';
import type { Buyer } from '../../engine/types.ts';
import { buyerSchema } from '../../engine/validation.ts';
import { Card } from '../ui/Primitives.tsx';

export function BuyersTableCard({
  buyers,
  onChangeBuyers,
  onBuyerAdded,
  onNotify,
}: {
  buyers: Buyer[];
  onChangeBuyers: (nextBuyers: Buyer[]) => void;
  onBuyerAdded: (buyerId: string) => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  const [newBuyerName, setNewBuyerName] = useState('');
  const [newBuyerContact, setNewBuyerContact] = useState('');
  const [newBuyerDelay, setNewBuyerDelay] = useState('15');
  const [newBuyerWritten, setNewBuyerWritten] = useState(true);
  const [buyerError, setBuyerError] = useState<string | null>(null);

  const handleAddBuyer = (e: React.FormEvent) => {
    e.preventDefault();
    const delayNum = Number(newBuyerDelay);
    const id = `buyer-${Date.now().toString(36)}`;
    const parsed = buyerSchema.safeParse({
      id,
      name: newBuyerName.trim(),
      contactName: newBuyerContact.trim() || 'Accounts Payable',
      avgDelayDays: Number.isFinite(delayNum) ? Math.round(delayNum) : -1,
      lastThreeDelays: [
        Math.round(delayNum),
        Math.round(delayNum),
        Math.round(delayNum),
      ],
      hasWrittenAgreement: newBuyerWritten,
    });
    if (!parsed.success) {
      setBuyerError(parsed.error.issues[0]?.message ?? 'Invalid buyer details');
      return;
    }
    setBuyerError(null);
    onChangeBuyers([...buyers, parsed.data]);
    setNewBuyerName('');
    setNewBuyerContact('');
    onBuyerAdded(parsed.data.id);
    onNotify(`Added buyer ${parsed.data.name}.`);
  };

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="mb-3 text-base font-bold text-slate-900">
        Buyers &amp; Payment Delay Profiles ({buyers.length})
      </h2>
      <form
        onSubmit={handleAddBuyer}
        className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-5"
        noValidate
      >
        <input
          type="text"
          aria-label="New buyer name"
          maxLength={MAX_TEXT_FIELD_LENGTH}
          aria-invalid={Boolean(buyerError)}
          aria-describedby={buyerError ? 'buyer-form-error' : undefined}
          placeholder="Buyer company name"
          value={newBuyerName}
          onChange={(e) => setNewBuyerName(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <input
          type="text"
          aria-label="Buyer contact name"
          maxLength={MAX_TEXT_FIELD_LENGTH}
          placeholder="AP contact name"
          value={newBuyerContact}
          onChange={(e) => setNewBuyerContact(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <input
          type="number"
          aria-label="Average delay days"
          min={0}
          max={MAX_BUYER_DELAY_DAYS}
          aria-invalid={Boolean(buyerError)}
          aria-describedby={buyerError ? 'buyer-form-error' : undefined}
          placeholder="Avg delay days"
          value={newBuyerDelay}
          onChange={(e) => setNewBuyerDelay(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={newBuyerWritten}
            onChange={(e) => setNewBuyerWritten(e.target.checked)}
          />
          Written Agreement (45d)
        </label>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Buyer
        </button>
      </form>
      {buyerError && (
        <p
          id="buyer-form-error"
          role="alert"
          className="mb-3 text-xs font-semibold text-rose-700"
        >
          {buyerError}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">
            Configured buyers and historical payment delay profiles
          </caption>
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
            <tr>
              <th scope="col" className="px-3 py-2.5">Buyer Name</th>
              <th scope="col" className="px-3 py-2.5">Contact</th>
              <th scope="col" className="px-3 py-2.5">Avg Delay (d)</th>
              <th scope="col" className="px-3 py-2.5">Agreement</th>
              <th scope="col" className="px-3 py-2.5 text-right">Remove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {buyers.map((buyer) => (
              <tr key={buyer.id}>
                <td className="px-3 py-2.5 font-semibold text-slate-900">
                  {buyer.name}
                </td>
                <td className="px-3 py-2.5 text-slate-600">
                  {buyer.contactName}
                </td>
                <td className="px-3 py-2.5">
                  <input
                    type="number"
                    aria-label={`Average delay days for ${buyer.name}`}
                    min={0}
                    max={MAX_BUYER_DELAY_DAYS}
                    value={buyer.avgDelayDays}
                    onChange={(e) => {
                      const val = Math.max(
                        0,
                        Math.min(
                          MAX_BUYER_DELAY_DAYS,
                          Math.round(Number(e.target.value) || 0)
                        )
                      );
                      onChangeBuyers(
                        buyers.map((b) =>
                          b.id === buyer.id ? { ...b, avgDelayDays: val } : b
                        )
                      );
                    }}
                    className="w-20 rounded border border-slate-300 px-2 py-1 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  />
                </td>
                <td className="px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBuyers(
                        buyers.map((b) =>
                          b.id === buyer.id
                            ? {
                                ...b,
                                hasWrittenAgreement: !b.hasWrittenAgreement,
                              }
                            : b
                        )
                      )
                    }
                    className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    {buyer.hasWrittenAgreement ? '45d Written' : '15d Verbal'}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    aria-label={`Delete ${buyer.name}`}
                    onClick={() =>
                      onChangeBuyers(buyers.filter((b) => b.id !== buyer.id))
                    }
                    className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
