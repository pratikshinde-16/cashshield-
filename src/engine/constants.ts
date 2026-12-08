import type { BillCategory } from './types.ts';

/** Standard rolling liquidity projection window in calendar days (Day 0..60). */
export const FORECAST_HORIZON_DAYS = 60;

/** Indian GST GSTR-3B monthly remittance calendar day. */
export const GST_REMITTANCE_DAY_OF_MONTH = 20;

/** Hard guardrail: statutory, debt, rent, and payroll commitments are never deferrable. */
export const NON_DEFERRABLE_BILL_CATEGORIES: readonly BillCategory[] = [
  'payroll',
  'rent',
  'emi',
  'tax',
];

/** MSMED Act 2006 Section 15 statutory maximum payment window with a written agreement (days). */
export const MSMED_LIMIT_WITH_AGREEMENT_DAYS = 45;

/** MSMED Act 2006 Section 15 statutory payment window without a written agreement (days). */
export const MSMED_LIMIT_NO_AGREEMENT_DAYS = 15;

/** Threshold (days before statutory limit) to flag invoices as approaching breach. */
export const MSMED_APPROACHING_WARNING_DAYS = 7;

/** MSMED Act Section 16 statutory compound interest multiplier on the RBI Bank Rate. */
export const MSMED_SECTION_16_RBI_MULTIPLIER = 3;

/** Default RBI Bank Rate (%) used when initializing a sample business profile. */
export const DEFAULT_RBI_BANK_RATE_PERCENT = 6.75;

/** Cost of Doing Nothing benchmark: emergency NBFC/working-capital bridge credit annual rate. */
export const EMERGENCY_BRIDGE_ANNUAL_RATE = 0.24;

/** Cost of Doing Nothing benchmark: minimum lender lock-in period (days) for bridge credit. */
export const EMERGENCY_BRIDGE_MIN_DAYS = 30;

/** Cost of Doing Nothing benchmark: flat NACH/cheque bounce fee per missed EMI (INR). */
export const EMI_BOUNCE_FLAT_FEE_INR = 2500;

/** Cost of Doing Nothing benchmark: penal charge rate on bounced EMI principal (2%). */
export const EMI_PENAL_CHARGE_RATE = 0.02;

/** Statutory interest rate for late GSTR-3B remittance (18% p.a.). */
export const GST_LATE_ANNUAL_RATE = 0.18;

/** Statutory late fee per day for delayed GSTR-3B payment (INR). */
export const GST_LATE_DAILY_FEE_INR = 50;

/** Opportunity/strain rate applied when balance dips below safety buffer without going negative. */
export const BUFFER_EROSION_ANNUAL_RATE = 0.12;

/** Maximum number of high-impact target groups evaluated by the rescue branch-and-bound solver. */
export const MAX_RESCUE_OPTIMIZER_TARGETS = 10;

/** Node exploration ceiling for the bounded rescue DFS solver to guarantee <20ms latency. */
export const MAX_RESCUE_OPTIMIZER_NODES = 120_000;

/** Tier 1 early-payment discount rate offered to accelerate delayed receivables (%). */
export const EARLY_DISCOUNT_TIER1_PERCENT = 1.5;

/** Tier 2 express early-payment discount rate offered to accelerate receivables (%). */
export const EARLY_DISCOUNT_TIER2_PERCENT = 2.5;

/** Earliest day index to which an early-payment collection can be accelerated. */
export const MIN_SAFE_RESCUE_DAY_INDEX = 2;

/** Single-buyer open-receivables share (%) at or above which concentration risk is High/Critical. */
export const CONCENTRATION_HIGH_THRESHOLD_PERCENT = 40;

/** Single-buyer open-receivables share (%) at or above which concentration risk is Elevated. */
export const CONCENTRATION_ELEVATED_THRESHOLD_PERCENT = 30;

/** Maximum trailing average delay (days) for Buyer Grade A (Reliable). */
export const BUYER_GRADE_A_MAX_DAYS = 5;

/** Maximum trailing average delay (days) for Buyer Grade B (Moderate). */
export const BUYER_GRADE_B_MAX_DAYS = 15;

/** Maximum trailing average delay (days) for Buyer Grade C (Slow Payer). */
export const BUYER_GRADE_C_MAX_DAYS = 30;

/** Upper bound for the interactive Safety Buffer slider and input (INR). */
export const MAX_SAFETY_BUFFER_INR = 500_000;

/** Step increment for the interactive Safety Buffer slider (INR). */
export const SAFETY_BUFFER_STEP_INR = 25_000;

/** Growth-order stress-test upfront raw-material outflow (INR) on Day 3. */
export const GROWTH_ORDER_OUTFLOW_INR = 300_000;

/** Day index when the growth-order raw-material advance debits. */
export const GROWTH_ORDER_OUTFLOW_DAY = 3;

/** Growth-order stress-test customer invoice total (INR) arriving on Day 52. */
export const GROWTH_ORDER_INFLOW_INR = 800_000;

/** Growth-order stress-test nominal due day index (before 22d delay pushes it to Day 52). */
export const GROWTH_ORDER_INVOICE_DUE_DAY = 30;

/** Growth-order stress-test simulated buyer delay (days). */
export const GROWTH_ORDER_BUYER_DELAY_DAYS = 22;

/** Growth-order stress-test GST rate (%). */
export const GROWTH_ORDER_GST_RATE_PERCENT = 18;

/** Maximum allowed uploaded CSV file size in bytes (2 MB). */
export const MAX_CSV_FILE_BYTES = 2 * 1024 * 1024;

/** Maximum allowed data rows in a single imported CSV file. */
export const MAX_CSV_ROWS = 2000;

/** Maximum character length for sanitized text fields (business/buyer/bill titles). */
export const MAX_TEXT_FIELD_LENGTH = 120;

/** Maximum character length for identifier fields (invoice ID, buyer ID, bill ID). */
export const MAX_ID_FIELD_LENGTH = 60;

/** Maximum allowed deferral window (days) for a deferrable supplier bill. */
export const MAX_BILL_DEFER_DAYS = 90;

/** Maximum allowed trailing buyer delay (days) in validation schemas. */
export const MAX_BUYER_DELAY_DAYS = 365;

/** Browser localStorage key for persisted CashShield ledger state. */
export const STORAGE_KEY = 'cashshield_state_v1';
