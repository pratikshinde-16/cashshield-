import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatDisplayDate, formatINR } from '../engine/formatters.ts';
import {
  NON_DEFERRABLE_CATEGORIES,
  enforceBillDeferability,
} from '../engine/forecast.ts';
import type {
  Bill,
  BillCategory,
  BusinessProfile,
  Buyer,
  ForecastResult,
  Invoice,
  LedgerState,
  UdyamCategory,
} from '../engine/types.ts';
import {
  MAX_CSV_FILE_BYTES,
  billSchema,
  businessProfileSchema,
  buyerSchema,
  exportBillsToCsv,
  exportForecastToCsv,
  exportInvoicesToCsv,
  importBillsFromCsv,
  importInvoicesFromCsv,
  invoiceSchema,
  type CsvRowError,
} from '../engine/validation.ts';
import { Badge, Card, Modal } from './ui/Primitives.tsx';

function triggerDownload(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const INVOICE_TEMPLATE_CSV = [
  'id,buyerId,baseAmount,gstRatePercent,totalAmount,invoiceDate,dueDate,status,earlyPayEligible',
  'INV-NEW-101,buyer-apex,200000,18,236000,2026-12-01,2026-12-20,unpaid,true',
  'INV-NEW-102,buyer-kalyani,150000,18,177000,2026-12-02,2026-12-28,unpaid,true',
].join('\n');

const BILL_TEMPLATE_CSV = [
  'id,title,category,amount,dueDate,recurringMonthly,isDeferrable,maxDeferDays,deferralFeePercent',
  'BILL-NEW-1,Packaging Carton Vendor,supplier,75000,2026-12-18,false,true,12,0.5',
  'BILL-NEW-2,Warehouse Maintenance,utility,28000,2026-12-22,true,false,0,0',
].join('\n');

export function LedgerTab({
  state,
  forecast,
  onUpdateState,
  onResetSampleData,
  onNotify,
}: {
  state: LedgerState;
  forecast: ForecastResult;
  onUpdateState: (next: LedgerState) => void;
  onResetSampleData: () => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  const [bizDraft, setBizDraft] = useState<BusinessProfile>(state.business);
  const [bizErrors, setBizErrors] = useState<string[]>([]);
  const [resetModalOpen, setResetModalOpen] = useState(false);

  // Sync draft when state resets externally
  React.useEffect(() => {
    setBizDraft(state.business);
  }, [state.business]);

  // CSV Import State
  const [csvFeedback, setCsvFeedback] = useState<{
    kind: 'invoices' | 'bills';
    importedCount: number;
    headerError: string | null;
    errors: CsvRowError[];
  } | null>(null);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);
  const [csvImportType, setCsvImportType] = useState<'invoices' | 'bills'>(
    'invoices'
  );

  // Add Buyer Form
  const [newBuyerName, setNewBuyerName] = useState('');
  const [newBuyerContact, setNewBuyerContact] = useState('');
  const [newBuyerDelay, setNewBuyerDelay] = useState('15');
  const [newBuyerWritten, setNewBuyerWritten] = useState(true);
  const [buyerError, setBuyerError] = useState<string | null>(null);

  // Add Invoice Form
  const [newInvId, setNewInvId] = useState('');
  const [newInvBuyerId, setNewInvBuyerId] = useState(
    () => state.buyers[0]?.id ?? ''
  );
  const [newInvBase, setNewInvBase] = useState('');
  const [newInvGst, setNewInvGst] = useState('18');
  const [newInvDate, setNewInvDate] = useState(state.business.referenceDate);
  const [newInvDue, setNewInvDue] = useState(state.business.referenceDate);
  const [newInvEarly, setNewInvEarly] = useState(true);
  const [invError, setInvError] = useState<string | null>(null);

  // Add Bill Form
  const [newBillTitle, setNewBillTitle] = useState('');
  const [newBillCategory, setNewBillCategory] =
    useState<BillCategory>('supplier');
  const [newBillAmount, setNewBillAmount] = useState('');
  const [newBillDue, setNewBillDue] = useState(state.business.referenceDate);
  const [newBillRecurring, setNewBillRecurring] = useState(false);
  const [newBillDeferrable, setNewBillDeferrable] = useState(true);
  const [newBillMaxDefer, setNewBillMaxDefer] = useState('14');
  const [newBillFee, setNewBillFee] = useState('0');
  const [billError, setBillError] = useState<string | null>(null);

  const handleSaveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = businessProfileSchema.safeParse(bizDraft);
    if (!parsed.success) {
      setBizErrors(
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
      );
      return;
    }
    setBizErrors([]);
    onUpdateState({
      ...state,
      business: parsed.data,
    });
    onNotify('Business & financial parameters updated.');
  };

  const processCsvFile = async (
    file: File,
    kind: 'invoices' | 'bills'
  ) => {
    if (file.size > MAX_CSV_FILE_BYTES) {
      setCsvFeedback({
        kind,
        importedCount: 0,
        headerError: 'File size exceeds 2 MB limit.',
        errors: [],
      });
      return;
    }

    const text = await file.text();
    if (kind === 'invoices') {
      const result = importInvoicesFromCsv(text);
      setCsvFeedback({
        kind: 'invoices',
        importedCount: result.validRows.length,
        headerError: result.headerError,
        errors: result.errors,
      });
      if (result.validRows.length > 0) {
        // Merge by invoice id (replacing matching IDs, appending new)
        const existingMap = new Map<string, Invoice>();
        for (const inv of state.invoices) existingMap.set(inv.id, inv);
        for (const row of result.validRows) existingMap.set(row.id, row);

        // Auto-register unknown buyerIds safely so forecast doesn't lose delay info
        const knownBuyers = new Set(state.buyers.map((b) => b.id));
        const extraBuyers: Buyer[] = [];
        for (const row of result.validRows) {
          if (!knownBuyers.has(row.buyerId)) {
            knownBuyers.add(row.buyerId);
            extraBuyers.push({
              id: row.buyerId,
              name: row.buyerId,
              avgDelayDays: 15,
              lastThreeDelays: [15, 15, 15],
              hasWrittenAgreement: true,
              contactName: 'Accounts Payable',
            });
          }
        }

        onUpdateState({
          ...state,
          buyers: [...state.buyers, ...extraBuyers],
          invoices: Array.from(existingMap.values()),
        });
        onNotify(
          `Imported ${result.validRows.length} valid invoice(s)${result.errors.length > 0 ? ` (${result.errors.length} rejected)` : ''}.`,
          result.errors.length > 0 ? 'amber' : 'emerald'
        );
      } else {
        onNotify('No valid invoice rows imported. Check CSV errors below.', 'rose');
      }
    } else {
      const result = importBillsFromCsv(text);
      setCsvFeedback({
        kind: 'bills',
        importedCount: result.validRows.length,
        headerError: result.headerError,
        errors: result.errors,
      });
      if (result.validRows.length > 0) {
        const existingMap = new Map<string, Bill>();
        for (const b of state.bills) existingMap.set(b.id, b);
        for (const row of result.validRows) existingMap.set(row.id, row);
        onUpdateState({
          ...state,
          bills: Array.from(existingMap.values()),
        });
        onNotify(
          `Imported ${result.validRows.length} valid bill(s)${result.errors.length > 0 ? ` (${result.errors.length} rejected)` : ''}.`,
          result.errors.length > 0 ? 'amber' : 'emerald'
        );
      } else {
        onNotify('No valid bill rows imported. Check CSV errors below.', 'rose');
      }
    }
  };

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
    onUpdateState({
      ...state,
      buyers: [...state.buyers, parsed.data],
    });
    setNewBuyerName('');
    setNewBuyerContact('');
    if (!newInvBuyerId) setNewInvBuyerId(parsed.data.id);
    onNotify(`Added buyer ${parsed.data.name}.`);
  };

  const handleAddInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const base = Number(newInvBase);
    const gst = Number(newInvGst);
    const total = Math.round(base * (1 + gst / 100));
    const id =
      newInvId.trim() || `INV-${Math.floor(1000 + Math.random() * 9000)}`;

    const parsed = invoiceSchema.safeParse({
      id,
      buyerId: newInvBuyerId || state.buyers[0]?.id || '',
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
    onUpdateState({
      ...state,
      invoices: [...state.invoices, parsed.data],
    });
    setNewInvId('');
    setNewInvBase('');
    onNotify(`Added invoice ${parsed.data.id}.`);
  };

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
    onUpdateState({
      ...state,
      bills: [...state.bills, enforceBillDeferability(parsed.data)],
    });
    setNewBillTitle('');
    setNewBillAmount('');
    onNotify(`Added bill ${parsed.data.title}.`);
  };

  const buyerNameById = new Map(state.buyers.map((b) => [b.id, b.name]));

  return (
    <div className="space-y-6">
      {/* Business & Financial Parameters Card */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Business &amp; Financial Parameters
            </h2>
            <p className="text-xs text-slate-600">
              All edits persist automatically in local browser storage and
              recalculate the 60-day forecast immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Sample Data
          </button>
        </div>

        <form onSubmit={handleSaveBusiness} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="biz-name"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Business Name
              </label>
              <input
                id="biz-name"
                type="text"
                maxLength={120}
                value={bizDraft.name}
                onChange={(e) =>
                  setBizDraft({ ...bizDraft, name: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="biz-cash"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Starting Bank Cash (₹)
              </label>
              <input
                id="biz-cash"
                type="number"
                value={bizDraft.startingCash}
                onChange={(e) =>
                  setBizDraft({
                    ...bizDraft,
                    startingCash: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="biz-buffer"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Safety Buffer (₹0 – ₹5,00,000)
              </label>
              <input
                id="biz-buffer"
                type="number"
                min={0}
                max={500000}
                step={5000}
                value={bizDraft.safetyBuffer}
                onChange={(e) =>
                  setBizDraft({
                    ...bizDraft,
                    safetyBuffer: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="biz-udyam"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Udyam Enterprise Category
              </label>
              <select
                id="biz-udyam"
                value={bizDraft.udyamCategory}
                onChange={(e) =>
                  setBizDraft({
                    ...bizDraft,
                    udyamCategory: e.target.value as UdyamCategory,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="micro">Micro (43B(h) Active)</option>
                <option value="small">Small (43B(h) Active)</option>
                <option value="medium">Medium (Not Covered)</option>
                <option value="unregistered">Unregistered (Not Covered)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="biz-itc"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Monthly Input Tax Credit (ITC ₹)
              </label>
              <input
                id="biz-itc"
                type="number"
                min={0}
                value={bizDraft.monthlyInputTaxCredit}
                onChange={(e) =>
                  setBizDraft({
                    ...bizDraft,
                    monthlyInputTaxCredit: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="biz-rbi"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                RBI Bank Rate (%)
              </label>
              <input
                id="biz-rbi"
                type="number"
                step="0.05"
                min={0}
                max={25}
                value={bizDraft.rbiBankRatePercent}
                onChange={(e) =>
                  setBizDraft({
                    ...bizDraft,
                    rbiBankRatePercent: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="biz-refdate"
                className="mb-1 block text-xs font-semibold text-slate-700"
              >
                Forecast Start Date
              </label>
              <input
                id="biz-refdate"
                type="date"
                value={bizDraft.referenceDate}
                onChange={(e) =>
                  setBizDraft({ ...bizDraft, referenceDate: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {bizErrors.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {bizErrors.map((err) => (
                <div key={err}>{err}</div>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Save Parameters
            </button>
          </div>
        </form>
      </Card>

      {/* Validated CSV Import & Export Panel */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Validated CSV Import &amp; Export
            </h2>
            <p className="text-xs text-slate-600">
              Strict Zod row validation (2 MB max) with automatic CSV formula
              injection sanitization on import and export.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                triggerDownload('invoices_template.csv', INVOICE_TEMPLATE_CSV)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Invoices Template
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload('bills_template.csv', BILL_TEMPLATE_CSV)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Bills Template
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Import Target:
              </span>
              <button
                type="button"
                onClick={() => setCsvImportType('invoices')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  csvImportType === 'invoices'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                Invoices CSV
              </button>
              <button
                type="button"
                onClick={() => setCsvImportType('bills')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  csvImportType === 'bills'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                Bills CSV
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingCsv(true);
              }}
              onDragLeave={() => setIsDraggingCsv(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingCsv(false);
                const file = e.dataTransfer.files[0];
                if (file) void processCsvFile(file, csvImportType);
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
                isDraggingCsv
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-slate-300 bg-slate-50'
              }`}
            >
              <Upload className="mb-2 h-6 w-6 text-slate-500" />
              <p className="text-xs font-semibold text-slate-800">
                Drag &amp; drop your{' '}
                {csvImportType === 'invoices' ? 'Invoices' : 'Bills'} CSV here,
                or select a file
              </p>
              <label
                htmlFor="csv-file-upload"
                className="mt-2 cursor-pointer rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-slate-50"
              >
                Browse CSV File
                <input
                  id="csv-file-upload"
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void processCsvFile(file, csvImportType);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            {csvFeedback && (
              <div
                role="status"
                className={`rounded-xl border p-3.5 text-xs ${
                  csvFeedback.headerError || csvFeedback.errors.length > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-950'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  {csvFeedback.headerError || csvFeedback.errors.length > 0 ? (
                    <AlertCircle className="h-4 w-4 text-amber-700" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  )}
                  <span>
                    CSV Import ({csvFeedback.kind}): {csvFeedback.importedCount}{' '}
                    valid row(s) loaded
                    {csvFeedback.errors.length > 0
                      ? `, ${csvFeedback.errors.length} row(s) rejected`
                      : ''}
                  </span>
                </div>
                {csvFeedback.headerError && (
                  <p className="mt-1.5 font-medium text-rose-800">
                    {csvFeedback.headerError}
                  </p>
                )}
                {csvFeedback.errors.length > 0 && (
                  <ul className="mt-2 max-h-36 overflow-y-auto space-y-1 border-t border-amber-200 pt-2">
                    {csvFeedback.errors.map((err, i) => (
                      <li key={`${err.rowNumber}-${i}`}>
                        <strong>Row {err.rowNumber}:</strong> {err.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Export Current Ledger &amp; Forecast
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Download sanitized CSV snapshots for Excel, Tally review, or CA
                audits.
              </p>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'cashshield_invoices.csv',
                    exportInvoicesToCsv(state.invoices)
                  )
                }
                className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <span>Export Invoices ({state.invoices.length})</span>
                <Download className="h-4 w-4 text-slate-500" />
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'cashshield_bills.csv',
                    exportBillsToCsv(state.bills)
                  )
                }
                className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <span>Export Fixed Bills ({state.bills.length})</span>
                <Download className="h-4 w-4 text-slate-500" />
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'cashshield_60day_forecast.csv',
                    exportForecastToCsv(forecast)
                  )
                }
                className="flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100"
              >
                <span>Export 60-Day Cash Flow CSV</span>
                <Download className="h-4 w-4 text-blue-700" />
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Buyers Quick Add & Table */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Buyers &amp; Payment Delay Profiles ({state.buyers.length})
        </h2>
        <form
          onSubmit={handleAddBuyer}
          className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-5"
        >
          <input
            type="text"
            aria-label="New buyer name"
            placeholder="Buyer company name"
            value={newBuyerName}
            onChange={(e) => setNewBuyerName(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="text"
            aria-label="Buyer contact name"
            placeholder="AP contact name"
            value={newBuyerContact}
            onChange={(e) => setNewBuyerContact(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="number"
            aria-label="Average delay days"
            min={0}
            max={365}
            placeholder="Avg delay days"
            value={newBuyerDelay}
            onChange={(e) => setNewBuyerDelay(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs tabular-nums"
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
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Buyer
          </button>
        </form>
        {buyerError && (
          <p className="mb-3 text-xs font-semibold text-rose-700">{buyerError}</p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Buyer Name</th>
                <th className="px-3 py-2.5">Contact</th>
                <th className="px-3 py-2.5">Avg Delay (d)</th>
                <th className="px-3 py-2.5">Agreement</th>
                <th className="px-3 py-2.5 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {state.buyers.map((buyer) => (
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
                      max={365}
                      value={buyer.avgDelayDays}
                      onChange={(e) => {
                        const val = Math.max(
                          0,
                          Math.min(365, Math.round(Number(e.target.value) || 0))
                        );
                        onUpdateState({
                          ...state,
                          buyers: state.buyers.map((b) =>
                            b.id === buyer.id ? { ...b, avgDelayDays: val } : b
                          ),
                        });
                      }}
                      className="w-20 rounded border border-slate-300 px-2 py-1 text-xs tabular-nums"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState({
                          ...state,
                          buyers: state.buyers.map((b) =>
                            b.id === buyer.id
                              ? {
                                  ...b,
                                  hasWrittenAgreement: !b.hasWrittenAgreement,
                                }
                              : b
                          ),
                        })
                      }
                      className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-50"
                    >
                      {buyer.hasWrittenAgreement ? '45d Written' : '15d Verbal'}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      aria-label={`Delete ${buyer.name}`}
                      onClick={() =>
                        onUpdateState({
                          ...state,
                          buyers: state.buyers.filter((b) => b.id !== buyer.id),
                        })
                      }
                      className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Editable Invoices Table */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Receivables / Invoices ({state.invoices.length})
        </h2>

        <form
          onSubmit={handleAddInvoice}
          className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4 lg:grid-cols-8"
        >
          <input
            type="text"
            aria-label="Invoice ID"
            placeholder="INV-2026-..."
            value={newInvId}
            onChange={(e) => setNewInvId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
          <select
            aria-label="Invoice buyer"
            value={newInvBuyerId}
            onChange={(e) => setNewInvBuyerId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs lg:col-span-2"
          >
            {state.buyers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            aria-label="Base taxable amount"
            min={1}
            placeholder="Base ₹"
            value={newInvBase}
            onChange={(e) => setNewInvBase(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
          />
          <input
            type="number"
            aria-label="GST rate percent"
            min={0}
            max={28}
            placeholder="GST %"
            value={newInvGst}
            onChange={(e) => setNewInvGst(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
          />
          <input
            type="date"
            aria-label="Invoice date"
            value={newInvDate}
            onChange={(e) => setNewInvDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
          />
          <input
            type="date"
            aria-label="Invoice due date"
            value={newInvDue}
            onChange={(e) => setNewInvDue(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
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
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>
        {invError && (
          <p className="mb-3 text-xs font-semibold text-rose-700">{invError}</p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Invoice ID</th>
                <th className="px-3 py-2.5">Buyer</th>
                <th className="px-3 py-2.5 text-right">Base + GST</th>
                <th className="px-3 py-2.5 text-right">Total ₹</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Early-Pay</th>
                <th className="px-3 py-2.5 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {state.invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                    No invoices in ledger.
                  </td>
                </tr>
              ) : (
                state.invoices.map((inv) => (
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
                        onClick={() =>
                          onUpdateState({
                            ...state,
                            invoices: state.invoices.map((i) =>
                              i.id === inv.id
                                ? {
                                    ...i,
                                    status:
                                      i.status === 'unpaid' ? 'paid' : 'unpaid',
                                  }
                                : i
                            ),
                          })
                        }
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
                          onUpdateState({
                            ...state,
                            invoices: state.invoices.map((i) =>
                              i.id === inv.id
                                ? { ...i, earlyPayEligible: e.target.checked }
                                : i
                            ),
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Delete invoice ${inv.id}`}
                        onClick={() =>
                          onUpdateState({
                            ...state,
                            invoices: state.invoices.filter(
                              (i) => i.id !== inv.id
                            ),
                          })
                        }
                        className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Editable Bills Table */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Fixed Bills &amp; Payables ({state.bills.length})
        </h2>

        <form
          onSubmit={handleAddBill}
          className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4 lg:grid-cols-8"
        >
          <input
            type="text"
            aria-label="Bill title"
            placeholder="Payable description"
            value={newBillTitle}
            onChange={(e) => setNewBillTitle(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs lg:col-span-2"
          />
          <select
            aria-label="Bill category"
            value={newBillCategory}
            onChange={(e) =>
              setNewBillCategory(e.target.value as BillCategory)
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
            placeholder="Amount ₹"
            value={newBillAmount}
            onChange={(e) => setNewBillAmount(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
          />
          <input
            type="date"
            aria-label="Bill due date"
            value={newBillDue}
            onChange={(e) => setNewBillDue(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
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
              max={90}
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
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>
        {billError && (
          <p className="mb-3 text-xs font-semibold text-rose-700">{billError}</p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Payable</th>
                <th className="px-3 py-2.5">Category</th>
                <th className="px-3 py-2.5 text-right">Amount ₹</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5">Recurring</th>
                <th className="px-3 py-2.5">Deferrable</th>
                <th className="px-3 py-2.5 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {state.bills.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    No fixed bills in ledger.
                  </td>
                </tr>
              ) : (
                state.bills.map((bill) => {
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
                            <Lock className="h-3 w-3" />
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
                            onUpdateState({
                              ...state,
                              bills: state.bills.filter(
                                (b) => b.id !== bill.id
                              ),
                            })
                          }
                          className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      <Modal
        open={resetModalOpen}
        title="Reset to Sample Business Data?"
        onClose={() => setResetModalOpen(false)}
      >
        <p className="text-sm text-slate-600 mb-5">
          This will replace your current edits with the pre-loaded{' '}
          <strong>Sahyadri Precision Packaging Pvt. Ltd.</strong> dataset.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setResetModalOpen(false)}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onResetSampleData();
              setResetModalOpen(false);
            }}
            className="rounded-lg bg-rose-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-800"
          >
            Confirm Reset
          </button>
        </div>
      </Modal>
    </div>
  );
}
