import { useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import type {
  Bill,
  Buyer,
  ForecastResult,
  Invoice,
  LedgerState,
} from '../../engine/types.ts';
import {
  importBillsFromCsv,
  importInvoicesFromCsv,
  validateCsvFileMetadata,
} from '../../engine/validation.ts';
import { triggerCsvDownload } from '../../utils/download.ts';
import { Card } from '../ui/Primitives.tsx';
import { CsvExportCard } from './CsvExportCard.tsx';
import {
  CsvImportFeedback,
  type CsvImportFeedbackState,
} from './CsvImportFeedback.tsx';
import { BILL_TEMPLATE_CSV, INVOICE_TEMPLATE_CSV } from './csvTemplates.ts';

export function CsvManagerPanel({
  state,
  forecast,
  onUpdateState,
  onNotify,
}: {
  state: LedgerState;
  forecast: ForecastResult;
  onUpdateState: (next: LedgerState) => void;
  onNotify: (msg: string, tone?: 'emerald' | 'amber' | 'rose') => void;
}) {
  const [csvFeedback, setCsvFeedback] =
    useState<CsvImportFeedbackState | null>(null);
  const [isDraggingCsv, setIsDraggingCsv] = useState(false);
  const [csvImportType, setCsvImportType] = useState<'invoices' | 'bills'>(
    'invoices'
  );

  const processCsvFile = async (file: File, kind: 'invoices' | 'bills') => {
    const metadataError = validateCsvFileMetadata({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (metadataError) {
      setCsvFeedback({
        kind,
        importedCount: 0,
        headerError: metadataError,
        errors: [],
      });
      onNotify(metadataError, 'rose');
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
        const existingMap = new Map<string, Invoice>(
          state.invoices.map((i) => [i.id, i])
        );
        for (const row of result.validRows) existingMap.set(row.id, row);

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
        onNotify(
          'No valid invoice rows imported. Check CSV errors below.',
          'rose'
        );
      }
      return;
    }

    const result = importBillsFromCsv(text);
    setCsvFeedback({
      kind: 'bills',
      importedCount: result.validRows.length,
      headerError: result.headerError,
      errors: result.errors,
    });
    if (result.validRows.length > 0) {
      const existingMap = new Map<string, Bill>(
        state.bills.map((b) => [b.id, b])
      );
      for (const row of result.validRows) existingMap.set(row.id, row);
      onUpdateState({ ...state, bills: Array.from(existingMap.values()) });
      onNotify(
        `Imported ${result.validRows.length} valid bill(s)${result.errors.length > 0 ? ` (${result.errors.length} rejected)` : ''}.`,
        result.errors.length > 0 ? 'amber' : 'emerald'
      );
    } else {
      onNotify('No valid bill rows imported. Check CSV errors below.', 'rose');
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Validated CSV Import &amp; Export
          </h2>
          <p className="text-xs text-slate-600">
            Strict Zod row validation (2 MB max, 2,000 rows max) with automatic
            CSV formula injection sanitization on import and export.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              triggerCsvDownload('invoices_template.csv', INVOICE_TEMPLATE_CSV)
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            Invoices Template
          </button>
          <button
            type="button"
            onClick={() =>
              triggerCsvDownload('bills_template.csv', BILL_TEMPLATE_CSV)
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            Bills Template
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-3">
          <div
            className="flex items-center gap-2"
            role="group"
            aria-label="CSV import target"
          >
            <span className="text-xs font-semibold text-slate-700">
              Import Target:
            </span>
            {(['invoices', 'bills'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={csvImportType === kind}
                onClick={() => setCsvImportType(kind)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  csvImportType === kind
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                {kind === 'invoices' ? 'Invoices CSV' : 'Bills CSV'}
              </button>
            ))}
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
            <Upload className="mb-2 h-6 w-6 text-slate-500" aria-hidden="true" />
            <p className="text-xs font-semibold text-slate-800">
              Drag &amp; drop your{' '}
              {csvImportType === 'invoices' ? 'Invoices' : 'Bills'} CSV here, or
              select a file
            </p>
            <label
              htmlFor="csv-file-upload"
              className="mt-2 cursor-pointer rounded-lg bg-white border border-slate-300 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-blue-600"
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

          {csvFeedback && <CsvImportFeedback feedback={csvFeedback} />}
        </div>

        <CsvExportCard state={state} forecast={forecast} />
      </div>
    </Card>
  );
}
