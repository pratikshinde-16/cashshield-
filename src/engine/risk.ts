import {
  BUYER_GRADE_A_MAX_DAYS,
  BUYER_GRADE_B_MAX_DAYS,
  BUYER_GRADE_C_MAX_DAYS,
  CONCENTRATION_ELEVATED_THRESHOLD_PERCENT,
  CONCENTRATION_HIGH_THRESHOLD_PERCENT,
  MSMED_LIMIT_NO_AGREEMENT_DAYS,
  MSMED_LIMIT_WITH_AGREEMENT_DAYS,
} from './constants.ts';
import { formatCompactINR, formatDisplayDate } from './formatters.ts';
import { getInvoiceExpectedDate } from './forecast.ts';
import type {
  BuyerGrade,
  BuyerRiskProfile,
  ConcentrationRiskLevel,
  ForecastResult,
  LedgerState,
  RiskAnalysisResult,
} from './types.ts';

/**
 * Classifies a buyer's trailing average payment delay into credit grades A–D.
 *
 * @param avgDelayDays - Buyer's trailing average payment delay in days.
 * @returns Credit grade (A–D) and descriptive reliability label.
 */
export function gradeBuyerDelay(avgDelayDays: number): {
  grade: BuyerGrade;
  label: string;
} {
  const days = Math.max(0, Math.round(avgDelayDays));
  if (days <= BUYER_GRADE_A_MAX_DAYS) {
    return { grade: 'A', label: 'Reliable' };
  }
  if (days <= BUYER_GRADE_B_MAX_DAYS) {
    return { grade: 'B', label: 'Moderate' };
  }
  if (days <= BUYER_GRADE_C_MAX_DAYS) {
    return { grade: 'C', label: 'Slow Payer' };
  }
  return { grade: 'D', label: 'Chronic Late Payer' };
}

/**
 * Computes per-buyer receivable exposure, concentration risk thresholds (>=40%),
 * Grade C/D exposure, and a plain-English executive risk summary.
 *
 * @param state - Complete business ledger state.
 * @param forecast - Computed 60-day cash forecast.
 * @returns Comprehensive buyer risk and concentration analysis.
 */
export function analyzeBuyerRisk(
  state: LedgerState,
  forecast: ForecastResult
): RiskAnalysisResult {
  const { buyers, invoices, business } = state;

  const exposureByBuyer = new Map<string, number>();
  const next30ByBuyer = new Map<string, number>();
  const countByBuyer = new Map<string, number>();

  let totalOpenReceivables = 0;
  let totalNext30DayInflows = 0;

  for (const inv of invoices) {
    if (inv.status !== 'unpaid') {
      continue;
    }
    const amt = Math.max(0, Math.round(inv.totalAmount));
    totalOpenReceivables += amt;
    exposureByBuyer.set(
      inv.buyerId,
      (exposureByBuyer.get(inv.buyerId) ?? 0) + amt
    );
    countByBuyer.set(inv.buyerId, (countByBuyer.get(inv.buyerId) ?? 0) + 1);

    const exp = getInvoiceExpectedDate(inv, forecast.referenceDate);
    if (exp.dayIndex >= 0 && exp.dayIndex <= 30) {
      totalNext30DayInflows += amt;
      next30ByBuyer.set(
        inv.buyerId,
        (next30ByBuyer.get(inv.buyerId) ?? 0) + amt
      );
    }
  }

  const buyerProfiles: BuyerRiskProfile[] = buyers.map((buyer) => {
    const unpaidExposure = exposureByBuyer.get(buyer.id) ?? 0;
    const next30 = next30ByBuyer.get(buyer.id) ?? 0;
    const sharePercent =
      totalOpenReceivables > 0
        ? (unpaidExposure / totalOpenReceivables) * 100
        : 0;
    const next30DaySharePercent =
      totalNext30DayInflows > 0 ? (next30 / totalNext30DayInflows) * 100 : 0;
    const { grade, label } = gradeBuyerDelay(buyer.avgDelayDays);

    return {
      buyerId: buyer.id,
      buyerName: buyer.name,
      contactName: buyer.contactName,
      avgDelayDays: buyer.avgDelayDays,
      lastThreeDelays: buyer.lastThreeDelays,
      hasWrittenAgreement: buyer.hasWrittenAgreement,
      creditTermsLabel: buyer.hasWrittenAgreement
        ? `${MSMED_LIMIT_WITH_AGREEMENT_DAYS}d (Written)`
        : `${MSMED_LIMIT_NO_AGREEMENT_DAYS}d (No Agreement)`,
      grade,
      gradeLabel: label,
      unpaidExposure,
      sharePercent,
      next30DayExpectedInflow: next30,
      next30DaySharePercent,
      unpaidInvoiceCount: countByBuyer.get(buyer.id) ?? 0,
    };
  });

  buyerProfiles.sort((a, b) => b.unpaidExposure - a.unpaidExposure);

  const topBuyer = buyerProfiles[0] ?? null;

  const delayedCandidates = buyerProfiles.filter((b) => b.unpaidExposure > 0);
  delayedCandidates.sort((a, b) => {
    if (b.avgDelayDays !== a.avgDelayDays) {
      return b.avgDelayDays - a.avgDelayDays;
    }
    return b.unpaidExposure - a.unpaidExposure;
  });
  const topDelayedBuyer = delayedCandidates[0] ?? topBuyer;

  let gradeCDExposureAmount = 0;
  for (const p of buyerProfiles) {
    if (p.grade === 'C' || p.grade === 'D') {
      gradeCDExposureAmount += p.unpaidExposure;
    }
  }
  const gradeCDExposurePercent =
    totalOpenReceivables > 0
      ? (gradeCDExposureAmount / totalOpenReceivables) * 100
      : 0;

  let concentrationLevel: ConcentrationRiskLevel = 'low';
  let concentrationWarning: string | null = null;

  if (topBuyer && topBuyer.unpaidExposure > 0) {
    if (topBuyer.sharePercent >= CONCENTRATION_HIGH_THRESHOLD_PERCENT) {
      const isRiskyGrade = topBuyer.grade === 'C' || topBuyer.grade === 'D';
      concentrationLevel = isRiskyGrade ? 'critical' : 'high';
      concentrationWarning = isRiskyGrade
        ? `Critical Concentration Risk: ${topBuyer.buyerName} (Grade ${topBuyer.grade}, avg +${topBuyer.avgDelayDays}d late) holds ${topBuyer.sharePercent.toFixed(1)}% (${formatCompactINR(topBuyer.unpaidExposure)}) of your unpaid receivables.`
        : `High Concentration Risk: ${topBuyer.buyerName} accounts for ${topBuyer.sharePercent.toFixed(1)}% (${formatCompactINR(topBuyer.unpaidExposure)}) of total open receivables.`;
    } else if (topBuyer.sharePercent >= CONCENTRATION_ELEVATED_THRESHOLD_PERCENT) {
      concentrationLevel = 'elevated';
    }
  }

  const executiveSummary = generatePlainEnglishSummary(
    forecast,
    business.safetyBuffer,
    topBuyer,
    topDelayedBuyer
  );

  return {
    buyerProfiles,
    totalOpenReceivables,
    totalNext30DayInflows,
    topBuyer,
    topDelayedBuyer,
    concentrationLevel,
    concentrationWarning,
    gradeCDExposureAmount,
    gradeCDExposurePercent,
    executiveSummary,
  };
}

/**
 * Generates an actionable, plain-English survival summary tailored to the
 * forecast status (crunch, buffer breach, or healthy) and key buyers.
 *
 * @param forecast - Computed 60-day cash forecast.
 * @param safetyBuffer - Business safety buffer threshold in INR.
 * @param topBuyer - Buyer with highest open receivable share.
 * @param topDelayedBuyer - Buyer with longest average payment delay.
 * @param estimatedNetSavings - Optional rescue net savings in INR.
 * @returns Concise executive summary sentence.
 */
export function generatePlainEnglishSummary(
  forecast: ForecastResult,
  safetyBuffer: number,
  topBuyer: BuyerRiskProfile | null,
  topDelayedBuyer: BuyerRiskProfile | null,
  estimatedNetSavings?: number
): string {
  const { crunch } = forecast;

  if (crunch.status === 'crunch' && crunch.firstNegativeDate !== null) {
    const paperHealthy = crunch.lowestExpectedPoint.balance >= 0;
    const leadClause = paperHealthy
      ? 'Your bank balance looks safe on paper, but realistic buyer delays trigger a'
      : 'Scheduled outflows and buyer payment delays trigger a';
    const crunchDateText = formatDisplayDate(crunch.firstNegativeDate);
    const shortfallText = formatCompactINR(crunch.peakShortfall);
    const dayIdx = crunch.firstNegativeDayIndex ?? 0;

    const chaseBuyer = topDelayedBuyer
      ? `Chase ${topDelayedBuyer.buyerName} first (${formatCompactINR(topDelayedBuyer.unpaidExposure)}, Grade ${topDelayedBuyer.grade})`
      : 'Accelerate overdue customer collections';

    const rescueClause =
      estimatedNetSavings && estimatedNetSavings > 0
        ? ` or run Cheapest Rescue to save ${formatCompactINR(estimatedNetSavings)}.`
        : ' or run Cheapest Rescue to eliminate default penalties.';

    return `${leadClause} ${shortfallText} cash crunch on ${crunchDateText} (Day ${dayIdx}). ${chaseBuyer}${rescueClause}`;
  }

  if (crunch.status === 'buffer_breach' && crunch.firstBufferBreachDate !== null) {
    const breachDate = formatDisplayDate(crunch.firstBufferBreachDate);
    const lowest = formatCompactINR(crunch.lowestRealisticPoint.balance);
    const bufferStr = formatCompactINR(safetyBuffer);
    const accelerateTarget = topDelayedBuyer
      ? `Consider accelerating ${topDelayedBuyer.buyerName}'s invoice (${formatCompactINR(topDelayedBuyer.unpaidExposure)}).`
      : 'Consider accelerating an eligible receivable to protect your cushion.';

    return `You stay cash-positive for 60 days, but dip below your ${bufferStr} safety buffer on ${breachDate} (lowest point: ${lowest}). ${accelerateTarget}`;
  }

  const endDateStr = formatDisplayDate(forecast.horizonEndDate);
  const minBalStr = formatCompactINR(crunch.lowestRealisticPoint.balance);
  const vigilance =
    topBuyer && topBuyer.unpaidExposure > 0
      ? `Stay vigilant: ${topBuyer.buyerName} represents ${topBuyer.sharePercent.toFixed(0)}% of your open receivables.`
      : 'Continue tracking upcoming GST and payroll dates.';

  return `Cash position is healthy through ${endDateStr} with a minimum projected balance of ${minBalStr}. ${vigilance}`;
}
