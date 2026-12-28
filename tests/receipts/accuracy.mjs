// Uploads every test receipt to a running app, and compares each field with the known answer.
// Uses real model calls, 1 or 2 for most photos, from a free limit of 50 a day. Reads start 4.6 seconds apart.
// Usage: node tests/receipts/accuracy.mjs [url] [runs] [id,id]
import fs from 'node:fs';
import path from 'node:path';
import { billAddsUp, doubts, today } from '../../lib/checks.ts';
import { cases } from './cases.mjs';

const [url = 'http://localhost:3000', runs = '1', only] = process.argv.slice(2);
const plain = (v) => String(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const same = (key, want, got) => {
  if (Array.isArray(want)) return want.some((w) => same(key, w, got));
  if (want == null || want === false) return got == null || got === false;
  if (got == null) return false;
  if (typeof want === 'number') return Math.abs(want - got) < 0.005;
  if (typeof want === 'boolean') return want === got;
  return plain(want) === plain(got);
};
const jobs = cases.filter((c) => !only || only.split(',').some((o) => c.id.startsWith(o))).flatMap((c) => Array.from({ length: Number(runs) }, (_, run) => ({ c, run })));
const score = {};
const results = [];

async function test({ c, run }) {
  const wrong = [];
  const file = path.join(import.meta.dirname, 'out', `${c.id}.${c.pdf ? 'pdf' : 'png'}`);
  const form = new FormData();
  form.set('bill', new File([fs.readFileSync(file)], path.basename(file)));
  const start = Date.now();
  const res = await (await fetch(`${url}/api/read`, { method: 'POST', body: form })).json();
  const ms = Date.now() - start;
  if (!res.extraction) return results.push({ c, run, ms, failed: res.error, wrong });
  const x = res.extraction;
  const mark = (key, ok, want, got) => {
    (score[key] ??= [0, 0])[1]++;
    if (ok) score[key][0]++; else wrong.push(`${key}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  for (const [key, want] of Object.entries(c.truth)) mark(key, same(key, want, x[key]), want, x[key]);
  if (c.cat) mark('category', c.cat.includes(x.category), c.cat, x.category);
  if (c.table) mark('item table', JSON.stringify(c.table) === JSON.stringify(x.item_table), c.table, x.item_table);
  mark('bill type', x.is_handwritten === /^(04|21|30)-/.test(c.id) && (x.is_handwritten || !x.handwriting), 'handwritten or printed', x.is_handwritten);
  if (c.items) mark('line items', x.items.length === c.items, c.items, x.items.length);
  if (c.id !== '19-not-a-bill') mark('total check', billAddsUp(x) === null || billAddsUp(x) === (c.addsUp ?? true), c.addsUp ?? true, billAddsUp(x));

  const flagged = doubts(x, today('Asia/Dubai')).filter((k) => !(k === 'bill_date' && c.old)); // an old date is always flagged
  const misread = flagged.filter((k) => !same(k, c.truth[k], x[k]));
  mark('false alarms', flagged.length === misread.length, 'none', flagged);

  results.push({ c, run, ms, wrong });
}
await Promise.all(jobs.map(async (job, i) => {
  await new Promise((r) => setTimeout(r, i * 4600));
  await test(job);
}));

results.sort((a, b) => a.c.id.localeCompare(b.c.id) || a.run - b.run);
for (const r of results) console.log(r.failed ? 'FAIL' : r.wrong.length ? 'WRONG' : 'ok   ', r.c.id, `${(r.ms / 1000).toFixed(1)}s`, r.failed ?? r.wrong.join(' | '));
const sum = Object.values(score).reduce((a, [g, n]) => [a[0] + g, a[1] + n], [0, 0]);
console.log('\nBy field:', Object.entries(score).map(([k, [g, n]]) => `${k} ${g}/${n}`).join(', '));
console.log(`Correct: ${sum[0]}/${sum[1]} (${((100 * sum[0]) / sum[1]).toFixed(1)}%), receipts not read: ${results.filter((r) => r.failed).length}`);
