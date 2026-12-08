const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Formats an integer or decimal rupee amount using the Indian numbering system
 * (e.g., ₹4,15,000 or -₹2,18,000).
 *
 * @param amount - Monetary value in Indian Rupees.
 * @returns Formatted INR currency string.
 */
export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '₹0';
  }
  const rounded = Math.round(amount);
  if (rounded < 0) {
    return `-₹${inrFormatter.format(Math.abs(rounded))}`;
  }
  return `₹${inrFormatter.format(rounded)}`;
}

/**
 * Formats INR into compact Lakh/Crore notation (e.g., ₹2.38L, ₹1.15 Cr, ₹45,000).
 *
 * @param amount - Monetary value in Indian Rupees.
 * @returns Compact formatted INR string.
 */
export function formatCompactINR(amount: number): string {
  if (!Number.isFinite(amount)) {
    return '₹0';
  }
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_00_00_000) {
    return `${sign}₹${(abs / 1_00_00_000).toFixed(2)} Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${(abs / 1_00_000).toFixed(2)}L`;
  }
  return `${sign}₹${inrFormatter.format(Math.round(abs))}`;
}

/**
 * Formats a numeric percentage with fixed decimal precision.
 *
 * @param value - Percentage value (e.g., 18.5).
 * @param decimals - Number of decimal places (defaults to 1).
 * @returns Formatted percentage string.
 */
export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) {
    return '0%';
  }
  return `${value.toFixed(decimals)}%`;
}

export interface ParsedIsoDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

/**
 * Determines whether a Gregorian calendar year is a leap year.
 *
 * @param year - Full four-digit year.
 * @returns True if leap year, false otherwise.
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Returns the exact number of days in a given calendar month and year.
 *
 * @param year - Full four-digit year.
 * @param month - 1-based month number (1..12).
 * @returns Number of days in that month.
 */
export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

/**
 * Strictly parses a YYYY-MM-DD string, rejecting non-existent calendar dates
 * such as 2026-02-30 or 2026-13-01.
 *
 * @param iso - Candidate ISO calendar date string.
 * @returns Parsed year, month, and day object, or null if invalid.
 */
export function parseIsoDate(iso: string): ParsedIsoDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    return null;
  }
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) {
    return null;
  }
  return { year, month, day };
}

/**
 * Formats numeric year, month, and day values into a zero-padded YYYY-MM-DD string.
 *
 * @param year - Full four-digit year.
 * @param month - 1-based month (1..12).
 * @param day - 1-based day of month (1..31).
 * @returns ISO date string (YYYY-MM-DD).
 */
export function formatIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toUtcMs(parsed: ParsedIsoDate): number {
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day);
}

/**
 * Adds a signed integer number of days to an ISO date in pure UTC arithmetic.
 *
 * @param isoDate - Base date in YYYY-MM-DD format.
 * @param days - Signed integer days to add.
 * @returns Resulting ISO date string in YYYY-MM-DD format.
 */
export function addDays(isoDate: string, days: number): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const utc = new Date(toUtcMs(parsed) + Math.trunc(days) * 86_400_000);
  return formatIsoDate(
    utc.getUTCFullYear(),
    utc.getUTCMonth() + 1,
    utc.getUTCDate()
  );
}

/**
 * Returns whole-day difference (toIso - fromIso) using UTC midnight arithmetic.
 *
 * @param fromIso - Start date in YYYY-MM-DD format.
 * @param toIso - End date in YYYY-MM-DD format.
 * @returns Signed integer day difference.
 */
export function diffDays(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIso);
  if (!from || !to) {
    throw new Error(`Invalid ISO date comparison: ${fromIso} -> ${toIso}`);
  }
  return Math.round((toUtcMs(to) - toUtcMs(from)) / 86_400_000);
}

/**
 * Advances an ISO date by `months` calendar months, clamping the day-of-month
 * safely to the target month's length (e.g., 31 Jan -> 28 Feb -> 31 Mar when anchorDay=31).
 *
 * @param isoDate - Starting ISO date (YYYY-MM-DD).
 * @param months - Signed integer months to advance.
 * @param anchorDay - Optional preferred day-of-month to preserve across short months.
 * @returns Resulting clamped ISO date string.
 */
export function addMonthsClamped(
  isoDate: string,
  months: number,
  anchorDay?: number
): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const totalMonths = parsed.year * 12 + (parsed.month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const desiredDay = anchorDay ?? parsed.day;
  const clampedDay = Math.min(desiredDay, daysInMonth(targetYear, targetMonth));
  return formatIsoDate(targetYear, targetMonth, clampedDay);
}

/**
 * Formats an ISO date as a readable Indian business date (e.g., "07 Dec 2026").
 *
 * @param isoDate - ISO date string (YYYY-MM-DD).
 * @returns Human-readable date string.
 */
export function formatDisplayDate(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) {
    return isoDate;
  }
  const monthLabel = MONTH_SHORT[parsed.month - 1] ?? 'Jan';
  return `${String(parsed.day).padStart(2, '0')} ${monthLabel} ${parsed.year}`;
}

/**
 * Formats an ISO date into a compact axis label (e.g., "7 Dec").
 *
 * @param isoDate - ISO date string (YYYY-MM-DD).
 * @returns Short day-and-month label.
 */
export function formatShortDate(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) {
    return isoDate;
  }
  const monthLabel = MONTH_SHORT[parsed.month - 1] ?? 'Jan';
  return `${parsed.day} ${monthLabel}`;
}

/**
 * Returns the current local calendar date formatted as YYYY-MM-DD.
 *
 * @returns Today's ISO date string.
 */
export function getTodayIsoDate(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
