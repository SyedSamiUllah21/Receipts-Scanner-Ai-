import type { Check, ClaimFields, Extraction, ItemTable } from './types';

export const money = (n: number, currency = 'AED') =>
  `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Arabic and Persian digits to 0-9, so numbers, dates and TRNs are not lost on Arabic bills. */
export const asciiDigits = (s: string) =>
  s.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 15)).replace(/\u066B/g, '.').replace(/\u066C/g, '');

const near = (a: number, b: number) => Math.abs(a - b) <= 0.05;
const plain = (s: string | null | undefined) =>
  (s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function dupKey(vendor: string, invoiceNo: string): string | null {
  return plain(vendor) && plain(invoiceNo) ? `${plain(vendor)}:${plain(invoiceNo)}` : null;
}

export function today(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Dates are kept as 2026-12-20 and shown day first, as on UAE bills: 20-12-2026. */
export const showDate = (iso: string | null | undefined) => (iso ?? '').split('-').reverse().join('-');

/** Reads a day-first date: 20-12-2026, 20/12/26 or 20122026. null if it is not a real date. */
export function parseDate(typed: string): string | null {
  const s = asciiDigits(typed).trim();
  const m = s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/) ?? s.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/);
  if (!m) return null;
  const iso = `${m[3].padStart(4, '20')}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isRealDate(iso) ? iso : null;
}

/** Gives every row one cell per column, and drops empty rows. null if there is no table. */
export function cleanTable(table: ItemTable): ItemTable | null {
  const width = Math.max(table.columns.length, ...table.rows.map((r) => r.length));
  const fit = (cells: string[]) => Array.from({ length: width }, (_, i) => asciiDigits(cells[i] ?? '').trim().slice(0, 200));
  const rows = table.rows.map(fit).filter((r) => r.some(Boolean));
  return table.columns.length > 1 && rows.length ? { columns: fit(table.columns), rows } : null;
}

/** Every detail of a claim with its label, in the order it is shown. */
export function claimFacts(f: ClaimFields): [string, string][] {
  const amount = (n: number | null | undefined) => (n == null ? '' : money(Number(n), f.currency));
  return [
    ['Title', f.title], ['Vendor', f.vendor], ['Bill type', f.doc_type], ['Bill date', showDate(f.bill_date)], ['Invoice no.', f.invoice_no],
    ['Total', amount(f.total)], ['VAT', amount(f.vat_amount)], ['Advance paid', amount(f.advance)], ['Balance due', amount(f.balance)],
    ['Vendor TRN', f.vendor_trn], ['Vendor phone', f.vendor_phone], ['Vendor address', f.vendor_address], ['Made out to', f.billed_to],
    ['Vehicle no.', f.vehicle_no], ['Generator no.', f.generator_no], ['Job / LPO no.', f.job_no],
    ['Category', f.category], ['Payment account', f.account], ['Company', f.company], ['Description', f.description], ['Handwriting on the bill', f.handwriting],
  ];
}

/** Problems that stop a claim from being submitted. */
export function fieldErrors(f: ClaimFields, todayIso: string): Partial<Record<keyof ClaimFields, string>> {
  const e: Partial<Record<keyof ClaimFields, string>> = {};
  if (!f.vendor.trim()) e.vendor = 'Enter the vendor / shop name.';
  if (!isRealDate(f.bill_date)) e.bill_date = 'Enter the bill date as DD-MM-YYYY.';
  else if (f.bill_date > todayIso) e.bill_date = 'Bill date cannot be in the future.';
  if (!f.total || f.total <= 0) e.total = 'Enter the total amount.';
  if (f.vat_amount != null && f.vat_amount < 0) e.vat_amount = 'VAT cannot be negative.';
  else if (f.vat_amount && f.total && f.vat_amount > f.total) e.vat_amount = 'VAT cannot be more than the total.';
  if (f.vendor_trn && !/^\d{15}$/.test(f.vendor_trn)) e.vendor_trn = 'TRN must be 15 digits.';
  if (!f.category) e.category = 'Choose a category.';
  if (!f.description.trim()) e.description = 'Enter a description.';
  return e;
}

/** Do the numbers printed on the bill add up to its total? null = not enough numbers to tell. */
export function billAddsUp(x: Extraction): boolean | null {
  if (x.total == null) return null;
  const vat = x.vat_amount ?? 0;
  const discount = x.discount ?? 0;
  const extra = x.other_charges ?? 0;
  const bases: number[] = [];
  if (x.subtotal != null) bases.push(x.subtotal);
  if (x.items.length && x.items.every((i) => i.total != null)) {
    bases.push(x.items.reduce((sum, i) => sum + i.total!, 0));
  }
  if (!bases.length) return null;
  // Every printed base must agree: a wrong line item should not hide behind a correct subtotal.
  // Prices may or may not already include VAT, the discount and extra charges.
  return bases.every((b) =>
    [0, vat].some((v) => [0, discount].some((d) => [0, extra].some((e) => near(b + v - d + e, x.total!)))),
  );
}

/** Is a the same as b with some digits dropped? */
const dropped = (a: string, b: string) => {
  let i = 0;
  for (const c of b) if (c === a[i]) i++;
  return i === a.length;
};

/** A TRN has 15 digits. If one lost or gained a digit, use the full text, but only a number that differs by just that: it may also hold the customer's TRN. */
export function repairTrn(trn: string | null, rawText: string | null | undefined): string | null {
  if (!trn || trn.length === 15 || trn.length < 13 || trn.length > 17) return trn;
  const found = new Set((asciiDigits(rawText ?? '').match(/(?<!\d)\d{15}(?!\d)/g) ?? []).filter((n) => dropped(trn, n) || dropped(n, trn)));
  return found.size === 1 ? [...found][0] : trn;
}

const DOUBTABLE = { bill_date: 'bill date', total: 'total', vat_amount: 'VAT amount', invoice_no: 'invoice number', vendor_trn: 'vendor TRN' } as const;
export type Doubt = keyof typeof DOUBTABLE;

const OLD_DAYS = 90;
const daysOld = (date: string, todayIso: string) => (Date.parse(todayIso) - Date.parse(date)) / 86_400_000;

/**
 * Gemini gives each value twice: as a field and inside the full text. Returns the fields where the two disagree.
 * An old date is also doubtful: a handwritten 26 is easily read as 20 or 25.
 */
export function doubts(x: Extraction, todayIso: string): Doubt[] {
  const oldDate: Doubt[] = x.bill_date && daysOld(x.bill_date, todayIso) > OLD_DAYS ? ['bill_date'] : [];
  if (!x.raw_text) return oldDate;
  const text = asciiDigits(x.raw_text);
  const letters = plain(text);
  // "84,00" is a decimal comma (common on Arabic bills); "1,250" is a thousands comma.
  const numbers = (text.match(/\d[\d,]*(\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,(\d{2})$/, '.$1').replace(/,/g, '')));
  return oldDate.concat((Object.keys(DOUBTABLE) as Doubt[]).filter((key) => {
    const v = x[key];
    if (v == null || key === 'bill_date') return false;
    if (key === 'vendor_trn' && String(v).length !== 15) return true;
    return typeof v === 'number' ? !numbers.some((n) => Math.abs(n - v) < 0.005) : !letters.includes(plain(v));
  }));
}

/** Things Operations should look at. They never block a claim. */
export function runChecks(f: ClaimFields, x: Extraction | null, todayIso: string): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, good: string, bad: string) =>
    out.push({ id, level: ok ? 'ok' : 'warn', text: ok ? good : bad });

  if (!x) {
    out.push({ id: 'manual', level: 'warn', text: 'Details were typed in by hand, not read from the bill' });
  } else {
    const adds = billAddsUp(x);
    if (adds == null) out.push({ id: 'math', level: 'warn', text: 'Not enough figures on the bill to check the total' });
    else add('math', adds, 'The figures on the bill add up to the total', 'The figures on the bill do not add up to the total');

    if (f.total != null && x.total != null) {
      add('total', near(f.total, x.total), 'Claimed amount matches the bill',
        `Claimed ${money(f.total, f.currency)}, but the bill reads ${money(x.total, x.currency ?? f.currency)}`);
    }
    const unsure = doubts(x, todayIso).filter((k) => f[k] === x[k]); // not needed once someone has corrected the value
    if (unsure.length) out.push({ id: 'doubt', level: 'warn', text: `Compare with the bill, the reading is unsure: ${unsure.map((k) => DOUBTABLE[k]).join(', ')}` });
    if (f.company) {
      const billed = plain(x.billed_to);
      const company = plain(f.company);
      add('name', billed.length > 3 && (billed.includes(company) || company.includes(billed)),
        `Bill is made out to ${f.company}`,
        x.billed_to ? `Bill is made out to "${x.billed_to}", not ${f.company}` : 'No company name on the bill');
    }
    add('tax', x.is_tax_invoice, 'Marked as a tax invoice', 'Not marked "Tax Invoice", so VAT may not be reclaimable');
    if (!x.currency) out.push({ id: 'currency', level: 'warn', text: `No currency on the bill. Confirm it is ${f.currency}` });
    else if (x.currency !== f.currency) out.push({ id: 'currency', level: 'warn', text: `Bill is in ${x.currency}, but the claim is in ${f.currency}` });
  }
  const missing = [!f.invoice_no.trim() && 'invoice number', f.vat_amount == null && 'VAT amount', !f.vendor_trn && 'vendor TRN'].filter(Boolean);
  if (missing.length) out.push({ id: 'missing', level: 'warn', text: `Not given: ${missing.join(', ')}` });
  if (isRealDate(f.bill_date)) {
    const days = daysOld(f.bill_date, todayIso);
    if (days > OLD_DAYS) out.push({ id: 'old', level: 'warn', text: `Bill is ${Math.round(days)} days old` });
  }
  return out;
}
