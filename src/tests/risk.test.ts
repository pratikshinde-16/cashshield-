import { describe, expect, it } from 'vitest';
import { runCashForecast } from '../engine/forecast.ts';
import { analyzeBuyerRisk, gradeBuyerDelay } from '../engine/risk.ts';
import { applyScenario } from '../engine/scenarios.ts';
import type { LedgerState } from '../engine/types.ts';

function makeRiskState(): LedgerState {
  return {
    business: {
      name: 'Alpha Steels',
      location: 'Pune',
      startingCash: 50000,
      safetyBuffer: 100000,
      udyamCategory: 'small',
      rbiBankRatePercent: 6.75,
      monthlyInputTaxCredit: 100000,
      referenceDate: '2026-12-01',
    },
    buyers: [
      {
        id: 'b-small',
        name: 'Small Reliable Co',
        avgDelayDays: 4,
        lastThreeDelays: [3, 5, 4],
        hasWrittenAgreement: true,
        contactName: 'Asha',
      },
      {
        id: 'b-top',
        name: 'Mega Motors Ltd',
        avgDelayDays: 32,
        lastThreeDelays: [30, 35, 31],
        hasWrittenAgreement: true,
        contactName: 'Rohan',
      },
    ],
    invoices: [
      {
        id: 'INV-S1',
        buyerId: 'b-small',
        baseAmount: 100000,
        gstRatePercent: 0,
        totalAmount: 100000,
        invoiceDate: '2026-11-20',
        dueDate: '2026-12-10',
        status: 'unpaid',
        earlyPayEligible: false,
      },
      {
        id: 'INV-T1',
        buyerId: 'b-top',
        baseAmount: 400000,
        gstRatePercent: 0,
        totalAmount: 400000,
        invoiceDate: '2026-11-15',
        dueDate: '2026-12-12',
        status: 'unpaid',
        earlyPayEligible: true,
      },
    ],
    bills: [
      {
        id: 'B-1',
        title: 'Payroll',
        category: 'payroll',
        amount: 200000,
        dueDate: '2026-12-15',
        recurringMonthly: false,
        isDeferrable: false,
        maxDeferDays: 0,
        deferralFeePercent: 0,
      },
    ],
  };
}

describe('Scenarios, Buyer Grading & Concentration Risk Engine', () => {
  it('enforces exact A-D buyer grading boundaries', () => {
    expect(gradeBuyerDelay(0).grade).toBe('A');
    expect(gradeBuyerDelay(5).grade).toBe('A');
    expect(gradeBuyerDelay(6).grade).toBe('B');
    expect(gradeBuyerDelay(15).grade).toBe('B');
    expect(gradeBuyerDelay(16).grade).toBe('C');
    expect(gradeBuyerDelay(30).grade).toBe('C');
    expect(gradeBuyerDelay(31).grade).toBe('D');
  });

  it('top_buyer_delay adds +15 delay days exclusively to highest-exposure buyer', () => {
    const base = makeRiskState();
    const shocked = applyScenario(base, 'top_buyer_delay');

    expect(shocked.affectedBuyerName).toBe('Mega Motors Ltd');
    const mega = shocked.state.buyers.find((b) => b.id === 'b-top');
    const small = shocked.state.buyers.find((b) => b.id === 'b-small');
    expect(mega?.avgDelayDays).toBe(47);
    expect(small?.avgDelayDays).toBe(4);
    // Original state must remain untouched
    expect(base.buyers.find((b) => b.id === 'b-top')?.avgDelayDays).toBe(32);
  });

  it('growth_order adds ₹3,00,000 outflow on Day 3 and ₹8,00,000 inflow on Day 52', () => {
    const base = makeRiskState();
    const growth = applyScenario(base, 'growth_order');
    const forecast = runCashForecast(growth.state);

    expect(forecast.daily[3]?.realisticOutflow).toBe(300000);
    expect(forecast.daily[52]?.realisticInflow).toBe(800000);
  });

  it('flags critical concentration risk when top buyer >= 40% and is Grade C/D, and generates plain-English summary', () => {
    const base = makeRiskState();
    const forecast = runCashForecast(base);
    const risk = analyzeBuyerRisk(base, forecast);

    expect(risk.topBuyer?.buyerName).toBe('Mega Motors Ltd');
    expect(risk.topBuyer?.sharePercent).toBe(80);
    expect(risk.concentrationLevel).toBe('critical');
    expect(risk.concentrationWarning).toContain('Mega Motors Ltd');
    expect(risk.executiveSummary).toContain('Mega Motors Ltd');
    expect(risk.executiveSummary).toContain('15 Dec 2026');
  });

  it('stress-test scenarios never mutate the base ledger arrays or nested buyer records', () => {
    const base = makeRiskState();
    const snapshot = JSON.stringify(base);

    const sBase = applyScenario(base, 'base');
    const sDelay = applyScenario(base, 'top_buyer_delay');
    const sGrowth = applyScenario(base, 'growth_order');

    expect(sBase.state.buyers).not.toBe(base.buyers);
    expect(sDelay.state.buyers).not.toBe(base.buyers);
    expect(sGrowth.state.invoices).not.toBe(base.invoices);
    expect(sGrowth.state.bills).not.toBe(base.bills);
    expect(JSON.stringify(base)).toBe(snapshot);
  });
});
