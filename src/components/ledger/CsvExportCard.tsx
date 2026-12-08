import { Download } from 'lucide-react';
import type { ForecastResult, LedgerState } from '../../engine/types.ts';
import {
  exportBillsToCsv,
  exportForecastToCsv,
  exportInvoicesToCsv,
} from '../../engine/validation.ts';
import { triggerCsvDownload } from '../../utils/download.ts';

export function CsvExportCard({
  state,
  forecast,
}: {
  state: LedgerState;
  forecast: ForecastResult;
}) {
  return (
    <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col justify-between space-y-3">
      <div>
        <h3 className="text-sm font-bold text-slate-900">
          Export Current Ledger &amp; Forecast
        </h3>
        <p className="mt-1 text-xs text-slate-600">
          Download sanitized CSV snapshots for Excel, Tally review, or CA audits.
        </p>
      </div>
      <div className="space-y-2">
        <button
          type="button"
          onClick={() =>
            triggerCsvDownload(
              'cashshield_invoices.csv',
              exportInvoicesToCsv(state.invoices)
            )
          }
          className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span>Export Invoices ({state.invoices.length})</span>
          <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() =>
            triggerCsvDownload(
              'cashshield_bills.csv',
              exportBillsToCsv(state.bills)
            )
          }
          className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span>Export Fixed Bills ({state.bills.length})</span>
          <Download className="h-4 w-4 text-slate-500" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() =>
            triggerCsvDownload(
              'cashshield_60day_forecast.csv',
              exportForecastToCsv(forecast)
            )
          }
          className="flex w-full items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span>Export 60-Day Cash Flow CSV</span>
          <Download className="h-4 w-4 text-blue-700" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
