export type UdyamCategory = 'micro' | 'small' | 'medium' | 'unregistered';

export type BillCategory =
  | 'payroll'
  | 'rent'
  | 'emi'
  | 'supplier'
  | 'utility'
  | 'tax'
  | 'other';

export interface BusinessProfile {
  name: string;
  location: string;
  startingCash: number;
  safetyBuffer: number;
  udyamCategory: UdyamCategory;
  rbiBankRatePercent: number;
  monthlyInputTaxCredit: number;
  referenceDate: string; // YYYY-MM-DD
}

export interface Buyer {
  id: string;
  name: string;
  avgDelayDays: number;
  lastThreeDelays: [number, number, number];
  hasWrittenAgreement: boolean;
  contactName: string;
}

export interface Invoice {
  id: string;
  buyerId: string;
  baseAmount: number;
  gstRatePercent: number;
  totalAmount: number;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  status: 'unpaid' | 'paid';
  earlyPayEligible: boolean;
}

export interface Bill {
  id: string;
  title: string;
  category: BillCategory;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  recurringMonthly: boolean;
  isDeferrable: boolean;
  maxDeferDays: number;
  deferralFeePercent: number;
}

export interface LedgerState {
  business: BusinessProfile;
  buyers: Buyer[];
  invoices: Invoice[];
  bills: Bill[];
}

export interface CashFlowItem {
  id: string;
  label: string;
  amount: number;
  direction: 'inflow' | 'outflow';
  kind: 'invoice' | 'bill' | 'gst' | 'scenario' | 'rescue';
  category?: BillCategory;
  buyerId?: string;
}

export interface GstEvent {
  date: string;
  dayIndex: number;
  outputGst: number;
  itcApplied: number;
  netGstPayable: number;
}

export interface DailyProjectionPoint {
  dayIndex: number; // 0..60
  date: string; // YYYY-MM-DD
  expectedInflow: number;
  expectedOutflow: number;
  expectedBalance: number;
  realisticInflow: number;
  realisticOutflow: number;
  realisticBalance: number;
  expectedEvents: CashFlowItem[];
  realisticEvents: CashFlowItem[];
  gstEvent: GstEvent | null;
}

export interface CrunchPoint {
  date: string;
  dayIndex: number;
  balance: number;
}

export type ForecastStatus = 'crunch' | 'buffer_breach' | 'safe';

export interface CrunchDetection {
  lowestRealisticPoint: CrunchPoint;
  lowestExpectedPoint: CrunchPoint;
  firstNegativeDate: string | null;
  firstNegativeDayIndex: number | null;
  peakShortfall: number;
  firstBufferBreachDate: string | null;
  firstBufferBreachDayIndex: number | null;
  maxBufferDeficit: number;
  daysInDeficit: number;
  status: ForecastStatus;
}

export interface ScheduledBillOccurrence {
  occurrenceId: string;
  billId: string;
  title: string;
  category: BillCategory;
  amount: number;
  dueDate: string;
  dayIndex: number;
  isDeferrable: boolean;
  maxDeferDays: number;
  deferralFeePercent: number;
}

export interface ForecastResult {
  referenceDate: string;
  horizonEndDate: string;
  daily: DailyProjectionPoint[];
  crunch: CrunchDetection;
  gstEvents: GstEvent[];
  nextGstHit: GstEvent | null;
  cashLockedInLateBills: number;
  cashDelayedBeyond60Days: number;
  totalExpectedInflow: number;
  totalRealisticInflow: number;
  totalScheduledOutflow: number;
  scheduledBills: ScheduledBillOccurrence[];
}

export type ScenarioId = 'base' | 'top_buyer_delay' | 'growth_order';

export interface ScenarioApplication {
  scenarioId: ScenarioId;
  title: string;
  description: string;
  badgeText: string | null;
  affectedBuyerName?: string;
  exposedAmount?: number;
  state: LedgerState;
}

export type RescueLeverType = 'early_discount' | 'defer_supplier';

export interface RescueLever {
  id: string;
  targetKey: string;
  type: RescueLeverType;
  label: string;
  detail: string;
  invoiceId?: string;
  buyerId?: string;
  buyerName?: string;
  billId?: string;
  occurrenceId?: string;
  discountRatePercent?: number;
  splitPercent?: 50 | 100;
  originalDate: string;
  originalDayIndex: number;
  newDate: string;
  newDayIndex: number;
  amountAffected: number;
  cost: number;
}

export type RescueOutcome =
  | 'not_needed'
  | 'full_buffer'
  | 'solvency_only'
  | 'partial';

export interface DoingNothingBreakdown {
  emergencyBridgeInterest: number;
  emiBounceCharges: number;
  emiPenalInterest: number;
  gstLateInterest: number;
  gstLateFee: number;
  bufferErosionCost: number;
  totalCost: number;
  assumptions: string[];
}

export interface RescuedDailyPoint {
  dayIndex: number;
  date: string;
  rescuedInflow: number;
  rescuedOutflow: number;
  rescuedBalance: number;
  rescueEvents: CashFlowItem[];
}

export interface RescuePlanResult {
  outcome: RescueOutcome;
  actions: RescueLever[];
  costOfRescue: number;
  doingNothing: DoingNothingBreakdown;
  costOfDoingNothing: number;
  netSavings: number;
  beforeMinBalance: number;
  afterMinBalance: number;
  remainingShortfall: number;
  remainingBufferGap: number;
  rescuedDaily: RescuedDailyPoint[];
  availableLevers: RescueLever[];
}

export interface ManualLeverChoice {
  targetKey: string;
  enabled: boolean;
  discountRatePercent?: number;
  splitPercent?: 50 | 100;
}

export type BuyerGrade = 'A' | 'B' | 'C' | 'D';

export type ConcentrationRiskLevel = 'low' | 'elevated' | 'high' | 'critical';

export interface BuyerRiskProfile {
  buyerId: string;
  buyerName: string;
  contactName: string;
  avgDelayDays: number;
  lastThreeDelays: [number, number, number];
  hasWrittenAgreement: boolean;
  creditTermsLabel: string;
  grade: BuyerGrade;
  gradeLabel: string;
  unpaidExposure: number;
  sharePercent: number;
  next30DayExpectedInflow: number;
  next30DaySharePercent: number;
  unpaidInvoiceCount: number;
}

export interface RiskAnalysisResult {
  buyerProfiles: BuyerRiskProfile[];
  totalOpenReceivables: number;
  totalNext30DayInflows: number;
  topBuyer: BuyerRiskProfile | null;
  topDelayedBuyer: BuyerRiskProfile | null;
  concentrationLevel: ConcentrationRiskLevel;
  concentrationWarning: string | null;
  gradeCDExposureAmount: number;
  gradeCDExposurePercent: number;
  executiveSummary: string;
}

export type ComplianceRiskStatus = 'breached' | 'approaching_7d' | 'within_limit';

export type MessageTone = 'polite' | 'firm' | 'formal_43bh';

export interface InvoiceComplianceReport {
  invoiceId: string;
  buyerId: string;
  buyerName: string;
  contactName: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  baseAmount: number;
  hasWrittenAgreement: boolean;
  statutoryLimitDays: number;
  statutoryDueDate: string;
  daysUntilStatutoryLimit: number;
  daysPastStatutoryLimit: number;
  riskStatus: ComplianceRiskStatus;
  annualStatutoryRatePercent: number;
  accruedStatutoryInterest: number;
  messages: Record<
    MessageTone,
    {
      whatsapp: string;
      emailSubject: string;
      emailBody: string;
      enabled: boolean;
      disabledReason?: string;
    }
  >;
}

export interface ComplianceAnalysisResult {
  isEligibleFor43bh: boolean;
  udyamCategory: UdyamCategory;
  eligibilityHeadline: string;
  eligibilityNotice: string;
  annualStatutoryRatePercent: number;
  totalBreachedAmount: number;
  totalAccruedInterest: number;
  breachedCount: number;
  approachingCount: number;
  reports: InvoiceComplianceReport[];
}
