import {
  addDays,
  addMonthsClamped,
  getTodayIsoDate,
  parseIsoDate,
} from '../engine/formatters.ts';
import type { LedgerState } from '../engine/types.ts';

export const DEFAULT_SAMPLE_REFERENCE_DATE = '2026-12-07';

/**
 * Generates the pre-loaded realistic Indian MSME dataset:
 * Sahyadri Precision Packaging Pvt. Ltd. (Chakan MIDC Phase II, Pune).
 * Uses relative date offsets from `referenceDate` so the dataset stays
 * mathematically fresh and consistent on any date.
 */
export function createSampleBusinessState(
  referenceDate: string = getTodayIsoDate()
): LedgerState {
  const refParsed = parseIsoDate(referenceDate);
  const ref = refParsed ? referenceDate : DEFAULT_SAMPLE_REFERENCE_DATE;
  const prevMonthDate = addMonthsClamped(ref, -1, 15);
  const currentMonthStart = `${ref.slice(0, 7)}-02`;
  const currentMonthInvoiceDate = currentMonthStart <= ref ? currentMonthStart : ref;

  return {
    business: {
      name: 'Sahyadri Precision Packaging Pvt. Ltd.',
      location: 'Chakan MIDC Phase II, Pune, Maharashtra',
      startingCash: 415000,
      safetyBuffer: 100000,
      udyamCategory: 'small',
      rbiBankRatePercent: 6.75,
      monthlyInputTaxCredit: 62000,
      referenceDate: ref,
    },
    buyers: [
      {
        id: 'buyer-apex',
        name: 'Apex Auto Components Ltd.',
        avgDelayDays: 36,
        lastThreeDelays: [32, 41, 35],
        hasWrittenAgreement: true,
        contactName: 'Rajesh Deshmukh',
      },
      {
        id: 'buyer-deccan',
        name: 'Deccan Pharma Labs Pvt. Ltd.',
        avgDelayDays: 22,
        lastThreeDelays: [19, 25, 22],
        hasWrittenAgreement: true,
        contactName: 'Sneha Kulkarni',
      },
      {
        id: 'buyer-kalyani',
        name: 'Kalyani Consumer Goods',
        avgDelayDays: 11,
        lastThreeDelays: [10, 14, 9],
        hasWrittenAgreement: true,
        contactName: 'Vikram Joshi',
      },
      {
        id: 'buyer-western',
        name: 'Western Agro Foods',
        avgDelayDays: 3,
        lastThreeDelays: [2, 5, 2],
        hasWrittenAgreement: false,
        contactName: 'Anjali Patwardhan',
      },
      {
        id: 'buyer-narmada',
        name: 'Narmada Electronics Systems',
        avgDelayDays: 26,
        lastThreeDelays: [24, 29, 25],
        hasWrittenAgreement: false,
        contactName: 'Suresh Iyer',
      },
    ],
    invoices: [
      {
        id: 'INV-SPP-2019',
        buyerId: 'buyer-apex',
        baseAmount: 420000,
        gstRatePercent: 18,
        totalAmount: 495600,
        invoiceDate: addDays(ref, -48),
        dueDate: addDays(ref, -3),
        status: 'unpaid',
        earlyPayEligible: true,
      },
      {
        id: 'INV-SPP-2029',
        buyerId: 'buyer-narmada',
        baseAmount: 160000,
        gstRatePercent: 18,
        totalAmount: 188800,
        invoiceDate: prevMonthDate,
        dueDate: addDays(ref, -9),
        status: 'unpaid',
        earlyPayEligible: true,
      },
      {
        id: 'INV-SPP-2031',
        buyerId: 'buyer-deccan',
        baseAmount: 180000,
        gstRatePercent: 18,
        totalAmount: 212400,
        invoiceDate: addDays(prevMonthDate, 3),
        dueDate: addDays(ref, 6),
        status: 'unpaid',
        earlyPayEligible: true,
      },
      {
        id: 'INV-SPP-2038',
        buyerId: 'buyer-kalyani',
        baseAmount: 200000,
        gstRatePercent: 18,
        totalAmount: 236000,
        invoiceDate: currentMonthInvoiceDate,
        dueDate: addDays(ref, 8),
        status: 'unpaid',
        earlyPayEligible: true,
      },
      {
        id: 'INV-SPP-2040',
        buyerId: 'buyer-apex',
        baseAmount: 350000,
        gstRatePercent: 18,
        totalAmount: 413000,
        invoiceDate: currentMonthInvoiceDate,
        dueDate: addDays(ref, 18),
        status: 'unpaid',
        earlyPayEligible: true,
      },
      {
        id: 'INV-SPP-2041',
        buyerId: 'buyer-western',
        baseAmount: 120000,
        gstRatePercent: 18,
        totalAmount: 141600,
        invoiceDate: currentMonthInvoiceDate,
        dueDate: addDays(ref, 5),
        status: 'unpaid',
        earlyPayEligible: false,
      },
      {
        id: 'INV-SPP-2043',
        buyerId: 'buyer-deccan',
        baseAmount: 140000,
        gstRatePercent: 18,
        totalAmount: 165200,
        invoiceDate: ref,
        dueDate: addDays(ref, 26),
        status: 'unpaid',
        earlyPayEligible: true,
      },
      {
        id: 'INV-SPP-2045',
        buyerId: 'buyer-kalyani',
        baseAmount: 150000,
        gstRatePercent: 18,
        totalAmount: 177000,
        invoiceDate: ref,
        dueDate: addDays(ref, 34),
        status: 'unpaid',
        earlyPayEligible: true,
      },
    ],
    bills: [
      {
        id: 'BILL-UTILITY-MSEDCL',
        title: 'MSEDCL Industrial Electricity Bill',
        category: 'utility',
        amount: 58000,
        dueDate: addDays(ref, 5),
        recurringMonthly: true,
        isDeferrable: false,
        maxDeferDays: 0,
        deferralFeePercent: 0,
      },
      {
        id: 'BILL-RENT-MIDC',
        title: 'Chakan MIDC Shed Rent',
        category: 'rent',
        amount: 95000,
        dueDate: addDays(ref, 7),
        recurringMonthly: true,
        isDeferrable: false,
        maxDeferDays: 0,
        deferralFeePercent: 0,
      },
      {
        id: 'BILL-EMI-HDFC',
        title: 'HDFC Corrugator Machine EMI',
        category: 'emi',
        amount: 135000,
        dueDate: addDays(ref, 10),
        recurringMonthly: true,
        isDeferrable: false,
        maxDeferDays: 0,
        deferralFeePercent: 0,
      },
      {
        id: 'BILL-SUP-BALAJI',
        title: 'Balaji Kraft Paper Mills (Raw Material)',
        category: 'supplier',
        amount: 220000,
        dueDate: addDays(ref, 14),
        recurringMonthly: false,
        isDeferrable: true,
        maxDeferDays: 14,
        deferralFeePercent: 0,
      },
      {
        id: 'BILL-SUP-ADHESIVES',
        title: 'Shree Adhesives & Industrial Inks',
        category: 'supplier',
        amount: 88000,
        dueDate: addDays(ref, 16),
        recurringMonthly: false,
        isDeferrable: true,
        maxDeferDays: 12,
        deferralFeePercent: 0.5,
      },
      {
        id: 'BILL-PAYROLL-STAFF',
        title: 'Factory & Staff Payroll',
        category: 'payroll',
        amount: 340000,
        dueDate: addDays(ref, 18),
        recurringMonthly: true,
        isDeferrable: false,
        maxDeferDays: 0,
        deferralFeePercent: 0,
      },
    ],
  };
}
