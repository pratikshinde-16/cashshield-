import { describe, expect, it } from 'vitest';
import { runCashForecast } from '../engine/forecast.ts';
import {
  buildCandidateLevers,
  computeDoingNothingCost,
  optimizeRescuePlan,
} from '../engine/rescue.ts';
import type { LedgerState } from '../engine/types.ts';

function makeCrisisLedger(): LedgerState {
  return {
    business: {
      name: 'Test Manufacturing',
      location: 'Pune',
      startingCash: 100000,
      safetyBuffer: 50000,
      udyamCategory: 'small',
      rbiBankRatePercent: 6.75,
      monthlyInputTaxCredit: 100000,
      referenceDate: '2026-12-01',
    },
    buyers: [
      {
        id: 'b1',
        name: 'Anchor Buyer',
        avgDelayDays: 25,
        lastThreeDelays: [24, 26, 25],
        hasWrittenAgreement: true,
        contactName: 'Raj',
      },
    ],
    invoices: [
      {
        id: 'INV-101',
        buyerId: 'b1',
        baseAmount: 300000,
        gstRatePercent: 18,
        totalAmount: 354000,
        invoiceDate: '2026-11-10',
        dueDate: '2026-12-05',
        status: 'unpaid',
        earlyPayEligible: true,
      },
    ],
    bills: [
      {
        id: 'BILL-PAYROLL',
        title: 'Staff Payroll',
        category: 'payroll',
        amount: 200000,
        dueDate: '2026-12-15',
        recurringMonthly: false,
        isDeferrable: true, // Malformed input trying to defer payroll!
        maxDeferDays: 15,
        deferralFeePercent: 0,
      },
      {
        id: 'BILL-EMI',
        title: 'Machine EMI',
        category: 'emi',
        amount: 40000,
        dueDate: '2026-12-16',
        recurringMonthly: false,
        isDeferrable: true, // Malformed input trying to defer EMI!
        maxDeferDays: 10,
        deferralFeePercent: 0,
      },
      {
        id: 'BILL-SUPPLIER',
        title: 'Raw Material Vendor',
        category: 'supplier',
        amount: 120000,
        dueDate: '2026-12-14',
        recurringMonthly: false,
        isDeferrable: true,
        maxDeferDays: 20,
        deferralFeePercent: 0,
      },
    ],
  };
}

describe('Rescue Optimizer Engine', () => {
  it('selects lowest-cost combination restoring balance >= safetyBuffer', () => {
    const state = makeCrisisLedger();
    const forecast = runCashForecast(state);
    expect(forecast.crunch.status).toBe('crunch');

    const rescue = optimizeRescuePlan(state, forecast);
    expect(rescue.outcome).toBe('full_buffer');
    expect(rescue.afterMinBalance).toBeGreaterThanOrEqual(state.business.safetyBuffer);
    expect(rescue.costOfRescue).toBeGreaterThan(0);
    expect(rescue.netSavings).toBeGreaterThan(0);
  });

  it('strictly refuses to defer payroll, emi, rent, or tax even if flagged isDeferrable=true', () => {
    const state = makeCrisisLedger();
    const forecast = runCashForecast(state);
    const levers = buildCandidateLevers(state, forecast);

    const deferredCategories = levers
      .filter((l) => l.type === 'defer_supplier')
      .map((l) => l.billId);

    expect(deferredCategories).not.toContain('BILL-PAYROLL');
    expect(deferredCategories).not.toContain('BILL-EMI');
    expect(deferredCategories).toContain('BILL-SUPPLIER');
  });

  it('returns not_needed with ₹0 cost when business is already above safetyBuffer', () => {
    const state = makeCrisisLedger();
    state.business.startingCash = 800000;
    const forecast = runCashForecast(state);
    expect(forecast.crunch.status).toBe('safe');

    const rescue = optimizeRescuePlan(state, forecast);
    expect(rescue.outcome).toBe('not_needed');
    expect(rescue.costOfRescue).toBe(0);
    expect(rescue.actions).toHaveLength(0);
  });

  it('returns partial mitigation with accurate remainingShortfall when full rescue is impossible', () => {
    const state: LedgerState = {
      business: {
        name: 'Deep Deficit Co',
        location: 'Surat',
        startingCash: 10000,
        safetyBuffer: 100000,
        udyamCategory: 'small',
        rbiBankRatePercent: 6.75,
        monthlyInputTaxCredit: 0,
        referenceDate: '2026-12-01',
      },
      buyers: [],
      invoices: [],
      bills: [
        {
          id: 'B-PAY',
          title: 'Payroll',
          category: 'payroll',
          amount: 500000,
          dueDate: '2026-12-05',
          recurringMonthly: false,
          isDeferrable: false,
          maxDeferDays: 0,
          deferralFeePercent: 0,
        },
        {
          id: 'B-SUP',
          title: 'Vendor',
          category: 'supplier',
          amount: 100000,
          dueDate: '2026-12-04',
          recurringMonthly: false,
          isDeferrable: true,
          maxDeferDays: 10,
          deferralFeePercent: 0,
        },
      ],
    };

    const forecast = runCashForecast(state);
    const rescue = optimizeRescuePlan(state, forecast);
    expect(rescue.outcome).toBe('partial');
    expect(rescue.remainingShortfall).toBe(590000);
    expect(rescue.afterMinBalance).toBe(-590000);
  });

  it('computes itemized costOfDoingNothing accurately including EMI bounce & emergency interest', () => {
    const state = makeCrisisLedger();
    const forecast = runCashForecast(state);
    const breakdown = computeDoingNothingCost(forecast, state.business.safetyBuffer);

    expect(breakdown.emergencyBridgeInterest).toBeGreaterThan(0);
    // EMI of 40,000 lands on Dec 16 during negative balance -> 2,500 + 2% (800)
    expect(breakdown.emiBounceCharges).toBe(2500);
    expect(breakdown.emiPenalInterest).toBe(800);
    expect(breakdown.totalCost).toBe(
      breakdown.emergencyBridgeInterest +
        breakdown.emiBounceCharges +
        breakdown.emiPenalInterest +
        breakdown.gstLateInterest +
        breakdown.gstLateFee +
        breakdown.bufferErosionCost
    );
  });
});
