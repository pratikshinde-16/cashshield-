import { z } from 'zod';
import { formatINR, parseIsoDate } from './formatters.ts';
import { enforceBillDeferability } from './forecast.ts';
import type {
  Bill,
  BillCategory,
  ForecastResult,
  Invoice,
  LedgerState,
} from './types.ts';

export const MAX_CSV_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Neutralizes CSV formula-injection payloads on export or import by prefixing
 * dangerous leading characters (=, +, -, @, tab, CR) with a single quote.
 */
export function sanitizeCsvCell(value: string | number | boolean): string {
  const raw = String(value).replace(/\0/g, '').trim();
  const safe = FORMULA_PREFIX_REGEX.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Strips leading dangerous formula triggers or single-quote escapes when
 * reading text fields from CSV input and truncates to maxLen.
 */
export function sanitizeTextField(raw: string, maxLen = 120): string {
  let cleaned = raw.replace(/\0/g, '').trim();
  if (cleaned.startsWith("'") && FORMULA_PREFIX_REGEX.test(cleaned.slice(1))) {
    cleaned = cleaned.slice(1);
  }
  while (FORMULA_PREFIX_REGEX.test(cleaned)) {
    cleaned = cleaned.slice(1).trimStart();
  }
  return cleaned.slice(0, maxLen).trim();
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
  name: z.string().trim().min(1, 'Business name is required').max(120),
  location: z.string().trim().min(1, 'Location is required').max(120),
  startingCash: finiteNumber
    .min(-100_000_000, 'Starting cash too low')
    .max(1_000_000_000, 'Starting cash too high'),
  safetyBuffer: finiteNumber.min(0).max(500_000),
  udyamCategory: z.enum(['micro', 'small', 'medium', 'unregistered']),
  rbiBankRatePercent: finiteNumber.min(0).max(25),
  monthlyInputTaxCredit: finiteNumber.min(0).max(100_000_000),
  referenceDate: isoDateSchema,
});

export const buyerSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1, 'Buyer name is required').max(120),
  avgDelayDays: finiteNumber.int().min(0).max(365),
  lastThreeDelays: z.tuple([
    finiteNumber.int().min(0).max(365),
    finiteNumber.int().min(0).max(365),
    finiteNumber.int().min(0).max(365),
  ]),
  hasWrittenAgreement: z.boolean(),
  contactName: z.string().trim().min(1).max(120),
});

export const invoiceSchema = z.object({
  id: z.string().trim().min(1, 'Invoice ID is required').max(60),
  buyerId: z.string().trim().min(1, 'Buyer is required').max(60),
  baseAmount: finiteNumber.positive('Base amount must be > 0').max(1_000_000_000),
  gstRatePercent: finiteNumber.min(0).max(28),
  totalAmount: finiteNumber.positive('Total amount must be > 0').max(1_280_000_000),
  invoiceDate: isoDateSchema,
  dueDate: isoDateSchema,
  status: z.enum(['unpaid', 'paid']),
  earlyPayEligible: z.boolean(),
});

export const billSchema = z
  .object({
    id: z.string().trim().min(1, 'Bill ID is required').max(60),
    title: z.string().trim().min(1, 'Bill title is required').max(120),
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
    maxDeferDays: finiteNumber.int().min(0).max(90),
    deferralFeePercent: finiteNumber.min(0).max(25),
  })
  .transform((bill) => enforceBillDeferability(bill));

export const ledgerStateSchema = z.object({
  business: businessProfileSchema,
  buyers: z.array(buyerSchema),
  invoices: z.array(invoiceSchema),
  bills: z.array(billSchema),
});

export function parseAndValidateLedgerJson(rawJson: string): LedgerState | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const result = ledgerStateSchema.safeParse(parsed);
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
  rowNumber: number; // 1-based CSV file line number (including header)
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
      id: sanitizeTextField(get('id'), 60),
      buyerId: sanitizeTextField(get('buyerId'), 60),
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
      const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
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
      id: sanitizeTextField(get('id'), 60),
      title: sanitizeTextField(get('title'), 120),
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
      const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      errors.push({ rowNumber: r + 1, reason: msg });
    } else {
      validRows.push(parsed.data);
    }
  }

  return { validRows, errors, headerError: null };
}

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
