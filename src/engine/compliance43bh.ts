import {
  addDays,
  diffDays,
  formatDisplayDate,
  formatINR,
} from './formatters.ts';
import type {
  Buyer,
  ComplianceAnalysisResult,
  ComplianceRiskStatus,
  InvoiceComplianceReport,
  LedgerState,
  MessageTone,
  UdyamCategory,
} from './types.ts';

export function isUdyamEligibleFor43bh(category: UdyamCategory): boolean {
  return category === 'micro' || category === 'small';
}

/**
 * Computes MSMED Act Section 15 statutory credit limit:
 * - With written agreement: min(contractedDays, 45)
 * - Without written agreement: strictly 15 days
 */
export function computeStatutoryLimitDays(
  invoiceDate: string,
  dueDate: string,
  hasWrittenAgreement: boolean
): number {
  if (!hasWrittenAgreement) {
    return 15;
  }
  const contractedDays = Math.max(0, diffDays(invoiceDate, dueDate));
  return Math.min(contractedDays, 45);
}

/**
 * Computes statutory due date under MSMED Act Section 15:
 * - Written agreement: min(dueDate, invoiceDate + 45 days)
 * - No written agreement: invoiceDate + 15 days
 */
export function computeStatutoryDueDate(
  invoiceDate: string,
  dueDate: string,
  hasWrittenAgreement: boolean
): { statutoryDueDate: string; statutoryLimitDays: number } {
  if (!hasWrittenAgreement) {
    return {
      statutoryDueDate: addDays(invoiceDate, 15),
      statutoryLimitDays: 15,
    };
  }
  const limitDays = computeStatutoryLimitDays(invoiceDate, dueDate, true);
  return {
    statutoryDueDate: addDays(invoiceDate, limitDays),
    statutoryLimitDays: limitDays,
  };
}

/**
 * MSMED Act Section 16 monthly compounded interest at 3 × RBI Bank Rate:
 * Interest = P * ((1 + r / 12)^(overdueDays / 30) - 1)
 */
export function computeSection16Interest(
  principalAmount: number,
  overdueDays: number,
  rbiBankRatePercent: number
): number {
  if (principalAmount <= 0 || overdueDays <= 0 || rbiBankRatePercent <= 0) {
    return 0;
  }
  const annualRate = (3 * rbiBankRatePercent) / 100;
  const compoundFactor = Math.pow(1 + annualRate / 12, overdueDays / 30) - 1;
  return Math.max(0, Math.round(principalAmount * compoundFactor));
}

function buildMessages(params: {
  businessName: string;
  udyamCategory: UdyamCategory;
  isEligible: boolean;
  buyerName: string;
  contactName: string;
  invoiceId: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  statutoryDueDate: string;
  statutoryLimitDays: number;
  daysPastStatutoryLimit: number;
  annualStatutoryRatePercent: number;
  accruedStatutoryInterest: number;
}): InvoiceComplianceReport['messages'] {
  const amtText = formatINR(params.totalAmount);
  const interestText = formatINR(params.accruedStatutoryInterest);
  const invDateText = formatDisplayDate(params.invoiceDate);
  const dueDateText = formatDisplayDate(params.dueDate);
  const statDueText = formatDisplayDate(params.statutoryDueDate);
  const contact = params.contactName || 'Accounts Payable Team';

  const politeWhatsapp =
    `Hi ${contact}, gentle reminder from ${params.businessName} regarding Invoice ${params.invoiceId} (${amtText}, dated ${invDateText}), due on ${dueDateText}. Kindly share the payment confirmation or UTR schedule at your convenience. Thank you!`;

  const politeEmailSubject = `Payment Reminder: Invoice ${params.invoiceId} (${amtText}) - ${params.businessName}`;
  const politeEmailBody = `Dear ${contact},\n\nHope you are doing well.\n\nThis is a polite reminder regarding Invoice ${params.invoiceId} dated ${invDateText} for ${amtText}, which fell due on ${dueDateText}.\n\nKindly share the expected remittance date or UTR details so we can update our books.\n\nWarm regards,\nAccounts Team\n${params.businessName}`;

  const overdueLabel =
    params.daysPastStatutoryLimit > 0
      ? `${params.daysPastStatutoryLimit} days past the ${params.statutoryLimitDays}-day timeline`
      : `due on ${dueDateText}`;

  const firmWhatsapp =
    `Dear ${contact}, following up from ${params.businessName} on overdue Invoice ${params.invoiceId} for ${amtText} (${overdueLabel}). We have fixed payroll and supplier commitments this week and request immediate settlement or a firm payment date today.`;

  const firmEmailSubject = `Urgent Follow-Up: Overdue Invoice ${params.invoiceId} (${amtText})`;
  const firmEmailBody = `Dear ${contact},\n\nWe are following up regarding Invoice ${params.invoiceId} dated ${invDateText} for ${amtText} (due ${dueDateText}), which remains unpaid (${overdueLabel}).\n\nAs we have upcoming payroll, EMI, and statutory obligations, please prioritize clearing this invoice and share the payment confirmation by end of business today.\n\nRegards,\nFinance Desk\n${params.businessName}`;

  const disabledReason =
    'Section 43B(h) legal notice is disabled because this enterprise is registered as Medium or Unregistered. Section 43B(h) applies strictly to Udyam-registered Micro and Small enterprises.';

  if (!params.isEligible) {
    return {
      polite: {
        whatsapp: politeWhatsapp,
        emailSubject: politeEmailSubject,
        emailBody: politeEmailBody,
        enabled: true,
      },
      firm: {
        whatsapp: firmWhatsapp,
        emailSubject: firmEmailSubject,
        emailBody: firmEmailBody,
        enabled: true,
      },
      formal_43bh: {
        whatsapp: '',
        emailSubject: '',
        emailBody: '',
        enabled: false,
        disabledReason,
      },
    };
  }

  const udyamLabel = params.udyamCategory === 'micro' ? 'Micro' : 'Small';
  const formalWhatsapp =
    `Dear ${contact}, from ${params.businessName} (Udyam-registered ${udyamLabel} Enterprise): Invoice ${params.invoiceId} (${amtText}, dated ${invDateText}) has a ${params.statutoryLimitDays}-day statutory limit ending ${statDueText} under MSMED Act Sec 15 & Income Tax Act Sec 43B(h). Timely clearance prevents Sec 43B(h) tax disallowance and Sec 16 compound interest (${params.annualStatutoryRatePercent.toFixed(2)}% p.a.; current exposure: ${interestText}). Kindly confirm remittance.`;

  const formalEmailSubject = `MSME Section 43B(h) Compliance Notice: Invoice ${params.invoiceId} (${amtText})`;
  const formalEmailBody = `Dear ${contact},\n\nAs an Udyam-registered ${udyamLabel} Enterprise, we wish to bring Invoice ${params.invoiceId} (dated ${invDateText}, value ${amtText}) to your immediate attention for statutory compliance.\n\nUnder Section 15 of the MSMED Act, 2006 and Section 43B(h) of the Income Tax Act, 1961, payments to Micro and Small enterprises must be settled within ${params.statutoryLimitDays} days (statutory due date: ${statDueText}).\n\nNon-settlement within the statutory window exposes the buyer to:\n1. Disallowance of the expenditure deduction for the financial year under Section 43B(h) until actual payment.\n2. Statutory compound interest at 3x the RBI Bank Rate (${params.annualStatutoryRatePercent.toFixed(2)}% p.a.) under Section 16 of the MSMED Act (accrued statutory interest to date: ${interestText}).\n\nTo avoid tax disallowance and statutory interest exposure, kindly arrange payment at the earliest and share the UTR reference.\n\nSincerely,\n${params.businessName}`;

  return {
    polite: {
      whatsapp: politeWhatsapp,
      emailSubject: politeEmailSubject,
      emailBody: politeEmailBody,
      enabled: true,
    },
    firm: {
      whatsapp: firmWhatsapp,
      emailSubject: firmEmailSubject,
      emailBody: firmEmailBody,
      enabled: true,
    },
    formal_43bh: {
      whatsapp: formalWhatsapp,
      emailSubject: formalEmailSubject,
      emailBody: formalEmailBody,
      enabled: true,
    },
  };
}

export function analyzeCompliance43bh(state: LedgerState): ComplianceAnalysisResult {
  const { business, buyers, invoices } = state;
  const isEligible = isUdyamEligibleFor43bh(business.udyamCategory);
  const annualStatutoryRatePercent = Number(
    (3 * Math.max(0, business.rbiBankRatePercent)).toFixed(2)
  );

  const buyerMap = new Map<string, Buyer>();
  for (const buyer of buyers) {
    buyerMap.set(buyer.id, buyer);
  }

  const reports: InvoiceComplianceReport[] = [];
  let totalBreachedAmount = 0;
  let totalAccruedInterest = 0;
  let breachedCount = 0;
  let approachingCount = 0;

  for (const inv of invoices) {
    if (inv.status !== 'unpaid') {
      continue;
    }
    const buyer = buyerMap.get(inv.buyerId);
    const hasWrittenAgreement = buyer ? buyer.hasWrittenAgreement : false;
    const buyerName = buyer ? buyer.name : 'Unknown Buyer';
    const contactName = buyer ? buyer.contactName : 'Accounts Payable';

    const { statutoryDueDate, statutoryLimitDays } = computeStatutoryDueDate(
      inv.invoiceDate,
      inv.dueDate,
      hasWrittenAgreement
    );

    const daysUntilStatutoryLimit = diffDays(
      business.referenceDate,
      statutoryDueDate
    );
    const daysPastStatutoryLimit = Math.max(0, -daysUntilStatutoryLimit);

    let riskStatus: ComplianceRiskStatus = 'within_limit';
    if (daysPastStatutoryLimit > 0) {
      riskStatus = 'breached';
      breachedCount += 1;
      totalBreachedAmount += Math.max(0, Math.round(inv.totalAmount));
    } else if (daysUntilStatutoryLimit <= 7) {
      riskStatus = 'approaching_7d';
      approachingCount += 1;
    }

    const accruedStatutoryInterest = computeSection16Interest(
      inv.totalAmount,
      daysPastStatutoryLimit,
      business.rbiBankRatePercent
    );
    totalAccruedInterest += accruedStatutoryInterest;

    const messages = buildMessages({
      businessName: business.name,
      udyamCategory: business.udyamCategory,
      isEligible,
      buyerName,
      contactName,
      invoiceId: inv.id,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      totalAmount: inv.totalAmount,
      statutoryDueDate,
      statutoryLimitDays,
      daysPastStatutoryLimit,
      annualStatutoryRatePercent,
      accruedStatutoryInterest,
    });

    reports.push({
      invoiceId: inv.id,
      buyerId: inv.buyerId,
      buyerName,
      contactName,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      totalAmount: inv.totalAmount,
      baseAmount: inv.baseAmount,
      hasWrittenAgreement,
      statutoryLimitDays,
      statutoryDueDate,
      daysUntilStatutoryLimit,
      daysPastStatutoryLimit,
      riskStatus,
      annualStatutoryRatePercent,
      accruedStatutoryInterest,
      messages,
    });
  }

  // Sort by statutory urgency (most overdue first, then fewest days remaining)
  reports.sort((a, b) => a.daysUntilStatutoryLimit - b.daysUntilStatutoryLimit);

  const eligibilityHeadline = isEligible
    ? `Section 43B(h) Active — Udyam ${business.udyamCategory === 'micro' ? 'Micro' : 'Small'} Enterprise`
    : `Not Covered Under Section 43B(h) (${business.udyamCategory === 'medium' ? 'Medium Enterprise' : 'Unregistered'})`;

  const eligibilityNotice = isEligible
    ? `Your enterprise qualifies for Income Tax Act Section 43B(h) & MSMED Act Sections 15–16 protection. Buyers must pay within 15 days (no written agreement) or max 45 days (written agreement), or face tax deduction disallowance and ${annualStatutoryRatePercent}% p.a. compound interest.`
    : `Section 43B(h) applies strictly to Udyam-registered Micro and Small enterprises. Medium enterprises and unregistered entities cannot issue formal Section 43B(h) tax-disallowance notices, though Polite and Firm commercial reminders remain available.`;

  return {
    isEligibleFor43bh: isEligible,
    udyamCategory: business.udyamCategory,
    eligibilityHeadline,
    eligibilityNotice,
    annualStatutoryRatePercent,
    totalBreachedAmount,
    totalAccruedInterest,
    breachedCount,
    approachingCount,
    reports,
  };
}

export function getAvailableMessageTones(isEligible: boolean): MessageTone[] {
  return isEligible ? ['polite', 'firm', 'formal_43bh'] : ['polite', 'firm'];
}
