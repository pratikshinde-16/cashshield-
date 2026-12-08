export const INVOICE_TEMPLATE_CSV = [
  'id,buyerId,baseAmount,gstRatePercent,totalAmount,invoiceDate,dueDate,status,earlyPayEligible',
  'INV-NEW-101,buyer-apex,200000,18,236000,2026-12-01,2026-12-20,unpaid,true',
  'INV-NEW-102,buyer-kalyani,150000,18,177000,2026-12-02,2026-12-28,unpaid,true',
].join('\n');

export const BILL_TEMPLATE_CSV = [
  'id,title,category,amount,dueDate,recurringMonthly,isDeferrable,maxDeferDays,deferralFeePercent',
  'BILL-NEW-1,Packaging Carton Vendor,supplier,75000,2026-12-18,false,true,12,0.5',
  'BILL-NEW-2,Warehouse Maintenance,utility,28000,2026-12-22,true,false,0,0',
].join('\n');
