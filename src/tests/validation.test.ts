import { describe, expect, it } from 'vitest';
import {
  exportBillsToCsv,
  exportInvoicesToCsv,
  importBillsFromCsv,
  importInvoicesFromCsv,
  parseAndValidateLedgerJson,
  sanitizeCsvCell,
} from '../engine/validation.ts';

describe('Validation & CSV Security Engine', () => {
  it('accepts valid invoice CSV rows and rejects negative amounts, invalid dates, and missing columns', () => {
    const csv = [
      'id,buyerId,baseAmount,gstRatePercent,totalAmount,invoiceDate,dueDate,status,earlyPayEligible',
      'INV-1,buyer-1,100000,18,118000,2026-11-15,2026-12-15,unpaid,true',
      'INV-BAD-AMT,buyer-1,-5000,18,-5900,2026-11-15,2026-12-15,unpaid,true',
      'INV-BAD-DATE,buyer-1,50000,18,59000,2026-02-30,2026-03-15,unpaid,true',
    ].join('\n');

    const res = importInvoicesFromCsv(csv);
    expect(res.headerError).toBeNull();
    expect(res.validRows).toHaveLength(1);
    expect(res.validRows[0]?.id).toBe('INV-1');
    expect(res.errors).toHaveLength(2);
    expect(res.errors[0]?.rowNumber).toBe(3);
    expect(res.errors[1]?.rowNumber).toBe(4);

    const missingCol = importInvoicesFromCsv('id,buyerId\nINV-1,b1');
    expect(missingCol.headerError).toContain('Missing required columns');
  });

  it('neutralizes CSV formula injection payloads (=, +, -, @) on export and import', () => {
    expect(sanitizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCsvCell('+cmd|"/C calc"!A0')).toContain("'+cmd");
    expect(sanitizeCsvCell('-100+200')).toBe("'-100+200");
    expect(sanitizeCsvCell('@evil()')).toBe("'@evil()");

    const exportedInv = exportInvoicesToCsv([
      {
        id: '=HYPERLINK("http://evil")',
        buyerId: 'b1',
        baseAmount: 10000,
        gstRatePercent: 18,
        totalAmount: 11800,
        invoiceDate: '2026-12-01',
        dueDate: '2026-12-15',
        status: 'unpaid',
        earlyPayEligible: true,
      },
    ]);
    expect(exportedInv).toContain("'=HYPERLINK");

    const billsCsv = [
      'id,title,category,amount,dueDate,recurringMonthly,isDeferrable,maxDeferDays,deferralFeePercent',
      'B1,=cmd|calc,payroll,50000,2026-12-10,true,true,15,0',
    ].join('\n');
    const billImport = importBillsFromCsv(billsCsv);
    expect(billImport.validRows).toHaveLength(1);
    expect(billImport.validRows[0]?.title).toBe('cmd|calc');
    // Also enforces payroll cannot be deferred on import
    expect(billImport.validRows[0]?.isDeferrable).toBe(false);

    const exportedBills = exportBillsToCsv([
      {
        id: 'B1',
        title: '@SUM(A1)',
        category: 'supplier',
        amount: 25000,
        dueDate: '2026-12-15',
        recurringMonthly: false,
        isDeferrable: true,
        maxDeferDays: 10,
        deferralFeePercent: 0,
      },
    ]);
    expect(exportedBills).toContain("'@SUM(A1)");
  });

  it('recovers safely to null when localStorage JSON is corrupted or invalid', () => {
    expect(parseAndValidateLedgerJson('{bad json')).toBeNull();
    expect(parseAndValidateLedgerJson('{"business": {}}')).toBeNull();
  });
});
