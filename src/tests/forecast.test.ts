import { describe, expect, it } from 'vitest';
import { addDays } from '../engine/formatters.ts';
import {
  computeNetGstOutflows,
  expandBillsForHorizon,
  runCashForecast,
} from '../engine/forecast.ts';
import type { Bill, BusinessProfile, LedgerState } from '../engine/types.ts';

function makeBaseBusiness(overrides: Partial<BusinessProfile> = {}): BusinessProfile {
  return {
    name: 'Test Precision Works',
    location: 'Pune',
    startingCash: 200000,
    safetyBuffer: 100000,
    udyamCategory: 'small',
    rbiBankRatePercent: 6.75,
    monthlyInputTaxCredit: 20000,
    referenceDate: '2026-12-01',
    ...overrides,
  };
}

describe('Cash Forecast Engine', () => {
  it('generates exactly 61 daily entries (Day 0..60) with expected vs realistic divergence', () => {
    const state: LedgerState = {
      business: makeBaseBusiness({ startingCash: 100000, monthlyInputTaxCredit: 100000 }),
      buyers: [
        {
          id: 'b1',
          name: 'Slow Corp',
          avgDelayDays: 20,
          lastThreeDelays: [18, 22, 20],
          hasWrittenAgreement: true,
          contactName: 'Amit',
        },
      ],
      invoices: [
        {
          id: 'INV-1',
          buyerId: 'b1',
          baseAmount: 200000,
          gstRatePercent: 18,
          totalAmount: 236000,
          invoiceDate: '2026-11-15',
          dueDate: '2026-12-10',
          status: 'unpaid',
          earlyPayEligible: true,
        },
      ],
      bills: [
        {
          id: 'BILL-1',
          title: 'Payroll',
          category: 'payroll',
          amount: 150000,
          dueDate: '2026-12-15',
          recurringMonthly: false,
          isDeferrable: false,
          maxDeferDays: 0,
          deferralFeePercent: 0,
        },
      ],
    };

    const result = runCashForecast(state);
    expect(result.daily).toHaveLength(61);
    expect(result.daily[0]?.dayIndex).toBe(0);
    expect(result.daily[60]?.dayIndex).toBe(60);

    // Day 9 (Dec 10): Expected receives 2,36,000 -> 3,36,000; Realistic still 1,00,000
    expect(result.daily[9]?.expectedBalance).toBe(336000);
    expect(result.daily[9]?.realisticBalance).toBe(100000);

    // Day 14 (Dec 15): Payroll hits -> Expected 1,86,000; Realistic -50,000
    expect(result.daily[14]?.expectedBalance).toBe(186000);
    expect(result.daily[14]?.realisticBalance).toBe(-50000);
    expect(result.crunch.firstNegativeDate).toBe('2026-12-15');
    expect(result.crunch.peakShortfall).toBe(50000);
    expect(result.crunch.lowestRealisticPoint).toEqual({
      date: '2026-12-15',
      dayIndex: 14,
      balance: -50000,
    });
    expect(result.crunch.status).toBe('crunch');

    // Day 29 (Dec 30 = Dec 10 + 20d): Realistic collects 2,36,000 -> +1,86,000
    expect(result.daily[29]?.realisticBalance).toBe(186000);
  });

  it('projects recurring monthly bills across month boundaries with 30/31-day clamping', () => {
    const bills: Bill[] = [
      {
        id: 'BILL-31',
        title: 'Month-End Lease',
        category: 'rent',
        amount: 50000,
        dueDate: '2027-01-31',
        recurringMonthly: true,
        isDeferrable: false,
        maxDeferDays: 0,
        deferralFeePercent: 0,
      },
    ];

    const occurrences = expandBillsForHorizon(bills, '2027-01-20', 60);
    expect(occurrences.map((o) => o.dueDate)).toEqual([
      '2027-01-31',
      '2027-02-28',
    ]);
  });

  it('calculates Net GST on the 20th and clamps strictly to 0 when ITC >= Output GST', () => {
    const business = makeBaseBusiness({
      referenceDate: '2026-12-01',
      monthlyInputTaxCredit: 40000,
    });
    const invoices = [
      {
        id: 'INV-NOV',
        buyerId: 'b1',
        baseAmount: 300000,
        gstRatePercent: 18,
        totalAmount: 354000, // Output GST = 54,000
        invoiceDate: '2026-11-18',
        dueDate: '2026-12-18',
        status: 'unpaid' as const,
        earlyPayEligible: true,
      },
      {
        id: 'INV-DEC',
        buyerId: 'b1',
        baseAmount: 100000,
        gstRatePercent: 18,
        totalAmount: 118000, // Output GST = 18,000 (< 40,000 ITC)
        invoiceDate: '2026-12-12',
        dueDate: '2027-01-12',
        status: 'unpaid' as const,
        earlyPayEligible: true,
      },
    ];

    const gstEvents = computeNetGstOutflows(invoices, business, '2026-12-01', 60);
    expect(gstEvents).toHaveLength(2);
    // Dec 20: 54,000 - 40,000 = 14,000
    expect(gstEvents[0]).toMatchObject({
      date: '2026-12-20',
      outputGst: 54000,
      itcApplied: 40000,
      netGstPayable: 14000,
    });
    // Jan 20: 18,000 - 40,000 -> clamped to 0 (never negative)
    expect(gstEvents[1]).toMatchObject({
      date: '2027-01-20',
      outputGst: 18000,
      itcApplied: 18000,
      netGstPayable: 0,
    });
  });

  it('handles edge cases: 0 starting cash, negative Day-0 cash, empty invoices, empty bills', () => {
    const zeroEmpty: LedgerState = {
      business: makeBaseBusiness({ startingCash: 0, safetyBuffer: 50000 }),
      buyers: [],
      invoices: [],
      bills: [],
    };
    const r1 = runCashForecast(zeroEmpty);
    expect(r1.daily).toHaveLength(61);
    expect(r1.crunch.lowestRealisticPoint.balance).toBe(0);
    expect(r1.crunch.status).toBe('buffer_breach');
    expect(Number.isNaN(r1.crunch.peakShortfall)).toBe(false);

    const negativeDay0: LedgerState = {
      business: makeBaseBusiness({ startingCash: -75000, safetyBuffer: 50000 }),
      buyers: [],
      invoices: [],
      bills: [],
    };
    const r2 = runCashForecast(negativeDay0);
    expect(r2.crunch.firstNegativeDayIndex).toBe(0);
    expect(r2.crunch.firstNegativeDate).toBe('2026-12-01');
    expect(r2.crunch.peakShortfall).toBe(75000);
    expect(r2.crunch.daysInDeficit).toBe(61);
  });

  it('tracks overdue past-due invoices on Day 1 (Expected) and Day 2 (Realistic) when still overdue', () => {
    const ref = '2026-12-10';
    const state: LedgerState = {
      business: makeBaseBusiness({ referenceDate: ref, startingCash: 0 }),
      buyers: [
        {
          id: 'b1',
          name: 'Past Due Buyer',
          avgDelayDays: 2,
          lastThreeDelays: [2, 2, 2],
          hasWrittenAgreement: false,
          contactName: 'Kiran',
        },
      ],
      invoices: [
        {
          id: 'INV-PAST',
          buyerId: 'b1',
          baseAmount: 100000,
          gstRatePercent: 0,
          totalAmount: 100000,
          invoiceDate: addDays(ref, -25),
          dueDate: addDays(ref, -10),
          status: 'unpaid',
          earlyPayEligible: false,
        },
      ],
      bills: [],
    };
    const res = runCashForecast(state);
    expect(res.daily[1]?.expectedInflow).toBe(100000);
    expect(res.daily[2]?.realisticInflow).toBe(100000);
    expect(res.cashLockedInLateBills).toBe(100000);
  });

  it('handles 0% GST invoices with zero output GST on the 20th even when ITC is 0', () => {
    const business = makeBaseBusiness({
      referenceDate: '2026-12-01',
      monthlyInputTaxCredit: 0,
    });
    const invoices = [
      {
        id: 'INV-EXEMPT',
        buyerId: 'b1',
        baseAmount: 250000,
        gstRatePercent: 0,
        totalAmount: 250000,
        invoiceDate: '2026-11-12',
        dueDate: '2026-12-15',
        status: 'unpaid' as const,
        earlyPayEligible: true,
      },
    ];

    const gstEvents = computeNetGstOutflows(invoices, business, '2026-12-01', 60);
    expect(gstEvents[0]).toMatchObject({
      date: '2026-12-20',
      outputGst: 0,
      itcApplied: 0,
      netGstPayable: 0,
    });
  });

  it('clamps Net GST to exact ₹0 when monthly ITC equals Output GST', () => {
    const business = makeBaseBusiness({
      referenceDate: '2026-12-01',
      monthlyInputTaxCredit: 18000,
    });
    const invoices = [
      {
        id: 'INV-EXACT-ITC',
        buyerId: 'b1',
        baseAmount: 100000,
        gstRatePercent: 18,
        totalAmount: 118000,
        invoiceDate: '2026-11-10',
        dueDate: '2026-12-10',
        status: 'unpaid' as const,
        earlyPayEligible: true,
      },
    ];
    const gstEvents = computeNetGstOutflows(invoices, business, '2026-12-01', 60);
    expect(gstEvents[0]).toMatchObject({
      date: '2026-12-20',
      outputGst: 18000,
      itcApplied: 18000,
      netGstPayable: 0,
    });
  });

  it('recovers from negative starting cash once receivables clear without NaN', () => {
    const state: LedgerState = {
      business: makeBaseBusiness({
        startingCash: -50000,
        safetyBuffer: 50000,
        monthlyInputTaxCredit: 50000,
      }),
      buyers: [
        {
          id: 'b1',
          name: 'Anchor Buyer',
          avgDelayDays: 0,
          lastThreeDelays: [0, 0, 0],
          hasWrittenAgreement: true,
          contactName: 'Riya',
        },
      ],
      invoices: [
        {
          id: 'INV-RECOVER',
          buyerId: 'b1',
          baseAmount: 200000,
          gstRatePercent: 0,
          totalAmount: 200000,
          invoiceDate: '2026-11-20',
          dueDate: '2026-12-05',
          status: 'unpaid',
          earlyPayEligible: true,
        },
      ],
      bills: [],
    };
    const res = runCashForecast(state);
    expect(res.crunch.firstNegativeDayIndex).toBe(0);
    expect(res.crunch.daysInDeficit).toBe(4);
    expect(res.daily[4]?.realisticBalance).toBe(150000);
    expect(res.daily[60]?.realisticBalance).toBe(150000);
  });
});
