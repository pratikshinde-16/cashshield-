import {
  FORECAST_HORIZON_DAYS,
  GST_REMITTANCE_DAY_OF_MONTH,
  MAX_BILL_DEFER_DAYS,
  NON_DEFERRABLE_BILL_CATEGORIES,
} from './constants.ts';
import {
  addDays,
  addMonthsClamped,
  diffDays,
  formatIsoDate,
  parseIsoDate,
} from './formatters.ts';
import type {
  Bill,
  BillCategory,
  BusinessProfile,
  Buyer,
  CashFlowItem,
  CrunchDetection,
  DailyProjectionPoint,
  ForecastResult,
  GstEvent,
  Invoice,
  LedgerState,
  ScheduledBillOccurrence,
} from './types.ts';

export { FORECAST_HORIZON_DAYS };

export const NON_DEFERRABLE_CATEGORIES: ReadonlySet<BillCategory> = new Set(
  NON_DEFERRABLE_BILL_CATEGORIES
);

/**
 * Hard guardrail: payroll, EMI, rent, and tax bills can never be deferred.
 * Clamps maxDeferDays between 0 and MAX_BILL_DEFER_DAYS for deferrable bills.
 *
 * @param bill - Raw bill entry to normalize.
 * @returns Sanitized bill with strict non-deferrable guardrails enforced.
 */
export function enforceBillDeferability(bill: Bill): Bill {
  if (NON_DEFERRABLE_CATEGORIES.has(bill.category)) {
    return {
      ...bill,
      isDeferrable: false,
      maxDeferDays: 0,
    };
  }
  const safeMaxDays = bill.isDeferrable
    ? Math.max(0, Math.min(MAX_BILL_DEFER_DAYS, Math.round(bill.maxDeferDays)))
    : 0;
  return {
    ...bill,
    isDeferrable: bill.isDeferrable && safeMaxDays > 0,
    maxDeferDays: safeMaxDays,
  };
}

/**
 * Expands one-off and recurring monthly bills into concrete occurrences within
 * [referenceDate, referenceDate + horizonDays]. Clamps day-of-month safely.
 *
 * @param bills - Array of ledger bills.
 * @param referenceDate - Forecast start date (YYYY-MM-DD).
 * @param horizonDays - Projection window length in days (default 60).
 * @returns Chronologically sorted bill occurrences inside the horizon.
 */
export function expandBillsForHorizon(
  bills: Bill[],
  referenceDate: string,
  horizonDays = FORECAST_HORIZON_DAYS
): ScheduledBillOccurrence[] {
  const refParsed = parseIsoDate(referenceDate);
  if (!refParsed) {
    throw new Error(`Invalid referenceDate: ${referenceDate}`);
  }
  const horizonEndDate = addDays(referenceDate, horizonDays);
  const occurrences: ScheduledBillOccurrence[] = [];

  for (const rawBill of bills) {
    const bill = enforceBillDeferability(rawBill);
    const startParsed = parseIsoDate(bill.dueDate);
    if (!startParsed) {
      continue;
    }

    if (!bill.recurringMonthly) {
      const dayIndex = diffDays(referenceDate, bill.dueDate);
      if (dayIndex >= 0 && dayIndex <= horizonDays) {
        occurrences.push({
          occurrenceId: `${bill.id}__0`,
          billId: bill.id,
          title: bill.title,
          category: bill.category,
          amount: Math.max(0, Math.round(bill.amount)),
          dueDate: bill.dueDate,
          dayIndex,
          isDeferrable: bill.isDeferrable,
          maxDeferDays: bill.maxDeferDays,
          deferralFeePercent: Math.max(0, bill.deferralFeePercent),
        });
      }
      continue;
    }

    const anchorDay = startParsed.day;
    const monthsOffsetStart = Math.max(
      0,
      (refParsed.year - startParsed.year) * 12 +
        (refParsed.month - startParsed.month) -
        1
    );
    let occCounter = 0;

    for (let m = monthsOffsetStart; m <= monthsOffsetStart + 6; m += 1) {
      const occDate = addMonthsClamped(bill.dueDate, m, anchorDay);
      if (occDate > horizonEndDate) {
        break;
      }
      const dayIndex = diffDays(referenceDate, occDate);
      if (dayIndex >= 0 && dayIndex <= horizonDays) {
        occurrences.push({
          occurrenceId: `${bill.id}__${occCounter}`,
          billId: bill.id,
          title: bill.title,
          category: bill.category,
          amount: Math.max(0, Math.round(bill.amount)),
          dueDate: occDate,
          dayIndex,
          isDeferrable: bill.isDeferrable,
          maxDeferDays: bill.maxDeferDays,
          deferralFeePercent: Math.max(0, bill.deferralFeePercent),
        });
        occCounter += 1;
      }
    }
  }

  occurrences.sort((a, b) => a.dayIndex - b.dayIndex);
  return occurrences;
}

/**
 * Computes Net GST payable on every 20th of a calendar month inside the
 * 60-day horizon: Output GST (from invoices dated in the preceding month)
 * minus monthly Input Tax Credit (clamped >= 0).
 *
 * @param invoices - Ledger invoices used to compute preceding-month output GST.
 * @param business - Business profile containing monthly Input Tax Credit.
 * @param referenceDate - Forecast start date (YYYY-MM-DD).
 * @param horizonDays - Projection window length in days (default 60).
 * @returns Array of monthly GSTR-3B events falling in the horizon.
 */
export function computeNetGstOutflows(
  invoices: Invoice[],
  business: BusinessProfile,
  referenceDate: string,
  horizonDays = FORECAST_HORIZON_DAYS
): GstEvent[] {
  const gstEvents: GstEvent[] = [];
  const itc = Math.max(0, Math.round(business.monthlyInputTaxCredit));

  for (let dayIndex = 0; dayIndex <= horizonDays; dayIndex += 1) {
    const date = addDays(referenceDate, dayIndex);
    const parsed = parseIsoDate(date);
    if (!parsed || parsed.day !== GST_REMITTANCE_DAY_OF_MONTH) {
      continue;
    }

    const prevMonth = parsed.month === 1 ? 12 : parsed.month - 1;
    const prevYear = parsed.month === 1 ? parsed.year - 1 : parsed.year;

    let outputGst = 0;
    for (const inv of invoices) {
      const invParsed = parseIsoDate(inv.invoiceDate);
      if (!invParsed) {
        continue;
      }
      if (invParsed.year === prevYear && invParsed.month === prevMonth) {
        const invGst =
          inv.gstRatePercent > 0
            ? Math.round((inv.baseAmount * inv.gstRatePercent) / 100)
            : Math.max(0, Math.round(inv.totalAmount - inv.baseAmount));
        outputGst += Math.max(0, invGst);
      }
    }

    const itcApplied = Math.min(outputGst, itc);
    const netGstPayable = Math.max(0, Math.round(outputGst - itc));

    gstEvents.push({
      date,
      dayIndex,
      outputGst,
      itcApplied,
      netGstPayable,
    });
  }

  return gstEvents;
}

/**
 * Computes the realistic expected collection date and day index of an invoice
 * after adding the buyer's trailing average delay days.
 *
 * @param invoice - Target invoice.
 * @param avgDelayDays - Buyer's trailing average delay in days.
 * @param referenceDate - Forecast start date (YYYY-MM-DD).
 * @returns Realistic collection date and relative dayIndex.
 */
export function getInvoiceRealisticDate(
  invoice: Invoice,
  avgDelayDays: number,
  referenceDate: string
): { date: string; dayIndex: number } {
  const rawDate = addDays(invoice.dueDate, Math.max(0, Math.round(avgDelayDays)));
  if (rawDate < referenceDate) {
    const overdueDate = addDays(referenceDate, 2);
    return { date: overdueDate, dayIndex: 2 };
  }
  return {
    date: rawDate,
    dayIndex: diffDays(referenceDate, rawDate),
  };
}

/**
 * Computes the nominal expected collection date and day index of an invoice
 * based solely on its due date.
 *
 * @param invoice - Target invoice.
 * @param referenceDate - Forecast start date (YYYY-MM-DD).
 * @returns Expected collection date and relative dayIndex.
 */
export function getInvoiceExpectedDate(
  invoice: Invoice,
  referenceDate: string
): { date: string; dayIndex: number } {
  if (invoice.dueDate < referenceDate) {
    const immediateDate = addDays(referenceDate, 1);
    return { date: immediateDate, dayIndex: 1 };
  }
  return {
    date: invoice.dueDate,
    dayIndex: diffDays(referenceDate, invoice.dueDate),
  };
}

/**
 * Inspects daily cash projections to locate the lowest balance, first negative
 * cash crunch, first safety buffer breach, and overall liquidity status.
 *
 * @param daily - 61-day daily projection series.
 * @param safetyBuffer - Minimum desired cash cushion in INR.
 * @returns Structured cash crunch and buffer breach metrics.
 */
export function detectCashCrunch(
  daily: DailyProjectionPoint[],
  safetyBuffer: number
): CrunchDetection {
  const buffer = Math.max(0, Math.round(safetyBuffer));
  const firstPoint = daily[0];
  if (!firstPoint) {
    throw new Error('Daily projection array cannot be empty');
  }

  let lowestRealisticPoint = {
    date: firstPoint.date,
    dayIndex: firstPoint.dayIndex,
    balance: firstPoint.realisticBalance,
  };
  let lowestExpectedPoint = {
    date: firstPoint.date,
    dayIndex: firstPoint.dayIndex,
    balance: firstPoint.expectedBalance,
  };

  let firstNegativeDate: string | null = null;
  let firstNegativeDayIndex: number | null = null;
  let firstBufferBreachDate: string | null = null;
  let firstBufferBreachDayIndex: number | null = null;
  let daysInDeficit = 0;

  for (const pt of daily) {
    if (pt.realisticBalance < lowestRealisticPoint.balance) {
      lowestRealisticPoint = {
        date: pt.date,
        dayIndex: pt.dayIndex,
        balance: pt.realisticBalance,
      };
    }
    if (pt.expectedBalance < lowestExpectedPoint.balance) {
      lowestExpectedPoint = {
        date: pt.date,
        dayIndex: pt.dayIndex,
        balance: pt.expectedBalance,
      };
    }
    if (pt.realisticBalance < 0) {
      daysInDeficit += 1;
      if (firstNegativeDate === null) {
        firstNegativeDate = pt.date;
        firstNegativeDayIndex = pt.dayIndex;
      }
    }
    if (pt.realisticBalance < buffer && firstBufferBreachDate === null) {
      firstBufferBreachDate = pt.date;
      firstBufferBreachDayIndex = pt.dayIndex;
    }
  }

  const peakShortfall = Math.max(0, -lowestRealisticPoint.balance);
  const maxBufferDeficit = Math.max(0, buffer - lowestRealisticPoint.balance);

  let status: CrunchDetection['status'] = 'safe';
  if (lowestRealisticPoint.balance < 0) {
    status = 'crunch';
  } else if (lowestRealisticPoint.balance < buffer) {
    status = 'buffer_breach';
  }

  return {
    lowestRealisticPoint,
    lowestExpectedPoint,
    firstNegativeDate,
    firstNegativeDayIndex,
    peakShortfall,
    firstBufferBreachDate,
    firstBufferBreachDayIndex,
    maxBufferDeficit,
    daysInDeficit,
    status,
  };
}

/**
 * Generates the complete deterministic 61-day (Day 0..60) cash forecast
 * comparing Expected (due-date) vs Realistic (buyer-delay-adjusted) cash flows.
 *
 * @param state - Complete validated business ledger state.
 * @returns Full 61-day forecast result including crunch analysis and GST hits.
 */
export function runCashForecast(state: LedgerState): ForecastResult {
  const { business, buyers, invoices, bills } = state;
  const referenceDate = business.referenceDate;
  const parsedRef = parseIsoDate(referenceDate);
  if (!parsedRef) {
    throw new Error(`Invalid business.referenceDate: ${referenceDate}`);
  }
  const normalizedRef = formatIsoDate(parsedRef.year, parsedRef.month, parsedRef.day);
  const horizonEndDate = addDays(normalizedRef, FORECAST_HORIZON_DAYS);

  const buyerMap = new Map<string, Buyer>();
  for (const buyer of buyers) {
    buyerMap.set(buyer.id, buyer);
  }

  const expectedInflows = new Array<number>(FORECAST_HORIZON_DAYS + 1).fill(0);
  const realisticInflows = new Array<number>(FORECAST_HORIZON_DAYS + 1).fill(0);
  const outflows = new Array<number>(FORECAST_HORIZON_DAYS + 1).fill(0);
  const expectedEventsByDay: CashFlowItem[][] = Array.from(
    { length: FORECAST_HORIZON_DAYS + 1 },
    () => []
  );
  const realisticEventsByDay: CashFlowItem[][] = Array.from(
    { length: FORECAST_HORIZON_DAYS + 1 },
    () => []
  );
  const gstByDay = new Map<number, GstEvent>();

  let cashLockedInLateBills = 0;
  let cashDelayedBeyond60Days = 0;
  let totalExpectedInflow = 0;
  let totalRealisticInflow = 0;
  let totalScheduledOutflow = 0;

  for (const inv of invoices) {
    if (inv.status !== 'unpaid') {
      continue;
    }
    const buyer = buyerMap.get(inv.buyerId);
    const avgDelayDays = buyer ? buyer.avgDelayDays : 0;
    const buyerName = buyer ? buyer.name : 'Customer';
    const amount = Math.max(0, Math.round(inv.totalAmount));

    if (avgDelayDays > 0 || inv.dueDate < normalizedRef) {
      cashLockedInLateBills += amount;
    }

    const exp = getInvoiceExpectedDate(inv, normalizedRef);
    if (exp.dayIndex >= 0 && exp.dayIndex <= FORECAST_HORIZON_DAYS) {
      expectedInflows[exp.dayIndex] = (expectedInflows[exp.dayIndex] ?? 0) + amount;
      totalExpectedInflow += amount;
      expectedEventsByDay[exp.dayIndex]?.push({
        id: `exp-${inv.id}`,
        label: `${inv.id} (${buyerName})`,
        amount,
        direction: 'inflow',
        kind: 'invoice',
        buyerId: inv.buyerId,
      });
    }

    const real = getInvoiceRealisticDate(inv, avgDelayDays, normalizedRef);
    if (real.dayIndex >= 0 && real.dayIndex <= FORECAST_HORIZON_DAYS) {
      realisticInflows[real.dayIndex] = (realisticInflows[real.dayIndex] ?? 0) + amount;
      totalRealisticInflow += amount;
      realisticEventsByDay[real.dayIndex]?.push({
        id: `real-${inv.id}`,
        label:
          avgDelayDays > 0
            ? `${inv.id} (${buyerName}, +${avgDelayDays}d delay)`
            : `${inv.id} (${buyerName})`,
        amount,
        direction: 'inflow',
        kind: 'invoice',
        buyerId: inv.buyerId,
      });
    } else if (real.dayIndex > FORECAST_HORIZON_DAYS) {
      cashDelayedBeyond60Days += amount;
    }
  }

  const scheduledBills = expandBillsForHorizon(
    bills,
    normalizedRef,
    FORECAST_HORIZON_DAYS
  );

  for (const occ of scheduledBills) {
    if (occ.dayIndex >= 0 && occ.dayIndex <= FORECAST_HORIZON_DAYS) {
      outflows[occ.dayIndex] = (outflows[occ.dayIndex] ?? 0) + occ.amount;
      totalScheduledOutflow += occ.amount;
      const item: CashFlowItem = {
        id: `bill-${occ.occurrenceId}`,
        label: occ.title,
        amount: occ.amount,
        direction: 'outflow',
        kind: 'bill',
        category: occ.category,
      };
      expectedEventsByDay[occ.dayIndex]?.push(item);
      realisticEventsByDay[occ.dayIndex]?.push(item);
    }
  }

  const gstEvents = computeNetGstOutflows(
    invoices,
    business,
    normalizedRef,
    FORECAST_HORIZON_DAYS
  );
  for (const gst of gstEvents) {
    gstByDay.set(gst.dayIndex, gst);
    if (gst.netGstPayable > 0) {
      outflows[gst.dayIndex] = (outflows[gst.dayIndex] ?? 0) + gst.netGstPayable;
      totalScheduledOutflow += gst.netGstPayable;
      const item: CashFlowItem = {
        id: `gst-${gst.date}`,
        label: `Net GST Due (Output ${gst.outputGst} - ITC ${gst.itcApplied})`,
        amount: gst.netGstPayable,
        direction: 'outflow',
        kind: 'gst',
        category: 'tax',
      };
      expectedEventsByDay[gst.dayIndex]?.push(item);
      realisticEventsByDay[gst.dayIndex]?.push(item);
    }
  }

  const daily: DailyProjectionPoint[] = [];
  let runningExpected = Math.round(business.startingCash);
  let runningRealistic = Math.round(business.startingCash);

  for (let dayIndex = 0; dayIndex <= FORECAST_HORIZON_DAYS; dayIndex += 1) {
    const date = addDays(normalizedRef, dayIndex);
    const expIn = expectedInflows[dayIndex] ?? 0;
    const realIn = realisticInflows[dayIndex] ?? 0;
    const out = outflows[dayIndex] ?? 0;

    runningExpected += expIn - out;
    runningRealistic += realIn - out;

    daily.push({
      dayIndex,
      date,
      expectedInflow: expIn,
      expectedOutflow: out,
      expectedBalance: runningExpected,
      realisticInflow: realIn,
      realisticOutflow: out,
      realisticBalance: runningRealistic,
      expectedEvents: expectedEventsByDay[dayIndex] ?? [],
      realisticEvents: realisticEventsByDay[dayIndex] ?? [],
      gstEvent: gstByDay.get(dayIndex) ?? null,
    });
  }

  const crunch = detectCashCrunch(daily, business.safetyBuffer);
  const nextGstHit =
    gstEvents.find((g) => g.netGstPayable > 0) ?? gstEvents[0] ?? null;

  return {
    referenceDate: normalizedRef,
    horizonEndDate,
    daily,
    crunch,
    gstEvents,
    nextGstHit,
    cashLockedInLateBills,
    cashDelayedBeyond60Days,
    totalExpectedInflow,
    totalRealisticInflow,
    totalScheduledOutflow,
    scheduledBills,
  };
}
