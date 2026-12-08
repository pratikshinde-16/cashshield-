import { z } from 'zod';
import {
  MAX_BILL_DEFER_DAYS,
  MAX_BUYER_DELAY_DAYS,
  MAX_CSV_FILE_BYTES,
  MAX_CSV_ROWS,
  MAX_ID_FIELD_LENGTH,
  MAX_SAFETY_BUFFER_INR,
  MAX_TEXT_FIELD_LENGTH,
} from './constants.ts';
import { formatINR, parseIsoDate } from './formatters.ts';
import { enforceBillDeferability } from './forecast.ts';
import type {
  Bill,
  BillCategory,
  ForecastResult,
  Invoice,
  LedgerState,
} from './types.ts';

export { MAX_CSV_FILE_BYTES, MAX_CSV_ROWS };

/** Matches dangerous CSV formula triggers even when preceded by spaces, tabs, or CRs. */
const FORMULA_INJECTION_REGEX = /^[\s\t\r]*[=+\-@]/;

/** Matches bare leading control characters that can trigger spreadsheet formula parsing. */
const CONTROL_PREFIX_REGEX = /^[\t\r]/;

/** Keys that could pollute Object.prototype if retained from untrusted JSON. */
const DANGEROUS_OBJECT_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/** Safe MIME types permitted for CSV uploads when provided by the browser. */
const ALLOWED_CSV_MIME_TYPES: ReadonlySet<string> = new Set([
  'text/csv',
  'application/csv',
  'text/plain',
  'application/vnd.ms-excel',
]);

/**
 * Recursively strips prototype-pollution keys (`__proto__`, `constructor`,
 * `prototype`) from parsed JSON data before schema validation.
 *
 * @param input - Untrusted value parsed from JSON.
 * @param depth - Current recursion depth guard.
 * @returns Sanitized deep copy free of dangerous prototype keys.
 */
export function stripDangerousKeys(input: unknown, depth = 0): unknown {
  if (depth > 32 || input === null || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => stripDangerousKeys(item, depth + 1));
  }
  const cleanObj: Record<string, unknown> = {};
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (DANGEROUS_OBJECT_KEYS.has(key)) {
      continue;
    }
    const rawVal = (input as Record<string, unknown>)[key];
    Object.defineProperty(cleanObj, key, {
      value: stripDangerousKeys(rawVal, depth + 1),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return cleanObj;
}

/**
 * Validates uploaded CSV file metadata (`.csv` extension, safe MIME type, and
 * <= 2 MB file size limit).
 *
 * @param file - File metadata (`name`, optional `type`, and `size` in bytes).
 * @returns Descriptive error string if invalid, or null if valid.
 */
export function validateCsvFileMetadata(file: {
  name: string;
  type?: string;
  size: number;
}): string | null {
  if (file.size > MAX_CSV_FILE_BYTES) {
    return 'CSV file exceeds maximum allowed size of 2 MB.';
  }
  const lowerName = file.name.trim().toLowerCase();
  if (!lowerName.endsWith('.csv')) {
    return 'Invalid file type: only .csv files are supported.';
  }
  const mime = (file.type ?? '').trim().toLowerCase();
  if (mime !== '' && !ALLOWED_CSV_MIME_TYPES.has(mime)) {
    return `Unsupported CSV MIME type "${mime}".`;
  }
  return null;
}

/**
 * Sanitizes a download filename to safe alphanumeric/dot/dash/underscore characters
 * and prevents path traversal sequences.
 *
 * @param filename - Requested download filename.
 * @returns Safe `.csv` filename.
 */
export function sanitizeDownloadFilename(filename: string): string {
  const base = filename
    .replace(/\0/g, '')
    .replace(/^.*[/\\]/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '');
  if (!base) {
    return 'cashshield_export.csv';
  }
  return base.toLowerCase().endsWith('.csv') ? base : `${base}.csv`;
}

/**
 * Neutralizes CSV formula-injection payloads on export by prefixing dangerous
 * values matching `/^[\s\t\r]*[=+\-@]/` (or leading tab/CR) with a single quote
 * and applying RFC-4180 quoting when needed.
 *
 * @param value - Cell value to serialize safely into CSV.
 * @returns Escaped CSV cell string.
 */
export function sanitizeCsvCell(value: string | number | boolean): string {
  const raw = String(value).replace(/\0/g, '');
  const trimmed = raw.trim();
  const isDangerous =
    FORMULA_INJECTION_REGEX.test(raw) ||
    FORMULA_INJECTION_REGEX.test(trimmed) ||
    CONTROL_PREFIX_REGEX.test(raw);
  const safe = isDangerous ? `'${trimmed || raw}` : trimmed;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Strips leading dangerous formula triggers (including leading whitespace/tabs
 * or single-quote escapes) when reading text fields from CSV input and truncates
 * to `maxLen` (capped at `MAX_TEXT_FIELD_LENGTH` = 120 chars).
 *
 * @param raw - Untrusted cell text from CSV input.
 * @param maxLen - Maximum permitted character length (default 120).
 * @returns Sanitized plain text string.
 */
export function sanitizeTextField(
  raw: string,
  maxLen = MAX_TEXT_FIELD_LENGTH
): string {
  let cleaned = raw.replace(/\0/g, '').trim();
  while (
    (cleaned.startsWith("'") && FORMULA_INJECTION_REGEX.test(cleaned.slice(1))) ||
    FORMULA_INJECTION_REGEX.test(cleaned)
  ) {
    if (cleaned.startsWith("'")) {
      cleaned = cleaned.slice(1).trimStart();
    } else {
      cleaned = cleaned.replace(/^[\s\t\r]*[=+\-@]+/, '').trimStart();
    }
  }
  const effectiveMax = Math.min(Math.max(1, maxLen), MAX_TEXT_FIELD_LENGTH);
  return cleaned.slice(0, effectiveMax).trim();
}

export const isoDateSchema = z
  .string()
  .trim()
  .refine((val) => parseIsoDate(val) !== null, {
    message: 'Invalid calendar date (expected YYYY-MM-DD)',
  });

const finiteNumber = z
  .number({ invalid_type_error: 'Must be a valid number' })
  .finite('Value must be finite');

export const businessProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Business name is required')
    .max(MAX_TEXT_FIELD_LENGTH),
  location: z
    .string()
    .trim()
    .min(1, 'Location is required')
    .max(MAX_TEXT_FIELD_LENGTH),
  startingCash: finiteNumber
    .min(-100_000_000, 'Starting cash too low')
    .max(1_000_000_000, 'Starting cash too high'),
  safetyBuffer: finiteNumber.min(0).max(MAX_SAFETY_BUFFER_INR),
  udyamCategory: z.enum(['micro', 'small', 'medium', 'unregistered']),
  rbiBankRatePercent: finiteNumber.min(0).max(25),
  monthlyInputTaxCredit: finiteNumber.min(0).max(100_000_000),
  referenceDate: isoDateSchema,
});

export const buyerSchema = z.object({
  id: z.string().trim().min(1).max(MAX_ID_FIELD_LENGTH),
  name: z
    .string()
    .trim()
    .min(1, 'Buyer name is required')
    .max(MAX_TEXT_FIELD_LENGTH),
  avgDelayDays: finiteNumber.int().min(0).max(MAX_BUYER_DELAY_DAYS),
  lastThreeDelays: z.tuple([
    finiteNumber.int().min(0).max(MAX_BUYER_DELAY_DAYS),
    finiteNumber.int().min(0).max(MAX_BUYER_DELAY_DAYS),
    finiteNumber.int().min(0).max(MAX_BUYER_DELAY_DAYS),
  ]),
  hasWrittenAgreement: z.boolean(),
  contactName: z.string().trim().min(1).max(MAX_TEXT_FIELD_LENGTH),
});

export const invoiceSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1, 'Invoice ID is required')
    .max(MAX_ID_FIELD_LENGTH),
  buyerId: z
    .string()
    .trim()
    .min(1, 'Buyer is required')
    .max(MAX_ID_FIELD_LENGTH),
  baseAmount: finiteNumber
    .positive('Base amount must be > 0')
    .max(1_000_000_000),
  gstRatePercent: finiteNumber.min(0).max(28),
  totalAmount: finiteNumber
    .positive('Total amount must be > 0')
    .max(1_280_000_000),
  invoiceDate: isoDateSchema,
  dueDate: isoDateSchema,
  status: z.enum(['unpaid', 'paid']),
  earlyPayEligible: z.boolean(),
});

export const billSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1, 'Bill ID is required')
      .max(MAX_ID_FIELD_LENGTH),
    title: z
      .string()
      .trim()
      .min(1, 'Bill title is required')
      .max(MAX_TEXT_FIELD_LENGTH),
    category: z.enum([
      'payroll',
      'rent',
      'emi',
      'supplier',
      'utility',
      'tax',
      'other',
    ]),
    amount: finiteNumber.positive('Bill amount must be > 0').max(1_000_000_000),
    dueDate: isoDateSchema,
    recurringMonthly: z.boolean(),
    isDeferrable: z.boolean(),
    maxDeferDays: finiteNumber.int().min(0).max(MAX_BILL_DEFER_DAYS),
    deferralFeePercent: finiteNumber.min(0).max(25),
  })
  .transform((bill) => enforceBillDeferability(bill));

export const ledgerStateSchema = z.object({
  business: businessProfileSchema,
  buyers: z.array(buyerSchema),
  invoices: z.array(invoiceSchema),
  bills: z.array(billSchema),
});

/**
 * Safely parses raw JSON from browser storage, strips prototype-pollution keys
 * (`__proto__`, `constructor`, `prototype`), and validates against `ledgerStateSchema`.
 *
 * @param rawJson - Raw JSON string from localStorage.
 * @returns Validated `LedgerState` or `null` if malformed/corrupted.
 */
export function parseAndValidateLedgerJson(rawJson: string): LedgerState | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const sanitized = stripDangerousKeys(parsed);
    const result = ledgerStateSchema.safeParse(sanitized);
    if (!result.success) {
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}

/**
 * RFC-4180 style CSV parser handling quoted fields and escaped double quotes.
 *
 * @param csvText - Raw CSV file contents.
 * @returns 2D matrix of string cells (header + non-empty rows).
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const text = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) {
    rows.push(row);
  }

  return rows;
}

export interface CsvRowError {
  rowNumber: number;
  reason: string;
}

export interface CsvImportResult<T> {
  validRows: T[];
  errors: CsvRowError[];
  headerError: string | null;
}

function parseBoolCell(raw: string, defaultVal = false): boolean {
  const v = raw.trim().toLowerCase();
  if (v === 'true' || v === 'yes' || v === '1') return true;
  if (v === 'false' || v === 'no' || v === '0') return false;
  return defaultVal;
}

function parseNumberCell(raw: string): number {
  const cleaned = raw.replace(/[₹,\s]/g, '').trim();
  if (cleaned === '') {
    return Number.NaN;
  }
  return Number(cleaned);
}

const REQUIRED_INVOICE_HEADERS = [
  'id',
  'buyerId',
  'baseAmount',
  'gstRatePercent',
  'invoiceDate',
  'dueDate',
] as const;

/**
 * Validates and imports invoices from raw CSV text, enforcing the 2 MB size cap,
 * 2,000-row cap, required headers, Zod row validation, and formula-injection sanitization.
 *
 * @param csvText - Raw CSV string.
 * @returns Validated invoice rows, per-row errors, and any header/file-level error.
 */
export function importInvoicesFromCsv(csvText: string): CsvImportResult<Invoice> {
  if (new TextEncoder().encode(csvText).length > MAX_CSV_FILE_BYTES) {
    return {
      validRows: [],
      errors: [],
      headerError: 'CSV file exceeds maximum allowed size of 2 MB.',
    };
  }

  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      validRows: [],
      errors: [],
      headerError: 'CSV must include a header row and at least one data row.',
    };
  }

  if (matrix.length - 1 > MAX_CSV_ROWS) {
    return {
      validRows: [],
      errors: [],
      headerError: `CSV exceeds maximum allowed limit of ${MAX_CSV_ROWS.toLocaleString('en-IN')} rows.`,
    };
  }

  const headers = (matrix[0] ?? []).map((h) => h.trim());
  const colIndex = new Map<string, number>();
  headers.forEach((h, idx) => colIndex.set(h, idx));

  const missing = REQUIRED_INVOICE_HEADERS.filter((h) => !colIndex.has(h));
  if (missing.length > 0) {
    return {
      validRows: [],
      errors: [],
      headerError: `Missing required columns: ${missing.join(', ')}`,
    };
  }

  const validRows: Invoice[] = [];
  const errors: CsvRowError[] = [];

  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r] ?? [];
    const get = (name: string) => {
      const idx = colIndex.get(name);
      return idx !== undefined ? (cells[idx] ?? '').trim() : '';
    };

    const baseAmount = parseNumberCell(get('baseAmount'));
    const gstRatePercent = parseNumberCell(get('gstRatePercent'));
    const explicitTotal = get('totalAmount')
      ? parseNumberCell(get('totalAmount'))
      : Math.round(baseAmount * (1 + gstRatePercent / 100));

    const candidate = {
      id: sanitizeTextField(get('id'), MAX_ID_FIELD_LENGTH),
      buyerId: sanitizeTextField(get('buyerId'), MAX_ID_FIELD_LENGTH),
      baseAmount,
      gstRatePercent,
      totalAmount: explicitTotal,
      invoiceDate: get('invoiceDate'),
      dueDate: get('dueDate'),
      status: get('status') === 'paid' ? 'paid' : 'unpaid',
      earlyPayEligible: parseBoolCell(get('earlyPayEligible'), true),
    };

    const parsed = invoiceSchema.safeParse(candidate);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      errors.push({ rowNumber: r + 1, reason: msg });
    } else {
      validRows.push(parsed.data);
    }
  }

  return { validRows, errors, headerError: null };
}

const REQUIRED_BILL_HEADERS = [
  'id',
  'title',
  'category',
  'amount',
  'dueDate',
] as const;

const VALID_BILL_CATEGORIES: ReadonlySet<string> = new Set<BillCategory>([
  'payroll',
  'rent',
  'emi',
  'supplier',
  'utility',
  'tax',
  'other',
]);

/**
 * Validates and imports bills from raw CSV text, enforcing the 2 MB size cap,
 * 2,000-row cap, category checks, non-deferrable guardrails, and formula sanitization.
 *
 * @param csvText - Raw CSV string.
 * @returns Validated bill rows, per-row errors, and any header/file-level error.
 */
export function importBillsFromCsv(csvText: string): CsvImportResult<Bill> {
  if (new TextEncoder().encode(csvText).length > MAX_CSV_FILE_BYTES) {
    return {
      validRows: [],
      errors: [],
      headerError: 'CSV file exceeds maximum allowed size of 2 MB.',
    };
  }

  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      validRows: [],
      errors: [],
      headerError: 'CSV must include a header row and at least one data row.',
    };
  }

  if (matrix.length - 1 > MAX_CSV_ROWS) {
    return {
      validRows: [],
      errors: [],
      headerError: `CSV exceeds maximum allowed limit of ${MAX_CSV_ROWS.toLocaleString('en-IN')} rows.`,
    };
  }

  const headers = (matrix[0] ?? []).map((h) => h.trim());
  const colIndex = new Map<string, number>();
  headers.forEach((h, idx) => colIndex.set(h, idx));

  const missing = REQUIRED_BILL_HEADERS.filter((h) => !colIndex.has(h));
  if (missing.length > 0) {
    return {
      validRows: [],
      errors: [],
      headerError: `Missing required columns: ${missing.join(', ')}`,
    };
  }

  const validRows: Bill[] = [];
  const errors: CsvRowError[] = [];

  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r] ?? [];
    const get = (name: string) => {
      const idx = colIndex.get(name);
      return idx !== undefined ? (cells[idx] ?? '').trim() : '';
    };

    const rawCategory = get('category').toLowerCase();
    const amount = parseNumberCell(get('amount'));
    const maxDeferRaw = get('maxDeferDays') ? parseNumberCell(get('maxDeferDays')) : 0;
    const feeRaw = get('deferralFeePercent')
      ? parseNumberCell(get('deferralFeePercent'))
      : 0;

    if (!VALID_BILL_CATEGORIES.has(rawCategory)) {
      errors.push({
        rowNumber: r + 1,
        reason: `category: Invalid category "${rawCategory}" (expected payroll, rent, emi, supplier, utility, tax, or other)`,
      });
      continue;
    }

    const candidate = {
      id: sanitizeTextField(get('id'), MAX_ID_FIELD_LENGTH),
      title: sanitizeTextField(get('title'), MAX_TEXT_FIELD_LENGTH),
      category: rawCategory as BillCategory,
      amount,
      dueDate: get('dueDate'),
      recurringMonthly: parseBoolCell(get('recurringMonthly'), false),
      isDeferrable: parseBoolCell(get('isDeferrable'), false),
      maxDeferDays: Number.isFinite(maxDeferRaw) ? Math.round(maxDeferRaw) : 0,
      deferralFeePercent: Number.isFinite(feeRaw) ? feeRaw : 0,
    };

    const parsed = billSchema.safeParse(candidate);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      errors.push({ rowNumber: r + 1, reason: msg });
    } else {
      validRows.push(parsed.data);
    }
  }

  return { validRows, errors, headerError: null };
}

/**
 * Serializes invoices into a formula-injection-sanitized CSV string.
 *
 * @param invoices - Array of ledger invoices.
 * @returns Sanitized CSV content.
 */
export function exportInvoicesToCsv(invoices: Invoice[]): string {
  const header = [
    'id',
    'buyerId',
    'baseAmount',
    'gstRatePercent',
    'totalAmount',
    'invoiceDate',
    'dueDate',
    'status',
    'earlyPayEligible',
  ].join(',');

  const lines = invoices.map((inv) =>
    [
      sanitizeCsvCell(inv.id),
      sanitizeCsvCell(inv.buyerId),
      sanitizeCsvCell(inv.baseAmount),
      sanitizeCsvCell(inv.gstRatePercent),
      sanitizeCsvCell(inv.totalAmount),
      sanitizeCsvCell(inv.invoiceDate),
      sanitizeCsvCell(inv.dueDate),
      sanitizeCsvCell(inv.status),
      sanitizeCsvCell(inv.earlyPayEligible),
    ].join(',')
  );

  return [header, ...lines].join('\n');
}

/**
 * Serializes fixed bills into a formula-injection-sanitized CSV string.
 *
 * @param bills - Array of ledger bills.
 * @returns Sanitized CSV content.
 */
export function exportBillsToCsv(bills: Bill[]): string {
  const header = [
    'id',
    'title',
    'category',
    'amount',
    'dueDate',
    'recurringMonthly',
    'isDeferrable',
    'maxDeferDays',
    'deferralFeePercent',
  ].join(',');

  const lines = bills.map((bill) =>
    [
      sanitizeCsvCell(bill.id),
      sanitizeCsvCell(bill.title),
      sanitizeCsvCell(bill.category),
      sanitizeCsvCell(bill.amount),
      sanitizeCsvCell(bill.dueDate),
      sanitizeCsvCell(bill.recurringMonthly),
      sanitizeCsvCell(bill.isDeferrable),
      sanitizeCsvCell(bill.maxDeferDays),
      sanitizeCsvCell(bill.deferralFeePercent),
    ].join(',')
  );

  return [header, ...lines].join('\n');
}

/**
 * Serializes the 61-day cash flow forecast into a sanitized CSV string.
 *
 * @param forecast - Computed 60-day cash forecast result.
 * @returns Sanitized CSV content.
 */
export function exportForecastToCsv(forecast: ForecastResult): string {
  const header = [
    'dayIndex',
    'date',
    'expectedInflow',
    'expectedOutflow',
    'expectedBalance',
    'realisticInflow',
    'realisticOutflow',
    'realisticBalance',
    'netGstPayable',
    'notes',
  ].join(',');

  const lines = forecast.daily.map((pt) => {
    const notes = pt.realisticEvents
      .map((e) => `${e.direction === 'inflow' ? '+' : '-'}${e.label} (${formatINR(e.amount)})`)
      .join(' | ');
    return [
      sanitizeCsvCell(pt.dayIndex),
      sanitizeCsvCell(pt.date),
      sanitizeCsvCell(pt.expectedInflow),
      sanitizeCsvCell(pt.expectedOutflow),
      sanitizeCsvCell(pt.expectedBalance),
      sanitizeCsvCell(pt.realisticInflow),
      sanitizeCsvCell(pt.realisticOutflow),
      sanitizeCsvCell(pt.realisticBalance),
      sanitizeCsvCell(pt.gstEvent ? pt.gstEvent.netGstPayable : 0),
      sanitizeCsvCell(notes),
    ].join(',');
  });

  return [header, ...lines].join('\n');
}
