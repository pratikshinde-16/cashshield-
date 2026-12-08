import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { CsvRowError } from '../../engine/validation.ts';

export interface CsvImportFeedbackState {
  kind: 'invoices' | 'bills';
  importedCount: number;
  headerError: string | null;
  errors: CsvRowError[];
}

export function CsvImportFeedback({
  feedback,
}: {
  feedback: CsvImportFeedbackState;
}) {
  const hasWarnings = Boolean(
    feedback.headerError || feedback.errors.length > 0
  );

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border p-3.5 text-xs ${
        hasWarnings
          ? 'border-amber-300 bg-amber-50 text-amber-950'
          : 'border-emerald-300 bg-emerald-50 text-emerald-950'
      }`}
    >
      <div className="flex items-center gap-2 font-bold">
        {hasWarnings ? (
          <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
        ) : (
          <CheckCircle2
            className="h-4 w-4 text-emerald-700"
            aria-hidden="true"
          />
        )}
        <span>
          CSV Import ({feedback.kind}): {feedback.importedCount} valid row(s)
          loaded
          {feedback.errors.length > 0
            ? `, ${feedback.errors.length} row(s) rejected`
            : ''}
        </span>
      </div>
      {feedback.headerError && (
        <p className="mt-1.5 font-medium text-rose-800">
          {feedback.headerError}
        </p>
      )}
      {feedback.errors.length > 0 && (
        <ul className="mt-2 max-h-36 overflow-y-auto space-y-1 border-t border-amber-200 pt-2">
          {feedback.errors.map((err, i) => (
            <li key={`${err.rowNumber}-${i}`}>
              <strong>Row {err.rowNumber}:</strong> {err.reason}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
