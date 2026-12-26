import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asciiDigits, billAddsUp, claimFacts, cleanTable, doubts, dupKey, fieldErrors, isRealDate, parseDate, repairTrn, runChecks, showDate } from '../lib/checks.ts';
import type { ClaimFields, Extraction } from '../lib/types.ts';

const bill: Extraction = {
  vendor: 'QuickMart', title: 'Refreshments', bill_date: '2026-12-19', invoice_no: 'QM017-261219-1724', currency: null,
  subtotal: 400, discount: null, vat_amount: 20, total: 420, vendor_trn: null, billed_to: null, is_tax_invoice: false,
  payment_method: 'Cash', vehicle_no: null, generator_no: null, job_no: null, category: 'Meals & refreshments', description: 'Drinks',
  items: [150, 120, 130].map((total) => ({ description: 'x', qty: 1, unit_price: total, total })),
};
const claim: ClaimFields = {
  account: 'Petty Cash', company: 'Noble Equipment', title: 'Refreshments', vendor: 'QuickMart', bill_date: '2026-12-19',
  invoice_no: 'QM017', currency: 'AED', total: 420, vat_amount: 20, vendor_trn: '123456789012345', vehicle_no: '', generator_no: '', job_no: '',
  category: 'Other', description: 'Drinks',
  doc_type: '', billed_to: '', vendor_phone: '', vendor_address: '', advance: null, balance: null, handwriting: '', item_table: null,
};
const warnings = (c: ClaimFields, x: Extraction | null) => runChecks(c, x, '2026-12-25').filter((k) => k.level === 'warn').map((k) => k.id);

test('totals: catches misreads, accepts VAT-inclusive prices and discounts', () => {
  assert.equal(billAddsUp(bill), true);
  assert.equal(billAddsUp({ ...bill, total: 420000 }), false);
  assert.equal(billAddsUp({ ...bill, items: [{ description: 'x', qty: 1, unit_price: 500, total: 500 }] }), false); // items disagree
  assert.equal(billAddsUp({ ...bill, items: [], subtotal: 420 }), true);
  assert.equal(billAddsUp({ ...bill, discount: 20, total: 400 }), true);
  assert.equal(billAddsUp({ ...bill, other_charges: 40, total: 460 }), true);
  assert.equal(billAddsUp({ ...bill, other_charges: 40, total: 470 }), false);
  assert.equal(billAddsUp({ ...bill, items: [], subtotal: null }), null);
});

test('checks flag a missing name and currency, a changed amount and an old bill', () => {
  assert.deepEqual(warnings(claim, bill), ['name', 'tax', 'currency']);
  assert.deepEqual(warnings(claim, { ...bill, billed_to: 'NOBLE EQUIPMENT L.L.C', currency: 'AED', is_tax_invoice: true }), []);
  assert.ok(warnings({ ...claim, total: 750 }, bill).includes('total'));
  assert.ok(warnings({ ...claim, bill_date: '2026-01-01' }, bill).includes('old'));
  assert.deepEqual(warnings(claim, null), ['manual']);
  assert.deepEqual(warnings({ ...claim, vendor_trn: '', vat_amount: null }, null), ['manual', 'missing']);
});

test('submission rules', () => {
  assert.deepEqual(fieldErrors(claim, '2026-12-25'), {});
  const bad = fieldErrors({ ...claim, bill_date: '2026-12-26', total: 0, vendor_trn: '123', category: '' }, '2026-12-25');
  assert.deepEqual(Object.keys(bad).sort(), ['bill_date', 'category', 'total', 'vendor_trn']);
  assert.equal(isRealDate('2026-02-30'), false);
});

test('duplicate key ignores spacing and case, and needs both parts', () => {
  assert.equal(dupKey('Quick Mart', 'qm-01'), dupKey('QUICKMART', 'QM 01'));
  assert.equal(dupKey('QuickMart', ''), null);
});

test('Arabic digits become ordinary digits', () => {
  assert.equal(asciiDigits('\u0661\u0662\u066C\u0663\u0664\u0665\u066B\u0666\u0667'), '12345.67');
  assert.equal(asciiDigits('\u06F4\u06F5 AB-9'), '45 AB-9');
});

test('a misread TRN is repaired only when the bill has one clear candidate', () => {
  assert.equal(repairTrn('10056789010003', 'TRN: 100567890100003'), '100567890100003');
  assert.equal(repairTrn('10056789010003', 'TRN 100567890100003 Customer 100999888700003'), '100567890100003');
  assert.equal(repairTrn('10056789010003', 'TRN 10056789010003 Customer 100999888700003'), '10056789010003'); // never the customer's
  assert.equal(repairTrn(null, 'Customer TRN 100999888700003'), null);
});

test('values that disagree with the full text are flagged', () => {
  const day = '2026-12-25';
  const raw_text = 'QuickMart\nSubtotal 400.00\nTax 20.00\nTotal: 1,420.00\nRef: #QM017-261219-1724';
  assert.deepEqual(doubts({ ...bill, raw_text, total: 1420 }, day), []);
  assert.deepEqual(doubts({ ...bill, raw_text, total: 1470, invoice_no: 'QM017-261219-1742' }, day), ['total', 'invoice_no']);
  assert.deepEqual(doubts({ ...bill, raw_text: 'QM017-261219-1724 \u0662\u0660,\u0660\u0660 \u0664\u0662\u0660,\u0660\u0660' }, day), []);
  assert.deepEqual(doubts({ ...bill, raw_text: 'QM017-261219-1724 20.00 420.00 TRN 10077655400003', vendor_trn: '10077655400003' }, day), ['vendor_trn']);
  assert.ok(warnings(claim, { ...bill, raw_text }).includes('doubt'));
  assert.ok(!warnings({ ...claim, total: 1420 }, { ...bill, raw_text }).includes('doubt'));
});

test('an old bill date is flagged until someone changes it', () => {
  const x = { ...bill, bill_date: '2020-12-15' };
  assert.deepEqual(doubts(x, '2026-12-26'), ['bill_date']);
  assert.deepEqual(doubts({ ...bill, bill_date: '2025-12-28' }, '2026-12-26'), ['bill_date']); // wrong by one year
  assert.deepEqual(doubts({ ...bill, bill_date: '2026-09-27' }, '2026-12-26'), []); // 90 days
  assert.deepEqual(doubts({ ...bill, bill_date: '2026-09-26' }, '2026-12-26'), ['bill_date']);
  assert.ok(warnings({ ...claim, bill_date: '2020-12-15' }, x).includes('doubt'));
  assert.ok(!warnings({ ...claim, bill_date: '2026-12-15' }, x).includes('doubt'));
});

test('dates are shown and typed day first', () => {
  assert.equal(showDate('2026-12-20'), '20-12-2026');
  assert.equal(showDate(''), '');
  assert.equal(showDate(null), '');
  for (const s of ['20-12-2026', '20/12/2026', '20.12.26', '20122026', '201226', ' 20-12-2026 ']) assert.equal(parseDate(s), '2026-12-20', s);
  assert.equal(parseDate('5-1-2026'), '2026-01-05');
  for (const s of ['', '20-12', '12-20-2026', '30-02-2026', '2026-12-20', '20-12-202']) assert.equal(parseDate(s), null, s);
});

test('claim details show a zero balance, and cope with claims saved before a field was added', () => {
  assert.equal(new Map(claimFacts({ ...claim, balance: 0 })).get('Balance due'), 'AED 0.00');
  const { advance, handwriting, ...old } = claim;
  assert.equal(new Map(claimFacts(old as ClaimFields)).get('Advance paid'), '');
});

test('item table: every row gets one cell per column, and no table means null', () => {
  assert.deepEqual(cleanTable({ columns: ['Item', 'Qty', 'Net'], rows: [['Filter', '٣'], ['', ' '], ['Oil', '1', '20.00', '0']] }), {
    columns: ['Item', 'Qty', 'Net', ''], rows: [['Filter', '3', '', ''], ['Oil', '1', '20.00', '0']],
  });
  assert.equal(cleanTable({ columns: [], rows: [] }), null);
  assert.equal(cleanTable({ columns: ['Item', 'Qty'], rows: [] }), null);
});
