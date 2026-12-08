import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  MAX_BILL_DEFER_DAYS,
  MAX_TEXT_FIELD_LENGTH,
} from '../../engine/constants.ts';
import {
  NON_DEFERRABLE_CATEGORIES,
  enforceBillDeferability,
} from '../../engine/forecast.ts';
import type { Bill, BillCategory } from '../../engine/types.ts';
import { billSchema } from '../../engine/validation.ts';

export function AddBillForm({
  referenceDate,
  onAddBill,
}: {
  referenceDate: string;
  onAddBill: (bill: Bill) => void;
}) {
  const [newBillTitle, setNewBillTitle] = useState('');
  const [newBillCategory, setNewBillCategory] =
    useState<BillCategory>('supplier');
  const [newBillAmount, setNewBillAmount] = useState('');
  const [newBillDue, setNewBillDue] = useState(referenceDate);
  const [newBillRecurring, setNewBillRecurring] = useState(false);
  const [newBillDeferrable, setNewBillDeferrable] = useState(true);
  const [newBillMaxDefer, setNewBillMaxDefer] = useState('14');
  const [newBillFee, setNewBillFee] = useState('0');
  const [billError, setBillError] = useState<string | null>(null);

  const handleAddBill = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(newBillAmount);
    const deferDays = Number(newBillMaxDefer);
    const fee = Number(newBillFee);
    const id = `BILL-${Date.now().toString(36).toUpperCase()}`;

    const parsed = billSchema.safeParse({
      id,
      title: newBillTitle.trim(),
      category: newBillCategory,
      amount: amt,
      dueDate: newBillDue,
      recurringMonthly: newBillRecurring,
      isDeferrable: NON_DEFERRABLE_CATEGORIES.has(newBillCategory)
        ? false
        : newBillDeferrable,
      maxDeferDays: Number.isFinite(deferDays) ? Math.round(deferDays) : 0,
      deferralFeePercent: Number.isFinite(fee) ? fee : 0,
    });

    if (!parsed.success) {
      setBillError(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
      );
      return;
    }
    setBillError(null);
    onAddBill(enforceBillDeferability(parsed.data));
    setNewBillTitle('');
    setNewBillAmount('');
  };

  return (
    <>
      <form
        onSubmit={handleAddBill}
        className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4 lg:grid-cols-8"
        noValidate
      >
        <input
          type="text"
          aria-label="Bill title"
          maxLength={MAX_TEXT_FIELD_LENGTH}
          aria-invalid={Boolean(billError)}
          aria-describedby={billError ? 'bill-form-error' : undefined}
          placeholder="Payable description"
          value={newBillTitle}
          onChange={(e) => setNewBillTitle(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs lg:col-span-2 focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <select
          aria-label="Bill category"
          value={newBillCategory}
          onChange={(e) =>
            setNewBillCategory(e.target.value as BillCategory)
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="supplier">Supplier (Deferrable)</option>
          <option value="other">Other</option>
          <option value="payroll">Payroll (Locked)</option>
          <option value="rent">Rent (Locked)</option>
          <option value="emi">Loan EMI (Locked)</option>
          <option value="utility">Utility</option>
          <option value="tax">Tax (Locked)</option>
        </select>
        <input
          type="number"
          aria-label="Bill amount"
          min={1}
          aria-invalid={Boolean(billError)}
          aria-describedby={billError ? 'bill-form-error' : undefined}
          placeholder="Amount ₹"
          value={newBillAmount}
          onChange={(e) => setNewBillAmount(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <input
          type="date"
          aria-label="Bill due date"
          aria-invalid={Boolean(billError)}
          aria-describedby={billError ? 'bill-form-error' : undefined}
          value={newBillDue}
          onChange={(e) => setNewBillDue(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <label className="flex items-center gap-1.5 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={newBillRecurring}
            onChange={(e) => setNewBillRecurring(e.target.checked)}
          />
          Monthly
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            aria-label="Max defer days"
            min={0}
            max={MAX_BILL_DEFER_DAYS}
            disabled={NON_DEFERRABLE_CATEGORIES.has(newBillCategory)}
            placeholder="Defer d"
            value={
              NON_DEFERRABLE_CATEGORIES.has(newBillCategory)
                ? '0'
                : newBillMaxDefer
            }
            onChange={(e) => setNewBillMaxDefer(e.target.value)}
            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums disabled:bg-slate-100"
          />
          <input
            type="number"
            aria-label="Deferral fee percent"
            min={0}
            max={25}
            step="0.1"
            disabled={NON_DEFERRABLE_CATEGORIES.has(newBillCategory)}
            placeholder="Fee %"
            value={newBillFee}
            onChange={(e) => setNewBillFee(e.target.value)}
            className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums disabled:bg-slate-100"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 text-[11px] text-slate-700">
            <input
              type="checkbox"
              disabled={NON_DEFERRABLE_CATEGORIES.has(newBillCategory)}
              checked={
                !NON_DEFERRABLE_CATEGORIES.has(newBillCategory) &&
                newBillDeferrable
              }
              onChange={(e) => setNewBillDeferrable(e.target.checked)}
            />
            Defer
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
      {billError && (
        <p
          id="bill-form-error"
          role="alert"
          className="mb-3 text-xs font-semibold text-rose-700"
        >
          {billError}
        </p>
      )}
    </>
  );
}
