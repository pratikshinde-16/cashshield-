import { describe, expect, it } from 'vitest';
import { createSampleBusinessState } from '../data/sampleBusiness.ts';
import { MAX_CSV_FILE_BYTES, MAX_CSV_ROWS } from '../engine/constants.ts';
import {
  exportBillsToCsv,
  exportInvoicesToCsv,
  importBillsFromCsv,
  importInvoicesFromCsv,
  parseAndValidateLedgerJson,
  sanitizeCsvCell,
  sanitizeDownloadFilename,
  sanitizeTextField,
  stripDangerousKeys,
  validateCsvFileMetadata,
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

  it('neutralizes whitespace-prefixed and tab-prefixed CSV formula injection on export and import', () => {
    expect(sanitizeCsvCell('  =CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(sanitizeCsvCell('\t+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('   @SUM(1,1)')).toBe('"\'@SUM(1,1)"');

    expect(sanitizeTextField('  =CMD|calc')).toBe('CMD|calc');
    expect(sanitizeTextField('\t+1+1')).toBe('1+1');
    expect(sanitizeTextField('@SUM(1,1)')).toBe('SUM(1,1)');
    expect(sanitizeTextField("'  =CMD|calc")).toBe('CMD|calc');

    const csv = [
      'id,title,category,amount,dueDate,recurringMonthly,isDeferrable,maxDeferDays,deferralFeePercent',
      'B1,"  =CMD|calc",supplier,15000,2026-12-12,false,true,10,0',
      'B2,"\t+1+1",supplier,15000,2026-12-12,false,true,10,0',
      'B3,"@SUM(1,1)",supplier,15000,2026-12-12,false,true,10,0',
    ].join('\n');
    const res = importBillsFromCsv(csv);
    expect(res.validRows).toHaveLength(3);
    expect(res.validRows[0]?.title).toBe('CMD|calc');
    expect(res.validRows[1]?.title).toBe('1+1');
    expect(res.validRows[2]?.title).toBe('SUM(1,1)');
  });

  it('enforces 120-char text field limit and download filename sanitization', () => {
    const longText = 'A'.repeat(250);
    expect(sanitizeTextField(longText)).toHaveLength(120);
    expect(sanitizeTextField(longText, 500)).toHaveLength(120);

    expect(sanitizeDownloadFilename('../../etc/passwd.csv')).toBe('passwd.csv');
    expect(sanitizeDownloadFilename('report<script>')).toBe('report_script_.csv');
    expect(sanitizeDownloadFilename('')).toBe('cashshield_export.csv');
  });

  it('rejects files > 2 MB, non-CSV extensions/MIME types, and CSVs exceeding 2,000 rows', () => {
    expect(
      validateCsvFileMetadata({
        name: 'invoices.csv',
        type: 'text/csv',
        size: MAX_CSV_FILE_BYTES + 1,
      })
    ).toContain('2 MB');
    expect(
      validateCsvFileMetadata({
        name: 'payload.exe',
        type: 'application/octet-stream',
        size: 1024,
      })
    ).toContain('.csv');
    expect(
      validateCsvFileMetadata({
        name: 'invoices.csv',
        type: 'application/javascript',
        size: 1024,
      })
    ).toContain('Unsupported CSV MIME');
    expect(
      validateCsvFileMetadata({
        name: 'invoices.csv',
        type: 'text/csv',
        size: 1024,
      })
    ).toBeNull();

    const oversizedText = 'id,buyerId,baseAmount,gstRatePercent,invoiceDate,dueDate\n' +
      'x'.repeat(MAX_CSV_FILE_BYTES + 100);
    expect(importInvoicesFromCsv(oversizedText).headerError).toContain('2 MB');

    const header = 'id,buyerId,baseAmount,gstRatePercent,totalAmount,invoiceDate,dueDate,status,earlyPayEligible';
    const dataRow = 'INV-1,b1,10000,18,11800,2026-12-01,2026-12-15,unpaid,true';
    const tooManyRowsCsv = [
      header,
      ...Array.from({ length: MAX_CSV_ROWS + 1 }, () => dataRow),
    ].join('\n');

    const invCap = importInvoicesFromCsv(tooManyRowsCsv);
    expect(invCap.validRows).toHaveLength(0);
    expect(invCap.headerError).toContain('2,000 rows');

    const billHeader = 'id,title,category,amount,dueDate';
    const billRow = 'B1,Supplier,supplier,5000,2026-12-15';
    const tooManyBillsCsv = [
      billHeader,
      ...Array.from({ length: MAX_CSV_ROWS + 1 }, () => billRow),
    ].join('\n');
    const billCap = importBillsFromCsv(tooManyBillsCsv);
    expect(billCap.validRows).toHaveLength(0);
    expect(billCap.headerError).toContain('2,000 rows');
  });

  it('strips prototype-pollution keys (__proto__, constructor, prototype) and recovers safely from corrupted JSON', () => {
    const maliciousParsed: unknown = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"hacked":true}},"prototype":{"x":1},"safe":"ok"}'
    );
    const cleaned = stripDangerousKeys(maliciousParsed) as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(cleaned, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned, 'prototype')).toBe(false);
    expect(cleaned.safe).toBe('ok');
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();

    const validBase = createSampleBusinessState('2026-12-07');
    const injectedLedgerJson = JSON.stringify(validBase).replace(
      '{',
      '{"__proto__":{"polluted":true},"constructor":{"x":1},'
    );
    const hydrated = parseAndValidateLedgerJson(injectedLedgerJson);
    expect(hydrated).not.toBeNull();
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();

    expect(parseAndValidateLedgerJson('{bad json')).toBeNull();
    expect(parseAndValidateLedgerJson('{"business": {}}')).toBeNull();
  });

  it('accepts uppercase .CSV with application/vnd.ms-excel and rejects header-only CSVs', () => {
    expect(
      validateCsvFileMetadata({
        name: 'EXPORT.CSV',
        type: 'application/vnd.ms-excel',
        size: 512,
      })
    ).toBeNull();

    expect(importInvoicesFromCsv('id,buyerId,baseAmount').headerError).toContain(
      'header row and at least one data row'
    );
    expect(importBillsFromCsv('id,title,category,amount,dueDate').headerError).toContain(
      'header row and at least one data row'
    );
  });
});
