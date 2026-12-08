import { describe, expect, it } from 'vitest';
import {
  analyzeCompliance43bh,
  computeSection16Interest,
  computeStatutoryDueDate,
} from '../engine/compliance43bh.ts';
import type { LedgerState } from '../engine/types.ts';

function makeComplianceState(
  udyamCategory: LedgerState['business']['udyamCategory']
): LedgerState {
  return {
    business: {
      name: 'Precision Tools SME',
      location: 'Nashik',
      startingCash: 100000,
      safetyBuffer: 50000,
      udyamCategory,
      rbiBankRatePercent: 6.75,
      monthlyInputTaxCredit: 10000,
      referenceDate: '2026-12-07',
    },
    buyers: [
      {
        id: 'b-written',
        name: 'Written Agreement Buyer',
        avgDelayDays: 50,
        lastThreeDelays: [45, 52, 53],
        hasWrittenAgreement: true,
        contactName: 'Meera',
      },
      {
        id: 'b-verbal',
        name: 'No Agreement Buyer',
        avgDelayDays: 25,
        lastThreeDelays: [22, 26, 27],
        hasWrittenAgreement: false,
        contactName: 'Sanjay',
      },
    ],
    invoices: [
      {
        id: 'INV-45',
        buyerId: 'b-written',
        baseAmount: 100000,
        gstRatePercent: 18,
        totalAmount: 118000,
        invoiceDate: '2026-10-01', // +45d = 2026-11-15 -> 22d past on Dec 7
        dueDate: '2026-11-30', // Contracted 60d, must be capped at 45d!
        status: 'unpaid',
        earlyPayEligible: true,
      },
      {
        id: 'INV-15',
        buyerId: 'b-verbal',
        baseAmount: 100000,
        gstRatePercent: 0,
        totalAmount: 100000,
        invoiceDate: '2026-11-10', // +15d = 2026-11-25 -> 12d past on Dec 7
        dueDate: '2026-12-10', // Contracted due date ignored when no written agreement -> 15d limit!
        status: 'unpaid',
        earlyPayEligible: false,
      },
    ],
    bills: [],
  };
}

describe('MSME Section 43B(h) & Section 16 Compliance Engine', () => {
  it('enforces 45-day cap with written agreement and 15-day cap without written agreement', () => {
    const written = computeStatutoryDueDate('2026-10-01', '2026-11-30', true);
    expect(written.statutoryLimitDays).toBe(45);
    expect(written.statutoryDueDate).toBe('2026-11-15');

    const noWritten = computeStatutoryDueDate('2026-11-10', '2026-12-10', false);
    expect(noWritten.statutoryLimitDays).toBe(15);
    expect(noWritten.statutoryDueDate).toBe('2026-11-25');
  });

  it('blocks formal 43B(h) notices for medium and unregistered businesses while keeping polite/firm enabled', () => {
    const med = analyzeCompliance43bh(makeComplianceState('medium'));
    expect(med.isEligibleFor43bh).toBe(false);
    expect(med.reports[0]?.messages.formal_43bh.enabled).toBe(false);
    expect(med.reports[0]?.messages.polite.enabled).toBe(true);
    expect(med.reports[0]?.messages.firm.enabled).toBe(true);

    const unreg = analyzeCompliance43bh(makeComplianceState('unregistered'));
    expect(unreg.isEligibleFor43bh).toBe(false);
    expect(unreg.reports[0]?.messages.formal_43bh.enabled).toBe(false);

    const small = analyzeCompliance43bh(makeComplianceState('small'));
    expect(small.isEligibleFor43bh).toBe(true);
    expect(small.reports[0]?.messages.formal_43bh.enabled).toBe(true);
    expect(small.reports[0]?.messages.formal_43bh.whatsapp).toContain('43B(h)');
  });

  it('computes Section 16 monthly compounded interest accurately at 3x RBI bank rate', () => {
    // P = 1,00,000, RBI rate = 6.75% => 3x = 20.25% p.a. => r/12 = 0.016875
    const interest30 = computeSection16Interest(100000, 30, 6.75);
    expect(interest30).toBe(1687);

    const interest60 = computeSection16Interest(100000, 60, 6.75);
    expect(interest60).toBe(3403);

    const interest0 = computeSection16Interest(100000, 0, 6.75);
    expect(interest0).toBe(0);
  });

  it('enables formal 43B(h) notices for micro category and flags approaching_7d urgency', () => {
    const state = makeComplianceState('micro');
    state.invoices.push({
      id: 'INV-SOON',
      buyerId: 'b-verbal',
      baseAmount: 50000,
      gstRatePercent: 0,
      totalAmount: 50000,
      invoiceDate: '2026-11-26', // +15d = 2026-12-11 -> 4 days left on Dec 7
      dueDate: '2026-12-11',
      status: 'unpaid',
      earlyPayEligible: false,
    });

    const micro = analyzeCompliance43bh(state);
    expect(micro.isEligibleFor43bh).toBe(true);
    const soonReport = micro.reports.find((r) => r.invoiceId === 'INV-SOON');
    expect(soonReport?.riskStatus).toBe('approaching_7d');
    expect(soonReport?.daysUntilStatutoryLimit).toBe(4);
    expect(soonReport?.messages.formal_43bh.enabled).toBe(true);
  });
});
