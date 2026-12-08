import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { MAX_ID_FIELD_LENGTH } from '../../engine/constants.ts';
import type { Buyer, Invoice } from '../../engine/types.ts';
import { invoiceSchema } from '../../engine/validation.ts';

export function AddInvoiceForm({
  buyers,
  referenceDate,
  selectedBuyerId,
  onSelectBuyerId,
  onAddInvoice,
}: {
  buyers: Buyer[];
  referenceDate: string;
  selectedBuyerId: string;
  onSelectBuyerId: (id: string) => void;
  onAddInvoice: (invoice: Invoice) => void;
}) {
  const [newInvId, setNewInvId] = useState('');
  const [newInvBase, setNewInvBase] = useState('');
  const [newInvGst, setNewInvGst] = useState('18');
  const [newInvDate, setNewInvDate] = useState(referenceDate);
  const [newInvDue, setNewInvDue] = useState(referenceDate);
  const [newInvEarly, setNewInvEarly] = useState(true);
  const [invError, setInvError] = useState<string | null>(null);

  const handleAddInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const base = Number(newInvBase);
    const gst = Number(newInvGst);
    const total = Math.round(base * (1 + gst / 100));
    const id =
      newInvId.trim() || `INV-${Math.floor(1000 + Math.random() * 9000)}`;

    const parsed = invoiceSchema.safeParse({
      id,
      buyerId: selectedBuyerId || buyers[0]?.id || '',
      baseAmount: base,
      gstRatePercent: gst,
      totalAmount: total,
      invoiceDate: newInvDate,
      dueDate: newInvDue,
      status: 'unpaid',
      earlyPayEligible: newInvEarly,
    });

    if (!parsed.success) {
      setInvError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
      );
      return;
    }
    setInvError(null);
    onAddInvoice(parsed.data);
    setNewInvId('');
    setNewInvBase('');
  };

  return (
    <>
      <form
        onSubmit={handleAddInvoice}
        className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4 lg:grid-cols-8"
        noValidate
      >
        <input
          type="text"
          aria-label="Invoice ID"
          maxLength={MAX_ID_FIELD_LENGTH}
          aria-invalid={Boolean(invError)}
          aria-describedby={invError ? 'invoice-form-error' : undefined}
          placeholder="INV-2026-..."
          value={newInvId}
          onChange={(e) => setNewInvId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <select
          aria-label="Invoice buyer"
          value={selectedBuyerId}
          onChange={(e) => onSelectBuyerId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs lg:col-span-2 focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {buyers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          aria-label="Base taxable amount"
          min={1}
          aria-invalid={Boolean(invError)}
          aria-describedby={invError ? 'invoice-form-error' : undefined}
          placeholder="Base ₹"
          value={newInvBase}
          onChange={(e) => setNewInvBase(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <input
          type="number"
          aria-label="GST rate percent"
          min={0}
          max={28}
          aria-invalid={Boolean(invError)}
          aria-describedby={invError ? 'invoice-form-error' : undefined}
          placeholder="GST %"
          value={newInvGst}
          onChange={(e) => setNewInvGst(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <input
          type="date"
          aria-label="Invoice date"
          aria-invalid={Boolean(invError)}
          aria-describedby={invError ? 'invoice-form-error' : undefined}
          value={newInvDate}
          onChange={(e) => setNewInvDate(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <input
          type="date"
          aria-label="Invoice due date"
          aria-invalid={Boolean(invError)}
          aria-describedby={invError ? 'invoice-form-error' : undefined}
          value={newInvDue}
          onChange={(e) => setNewInvDue(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-[11px] font-medium text-slate-700">
            <input
              type="checkbox"
              checked={newInvEarly}
              onChange={(e) => setNewInvEarly(e.target.checked)}
            />
            Early-Pay
          </label>
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </form>
      {invError && (
        <p
          id="invoice-form-error"
          role="alert"
          className="mb-3 text-xs font-semibold text-rose-700"
        >
          {invError}
        </p>
      )}
    </>
  );
}
