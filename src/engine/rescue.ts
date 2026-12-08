import { addDays, diffDays } from './formatters.ts';
import {
  FORECAST_HORIZON_DAYS,
  NON_DEFERRABLE_CATEGORIES,
  getInvoiceRealisticDate,
} from './forecast.ts';
import type {
  Buyer,
  CashFlowItem,
  DoingNothingBreakdown,
  ForecastResult,
  LedgerState,
  ManualLeverChoice,
  RescueLever,
  RescueOutcome,
  RescuePlanResult,
  RescuedDailyPoint,
} from './types.ts';

interface TargetGroup {
  targetKey: string;
  impactScore: number;
  variants: RescueLever[];
}

interface SparseDelta {
  dayIndex: number;
  delta: number;
}

interface CompiledVariant {
  lever: RescueLever;
  deltas: SparseDelta[];
  positiveImpact: number;
}

function buildLeverDeltas(lever: RescueLever): SparseDelta[] {
  const deltas: SparseDelta[] = [];
  if (lever.type === 'early_discount') {
    const netInflow = lever.amountAffected - lever.cost;
    if (lever.newDayIndex >= 0 && lever.newDayIndex <= FORECAST_HORIZON_DAYS) {
      deltas.push({ dayIndex: lever.newDayIndex, delta: netInflow });
    }
    if (
      lever.originalDayIndex >= 0 &&
      lever.originalDayIndex <= FORECAST_HORIZON_DAYS
    ) {
      deltas.push({ dayIndex: lever.originalDayIndex, delta: -lever.amountAffected });
    }
  } else {
    // defer_supplier: remove deferred portion on originalDayIndex, pay deferred + fee on newDayIndex
    if (
      lever.originalDayIndex >= 0 &&
      lever.originalDayIndex <= FORECAST_HORIZON_DAYS
    ) {
      deltas.push({ dayIndex: lever.originalDayIndex, delta: lever.amountAffected });
    }
    if (lever.newDayIndex >= 0 && lever.newDayIndex <= FORECAST_HORIZON_DAYS) {
      deltas.push({
        dayIndex: lever.newDayIndex,
        delta: -(lever.amountAffected + lever.cost),
      });
    }
  }
  return deltas;
}

/**
 * Generates candidate early-payment discount and deferrable supplier bill levers.
 * Strictly refuses to generate levers for payroll, rent, emi, or tax bills.
 */
export function buildCandidateLevers(
  state: LedgerState,
  forecast: ForecastResult
): RescueLever[] {
  const { business, buyers, invoices } = state;
  const referenceDate = forecast.referenceDate;
  const buyerMap = new Map<string, Buyer>();
  for (const b of buyers) {
    buyerMap.set(b.id, b);
  }

  const minSafeDay = 2;
  const levers: RescueLever[] = [];

  for (const inv of invoices) {
    if (inv.status !== 'unpaid' || !inv.earlyPayEligible) {
      continue;
    }
    const buyer = buyerMap.get(inv.buyerId);
    const avgDelayDays = buyer ? buyer.avgDelayDays : 0;
    const buyerName = buyer ? buyer.name : 'Buyer';
    const realistic = getInvoiceRealisticDate(inv, avgDelayDays, referenceDate);

    if (realistic.dayIndex <= minSafeDay) {
      continue;
    }

    const total = Math.max(0, Math.round(inv.totalAmount));
    if (total <= 0) {
      continue;
    }

    // Tier 1: 1.5% discount -> pulls forward by 65% of avgDelayDays (min 10d)
    const pullDays15 = Math.max(10, Math.round(avgDelayDays * 0.65));
    const rawNew15 = addDays(realistic.date, -pullDays15);
    const minAllowableDate = addDays(referenceDate, minSafeDay);
    const newDate15 = rawNew15 < minAllowableDate ? minAllowableDate : rawNew15;
    const newDay15 = diffDays(referenceDate, newDate15);

    if (newDay15 < realistic.dayIndex && newDay15 <= FORECAST_HORIZON_DAYS) {
      levers.push({
        id: `disc-1.5-${inv.id}`,
        targetKey: `invoice:${inv.id}`,
        type: 'early_discount',
        label: `1.5% Early-Pay Discount on ${inv.id}`,
        detail: `Collect ${buyerName} invoice ${realistic.dayIndex - newDay15} days earlier`,
        invoiceId: inv.id,
        buyerId: inv.buyerId,
        buyerName,
        discountRatePercent: 1.5,
        originalDate: realistic.date,
        originalDayIndex: realistic.dayIndex,
        newDate: newDate15,
        newDayIndex: newDay15,
        amountAffected: total,
        cost: Math.round(total * 0.015),
      });
    }

    // Tier 2: 2.5% discount -> pulls to dueDate + 2d (or Day 3 if overdue)
    const targetDuePlus2 = addDays(inv.dueDate, 2);
    const minDay3Date = addDays(referenceDate, 3);
    const candidate25 =
      inv.dueDate <= referenceDate
        ? minDay3Date
        : targetDuePlus2 < minAllowableDate
          ? minAllowableDate
          : targetDuePlus2;
    const newDay25 = diffDays(referenceDate, candidate25);

    if (
      newDay25 < realistic.dayIndex &&
      newDay25 <= FORECAST_HORIZON_DAYS &&
      newDay25 !== newDay15
    ) {
      levers.push({
        id: `disc-2.5-${inv.id}`,
        targetKey: `invoice:${inv.id}`,
        type: 'early_discount',
        label: `2.5% Express Discount on ${inv.id}`,
        detail: `Accelerate ${buyerName} settlement to Day ${newDay25} (${realistic.dayIndex - newDay25}d earlier)`,
        invoiceId: inv.id,
        buyerId: inv.buyerId,
        buyerName,
        discountRatePercent: 2.5,
        originalDate: realistic.date,
        originalDayIndex: realistic.dayIndex,
        newDate: candidate25,
        newDayIndex: newDay25,
        amountAffected: total,
        cost: Math.round(total * 0.025),
      });
    }
  }

  for (const occ of forecast.scheduledBills) {
    if (
      !occ.isDeferrable ||
      NON_DEFERRABLE_CATEGORIES.has(occ.category) ||
      occ.maxDeferDays <= 0 ||
      occ.amount <= 0
    ) {
      continue;
    }

    const newDate = addDays(occ.dueDate, occ.maxDeferDays);
    const newDayIndex = diffDays(referenceDate, newDate);
    const feeRate = Math.max(0, occ.deferralFeePercent) / 100;

    // 50% split deferral
    const halfAmount = Math.round(occ.amount * 0.5);
    levers.push({
      id: `defer-50-${occ.occurrenceId}`,
      targetKey: `bill:${occ.occurrenceId}`,
      type: 'defer_supplier',
      label: `Defer 50% of ${occ.title} (+${occ.maxDeferDays}d)`,
      detail: `Split supplier payment: defer half by ${occ.maxDeferDays} days`,
      billId: occ.billId,
      occurrenceId: occ.occurrenceId,
      splitPercent: 50,
      originalDate: occ.dueDate,
      originalDayIndex: occ.dayIndex,
      newDate,
      newDayIndex,
      amountAffected: halfAmount,
      cost: Math.round(halfAmount * feeRate),
    });

    // 100% full deferral
    levers.push({
      id: `defer-100-${occ.occurrenceId}`,
      targetKey: `bill:${occ.occurrenceId}`,
      type: 'defer_supplier',
      label: `Defer 100% of ${occ.title} (+${occ.maxDeferDays}d)`,
      detail: `Reschedule full supplier bill by ${occ.maxDeferDays} days`,
      billId: occ.billId,
      occurrenceId: occ.occurrenceId,
      splitPercent: 100,
      originalDate: occ.dueDate,
      originalDayIndex: occ.dayIndex,
      newDate,
      newDayIndex,
      amountAffected: occ.amount,
      cost: Math.round(occ.amount * feeRate),
    });
  }

  // Keep reference to business unused warning clean if needed
  void business;
  return levers;
}

/**
 * Computes itemized Cost of Doing Nothing benchmark for an unrescued forecast.
 */
export function computeDoingNothingCost(
  forecast: ForecastResult,
  safetyBuffer: number
): DoingNothingBreakdown {
  const { crunch, scheduledBills, gstEvents, daily } = forecast;
  const peakShortfall = crunch.peakShortfall;
  const daysInDeficit = crunch.daysInDeficit;

  const emergencyBridgeInterest =
    peakShortfall > 0
      ? Math.round(peakShortfall * 0.24 * (Math.max(30, daysInDeficit) / 365))
      : 0;

  let emiBounceCharges = 0;
  let emiPenalInterest = 0;
  for (const occ of scheduledBills) {
    if (occ.category !== 'emi') {
      continue;
    }
    const pt = daily[occ.dayIndex];
    if (pt && pt.realisticBalance < 0) {
      emiBounceCharges += 2500;
      emiPenalInterest += Math.round(occ.amount * 0.02);
    }
  }

  let gstLateInterest = 0;
  let gstLateFee = 0;
  for (const gst of gstEvents) {
    if (gst.netGstPayable <= 0) {
      continue;
    }
    const pt = daily[gst.dayIndex];
    if (pt && pt.realisticBalance < 0) {
      let lateDays = 0;
      for (let d = gst.dayIndex; d <= FORECAST_HORIZON_DAYS; d += 1) {
        const dayPt = daily[d];
        if (!dayPt || dayPt.realisticBalance >= 0) {
          break;
        }
        lateDays += 1;
      }
      lateDays = Math.max(1, lateDays);
      gstLateInterest += Math.round(gst.netGstPayable * 0.18 * (lateDays / 365));
      gstLateFee += lateDays * 50;
    }
  }

  const bufferErosionCost =
    peakShortfall === 0 && crunch.lowestRealisticPoint.balance < safetyBuffer
      ? Math.round(crunch.maxBufferDeficit * 0.12 * (30 / 365))
      : 0;

  const totalCost =
    emergencyBridgeInterest +
    emiBounceCharges +
    emiPenalInterest +
    gstLateInterest +
    gstLateFee +
    bufferErosionCost;

  const assumptions = [
    'Emergency short-term NBFC/working-capital bridge credit modeled at 24% p.a. (min 30-day lock-in) on peak deficit.',
    'EMI bounce modeled at ₹2,500 cheque/NACH bounce fee + 2% penal charge when EMI due date falls in negative cash.',
    'GST late settlement modeled at 18% p.a. statutory interest + ₹50/day late fee when 20th-of-month remittance hits negative cash.',
  ];

  return {
    emergencyBridgeInterest,
    emiBounceCharges,
    emiPenalInterest,
    gstLateInterest,
    gstLateFee,
    bufferErosionCost,
    totalCost,
    assumptions,
  };
}

/**
 * Applies a concrete set of chosen levers onto the baseline forecast and returns
 * the full 61-day rescued projection and ROI summary.
 */
export function applyRescueLevers(
  state: LedgerState,
  baselineForecast: ForecastResult,
  chosenLevers: RescueLever[]
): RescuePlanResult {
  const safetyBuffer = Math.max(0, Math.round(state.business.safetyBuffer));
  const availableLevers = buildCandidateLevers(state, baselineForecast);
  const doingNothing = computeDoingNothingCost(baselineForecast, safetyBuffer);

  const deltaInflow = new Array<number>(FORECAST_HORIZON_DAYS + 1).fill(0);
  const deltaOutflow = new Array<number>(FORECAST_HORIZON_DAYS + 1).fill(0);
  const eventsByDay: CashFlowItem[][] = Array.from(
    { length: FORECAST_HORIZON_DAYS + 1 },
    () => []
  );

  let costOfRescue = 0;

  for (const lever of chosenLevers) {
    costOfRescue += lever.cost;
    if (lever.type === 'early_discount') {
      const netInflow = lever.amountAffected - lever.cost;
      if (
        lever.newDayIndex >= 0 &&
        lever.newDayIndex <= FORECAST_HORIZON_DAYS
      ) {
        deltaInflow[lever.newDayIndex] =
          (deltaInflow[lever.newDayIndex] ?? 0) + netInflow;
        eventsByDay[lever.newDayIndex]?.push({
          id: `rescue-in-${lever.id}`,
          label: `${lever.label} (Net Receipt)`,
          amount: netInflow,
          direction: 'inflow',
          kind: 'rescue',
        });
      }
      if (
        lever.originalDayIndex >= 0 &&
        lever.originalDayIndex <= FORECAST_HORIZON_DAYS
      ) {
        deltaInflow[lever.originalDayIndex] =
          (deltaInflow[lever.originalDayIndex] ?? 0) - lever.amountAffected;
      }
    } else {
      if (
        lever.originalDayIndex >= 0 &&
        lever.originalDayIndex <= FORECAST_HORIZON_DAYS
      ) {
        deltaOutflow[lever.originalDayIndex] =
          (deltaOutflow[lever.originalDayIndex] ?? 0) - lever.amountAffected;
        eventsByDay[lever.originalDayIndex]?.push({
          id: `rescue-def-out-${lever.id}`,
          label: `Deferred: ${lever.label}`,
          amount: lever.amountAffected,
          direction: 'inflow',
          kind: 'rescue',
        });
      }
      if (
        lever.newDayIndex >= 0 &&
        lever.newDayIndex <= FORECAST_HORIZON_DAYS
      ) {
        const deferredTotal = lever.amountAffected + lever.cost;
        deltaOutflow[lever.newDayIndex] =
          (deltaOutflow[lever.newDayIndex] ?? 0) + deferredTotal;
        eventsByDay[lever.newDayIndex]?.push({
          id: `rescue-def-pay-${lever.id}`,
          label: `Deferred Settlement: ${lever.label}`,
          amount: deferredTotal,
          direction: 'outflow',
          kind: 'rescue',
        });
      }
    }
  }

  let runningBalance = Math.round(state.business.startingCash);
  let afterMinBalance = Number.POSITIVE_INFINITY;
  const rescuedDaily: RescuedDailyPoint[] = [];

  for (const pt of baselineForecast.daily) {
    const idx = pt.dayIndex;
    const rescuedInflow = pt.realisticInflow + (deltaInflow[idx] ?? 0);
    const rescuedOutflow = pt.realisticOutflow + (deltaOutflow[idx] ?? 0);
    runningBalance += rescuedInflow - rescuedOutflow;
    if (runningBalance < afterMinBalance) {
      afterMinBalance = runningBalance;
    }
    rescuedDaily.push({
      dayIndex: idx,
      date: pt.date,
      rescuedInflow,
      rescuedOutflow,
      rescuedBalance: runningBalance,
      rescueEvents: eventsByDay[idx] ?? [],
    });
  }

  if (!Number.isFinite(afterMinBalance)) {
    afterMinBalance = Math.round(state.business.startingCash);
  }

  const beforeMinBalance = baselineForecast.crunch.lowestRealisticPoint.balance;
  const remainingShortfall = Math.max(0, -afterMinBalance);
  const remainingBufferGap = Math.max(0, safetyBuffer - afterMinBalance);

  let outcome: RescueOutcome = 'partial';
  if (beforeMinBalance >= safetyBuffer && chosenLevers.length === 0) {
    outcome = 'not_needed';
  } else if (afterMinBalance >= safetyBuffer) {
    outcome = 'full_buffer';
  } else if (afterMinBalance >= 0) {
    outcome = 'solvency_only';
  }

  const costOfDoingNothing = doingNothing.totalCost;
  const netSavings = Math.max(0, costOfDoingNothing - costOfRescue);

  return {
    outcome,
    actions: chosenLevers,
    costOfRescue,
    doingNothing,
    costOfDoingNothing,
    netSavings,
    beforeMinBalance,
    afterMinBalance,
    remainingShortfall,
    remainingBufferGap,
    rescuedDaily,
    availableLevers,
  };
}

/**
 * Runs a fast bounded branch-and-bound subset optimizer over the top 10
 * highest-impact candidate targets to find the cheapest combination of
 * early-payment discounts and supplier deferrals that restores the safety buffer
 * (or solvency if full buffer is unreachable).
 */
export function optimizeRescuePlan(
  state: LedgerState,
  baselineForecast: ForecastResult
): RescuePlanResult {
  const safetyBuffer = Math.max(0, Math.round(state.business.safetyBuffer));
  const beforeMin = baselineForecast.crunch.lowestRealisticPoint.balance;

  if (beforeMin >= safetyBuffer) {
    return applyRescueLevers(state, baselineForecast, []);
  }

  const allLevers = buildCandidateLevers(state, baselineForecast);
  const troughDay = baselineForecast.crunch.lowestRealisticPoint.dayIndex;

  // Group levers by targetKey (max 1 lever per invoice or bill occurrence)
  const grouped = new Map<string, RescueLever[]>();
  for (const lever of allLevers) {
    const existing = grouped.get(lever.targetKey) ?? [];
    existing.push(lever);
    grouped.set(lever.targetKey, existing);
  }

  // Score each target by liquidity improvement inside [0, troughDay] or worst-deficit window
  const targetGroups: TargetGroup[] = [];
  for (const [targetKey, variants] of grouped.entries()) {
    let maxImpact = 0;
    for (const v of variants) {
      const deltas = buildLeverDeltas(v);
      let impactAtTrough = 0;
      for (const d of deltas) {
        if (d.dayIndex <= troughDay) {
          impactAtTrough += d.delta;
        }
      }
      if (impactAtTrough > maxImpact) {
        maxImpact = impactAtTrough;
      }
    }
    if (maxImpact > 0) {
      variants.sort((a, b) => a.cost - b.cost);
      targetGroups.push({
        targetKey,
        impactScore: maxImpact,
        variants,
      });
    }
  }

  // Sort by highest impact-per-rupee-cost, cap to top 10 targets for <20ms runtime
  targetGroups.sort((a, b) => {
    const bestA = a.variants[0];
    const bestB = b.variants[0];
    const costA = bestA ? bestA.cost : 1;
    const costB = bestB ? bestB.cost : 1;
    if (costA === 0 && costB > 0) return -1;
    if (costB === 0 && costA > 0) return 1;
    return b.impactScore / Math.max(1, costB) - a.impactScore / Math.max(1, costA);
  });
  const topTargets = targetGroups.slice(0, 10);

  if (topTargets.length === 0) {
    return applyRescueLevers(state, baselineForecast, []);
  }

  const compiledGroups: CompiledVariant[][] = topTargets.map((g) =>
    g.variants.map((lever) => {
      const deltas = buildLeverDeltas(lever);
      let positiveImpact = 0;
      for (const d of deltas) {
        if (d.delta > 0) {
          positiveImpact += d.delta;
        }
      }
      return { lever, deltas, positiveImpact };
    })
  );

  // Build baseline daily inflows-outflows array and balance array
  const baseBalances = new Float64Array(FORECAST_HORIZON_DAYS + 1);
  for (let i = 0; i <= FORECAST_HORIZON_DAYS; i += 1) {
    baseBalances[i] = baselineForecast.daily[i]?.realisticBalance ?? 0;
  }

  const deltaByDay = new Float64Array(FORECAST_HORIZON_DAYS + 1);
  const currentChoice: Array<CompiledVariant | null> = new Array(
    compiledGroups.length
  ).fill(null);

  let bestBuffer: { cost: number; minBal: number; levers: RescueLever[] } | null =
    null;
  let bestSolvency: { cost: number; minBal: number; levers: RescueLever[] } | null =
    null;
  let bestPartial: { cost: number; minBal: number; levers: RescueLever[] } = {
    cost: 0,
    minBal: beforeMin,
    levers: [],
  };

  let visitedNodes = 0;
  const MAX_NODES = 120_000;

  function evaluateCurrent(currentCost: number): void {
    let runningDelta = 0;
    let minBal = Number.POSITIVE_INFINITY;
    for (let d = 0; d <= FORECAST_HORIZON_DAYS; d += 1) {
      runningDelta += deltaByDay[d] ?? 0;
      const bal = (baseBalances[d] ?? 0) + runningDelta;
      if (bal < minBal) {
        minBal = bal;
      }
    }

    const picked: RescueLever[] = [];
    for (const c of currentChoice) {
      if (c !== null) {
        picked.push(c.lever);
      }
    }

    if (minBal >= safetyBuffer) {
      if (
        bestBuffer === null ||
        currentCost < bestBuffer.cost ||
        (currentCost === bestBuffer.cost &&
          (picked.length < bestBuffer.levers.length ||
            (picked.length === bestBuffer.levers.length && minBal > bestBuffer.minBal)))
      ) {
        bestBuffer = { cost: currentCost, minBal, levers: picked };
      }
    } else if (minBal >= 0) {
      if (
        bestSolvency === null ||
        currentCost < bestSolvency.cost ||
        (currentCost === bestSolvency.cost && minBal > bestSolvency.minBal)
      ) {
        bestSolvency = { cost: currentCost, minBal, levers: picked };
      }
    } else {
      if (
        minBal > bestPartial.minBal ||
        (minBal === bestPartial.minBal && currentCost < bestPartial.cost)
      ) {
        bestPartial = { cost: currentCost, minBal, levers: picked };
      }
    }
  }

  function dfs(idx: number, currentCost: number): void {
    if (visitedNodes >= MAX_NODES) {
      return;
    }
    if (bestBuffer !== null && currentCost > bestBuffer.cost) {
      return;
    }
    if (idx === compiledGroups.length) {
      visitedNodes += 1;
      evaluateCurrent(currentCost);
      return;
    }

    const variants = compiledGroups[idx] ?? [];

    // Option 0: skip this target first when exploring cheap solutions
    currentChoice[idx] = null;
    dfs(idx + 1, currentCost);

    // Options 1..k: pick a variant
    for (const variant of variants) {
      const nextCost = currentCost + variant.lever.cost;
      if (bestBuffer !== null && nextCost > bestBuffer.cost) {
        continue;
      }
      for (const sd of variant.deltas) {
        deltaByDay[sd.dayIndex] = (deltaByDay[sd.dayIndex] ?? 0) + sd.delta;
      }
      currentChoice[idx] = variant;
      dfs(idx + 1, nextCost);
      for (const sd of variant.deltas) {
        deltaByDay[sd.dayIndex] = (deltaByDay[sd.dayIndex] ?? 0) - sd.delta;
      }
    }
    currentChoice[idx] = null;
  }

  dfs(0, 0);

  const winner = bestBuffer ?? bestSolvency ?? bestPartial;
  return applyRescueLevers(state, baselineForecast, winner.levers);
}

/**
 * Resolves user manual lever selections (custom discount rates or 50%/100% splits)
 * against the forecast and applies them cleanly.
 */
export function applyManualRescueChoices(
  state: LedgerState,
  baselineForecast: ForecastResult,
  choices: ManualLeverChoice[]
): RescuePlanResult {
  const available = buildCandidateLevers(state, baselineForecast);
  const byTarget = new Map<string, RescueLever[]>();
  for (const lever of available) {
    const arr = byTarget.get(lever.targetKey) ?? [];
    arr.push(lever);
    byTarget.set(lever.targetKey, arr);
  }

  const chosen: RescueLever[] = [];
  for (const choice of choices) {
    if (!choice.enabled) {
      continue;
    }
    const candidates = byTarget.get(choice.targetKey);
    if (!candidates || candidates.length === 0) {
      continue;
    }
    const base = candidates[0];
    if (!base) {
      continue;
    }

    if (base.type === 'early_discount') {
      const rate = Math.max(
        0.5,
        Math.min(25, choice.discountRatePercent ?? base.discountRatePercent ?? 1.5)
      );
      const matched =
        candidates.find((c) => c.discountRatePercent === rate) ?? base;
      // Interpolate payment timing smoothly when custom discount rate is chosen
      const inv = state.invoices.find((i) => i.id === base.invoiceId);
      if (inv && rate !== matched.discountRatePercent) {
        const buyer = state.buyers.find((b) => b.id === inv.buyerId);
        const avgDelay = buyer ? buyer.avgDelayDays : 0;
        const factor = Math.min(0.95, Math.max(0.4, rate / 3));
        const pullDays = Math.max(7, Math.round(avgDelay * factor));
        const minDate = addDays(baselineForecast.referenceDate, 2);
        const rawNew = addDays(base.originalDate, -pullDays);
        const newDate = rawNew < minDate ? minDate : rawNew;
        const newDayIndex = diffDays(baselineForecast.referenceDate, newDate);
        chosen.push({
          ...base,
          id: `disc-custom-${inv.id}-${rate}`,
          label: `${rate}% Early-Pay Discount on ${inv.id}`,
          detail: `Collect ${base.buyerName ?? 'Buyer'} invoice ${Math.max(0, base.originalDayIndex - newDayIndex)} days earlier`,
          discountRatePercent: rate,
          newDate,
          newDayIndex,
          cost: Math.round(base.amountAffected * (rate / 100)),
        });
      } else {
        chosen.push(matched);
      }
    } else {
      const split = choice.splitPercent ?? 100;
      const matched =
        candidates.find((c) => c.splitPercent === split) ?? candidates[candidates.length - 1];
      if (matched) {
        chosen.push(matched);
      }
    }
  }

  return applyRescueLevers(state, baselineForecast, chosen);
}
