import { addDays, formatCompactINR } from './formatters.ts';
import type {
  Bill,
  Buyer,
  Invoice,
  LedgerState,
  ScenarioApplication,
  ScenarioId,
} from './types.ts';

function cloneState(state: LedgerState): LedgerState {
  return {
    business: { ...state.business },
    buyers: state.buyers.map((b) => ({
      ...b,
      lastThreeDelays: [...b.lastThreeDelays] as [number, number, number],
    })),
    invoices: state.invoices.map((i) => ({ ...i })),
    bills: state.bills.map((b) => ({ ...b })),
  };
}

/**
 * Applies a non-destructive stress-test scenario to the ledger state:
 * - base: unmodified baseline
 * - top_buyer_delay: adds +15 avgDelayDays to the buyer with highest unpaid exposure
 * - growth_order: injects ₹3,00,000 raw-material outflow on Day 3 and ₹8,00,000 inflow on Day 52
 */
export function applyScenario(
  baseState: LedgerState,
  scenarioId: ScenarioId
): ScenarioApplication {
  const state = cloneState(baseState);

  if (scenarioId === 'base') {
    return {
      scenarioId: 'base',
      title: 'Base Reality',
      description:
        'Live projection using current bank cash, fixed bills, and trailing buyer payment delays.',
      badgeText: null,
      state,
    };
  }

  if (scenarioId === 'top_buyer_delay') {
    const exposure = new Map<string, number>();
    for (const inv of state.invoices) {
      if (inv.status === 'unpaid') {
        exposure.set(
          inv.buyerId,
          (exposure.get(inv.buyerId) ?? 0) + Math.max(0, inv.totalAmount)
        );
      }
    }

    let topBuyer: Buyer | null = null;
    let maxExposure = -1;
    for (const buyer of state.buyers) {
      const exp = exposure.get(buyer.id) ?? 0;
      if (exp > maxExposure) {
        maxExposure = exp;
        topBuyer = buyer;
      }
    }

    if (topBuyer && maxExposure > 0) {
      topBuyer.avgDelayDays = Math.min(365, topBuyer.avgDelayDays + 15);
      return {
        scenarioId: 'top_buyer_delay',
        title: 'Top Buyer +15d Late',
        description: `Shock test: ${topBuyer.name} delays all open invoices (${formatCompactINR(maxExposure)}) by an extra 15 days.`,
        badgeText: `${topBuyer.name}: +15d (${formatCompactINR(maxExposure)} exposed)`,
        affectedBuyerName: topBuyer.name,
        exposedAmount: maxExposure,
        state,
      };
    }

    return {
      scenarioId: 'top_buyer_delay',
      title: 'Top Buyer +15d Late',
      description: 'No unpaid receivables found to shock-test.',
      badgeText: 'No unpaid invoices exposed',
      state,
    };
  }

  // growth_order: Accept New ₹8L Order
  // Day 3: ₹3,00,000 immediate raw-material working capital outflow (non-deferrable advance)
  // Day 52: ₹8,00,000 customer invoice arrival (with GST)
  const refDate = state.business.referenceDate;
  const day3Date = addDays(refDate, 3);
  const day52Date = addDays(refDate, 52);

  const growthBuyer: Buyer = {
    id: 'buyer-growth-sim',
    name: 'Apex/New Bulk Order Buyer',
    avgDelayDays: 22,
    lastThreeDelays: [20, 24, 22],
    hasWrittenAgreement: true,
    contactName: 'Procurement Desk',
  };
  state.buyers.push(growthBuyer);

  const rawMaterialBill: Bill = {
    id: 'BILL-GROWTH-RM',
    title: 'New ₹8L Order — Raw Material Advance',
    category: 'supplier',
    amount: 300000,
    dueDate: day3Date,
    recurringMonthly: false,
    isDeferrable: false, // Upfront material advance required to accept order
    maxDeferDays: 0,
    deferralFeePercent: 0,
  };
  state.bills.push(rawMaterialBill);

  // Set dueDate at Day 30 so with 22d delay it lands on Day 52 realistically
  const dueDay30Date = addDays(refDate, 30);
  const baseAmt = Math.round(800000 / 1.18);
  const growthInvoice: Invoice = {
    id: 'INV-GROWTH-8L',
    buyerId: growthBuyer.id,
    baseAmount: baseAmt,
    gstRatePercent: 18,
    totalAmount: 800000,
    invoiceDate: refDate,
    dueDate: dueDay30Date,
    status: 'unpaid',
    earlyPayEligible: true,
  };
  state.invoices.push(growthInvoice);

  // Keep day52Date referenced cleanly for documentation
  void day52Date;

  return {
    scenarioId: 'growth_order',
    title: 'Accept New ₹8L Order',
    description:
      'Growth trap simulation: ₹3.00L upfront raw-material outflow on Day 3 before ₹8.00L customer inflow arrives on Day 52.',
    badgeText: 'Growth Trap: -₹3.00L (Day 3) vs +₹8.00L (Day 52)',
    exposedAmount: 300000,
    state,
  };
}
