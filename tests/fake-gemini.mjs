// Stands in for Gemini so the app can be tested without an API key or cost.
// Always answers with the QuickMart sample bill. Usage: node tests/fake-gemini.mjs
import http from 'node:http';

const item = (description, total) => ({ description, qty: 1, unit_price: total, total });
const answer = {
  vendor: 'QuickMart', title: 'Drinks and snacks', bill_date: '2026-12-19', invoice_no: 'QM017-261219-1724', currency: null,
  subtotal: 400, discount: null, vat_amount: 20, total: 420, vendor_trn: null, billed_to: null, is_tax_invoice: false,
  payment_method: 'Cash', vehicle_no: null, generator_no: null, job_no: null, category: 'Meals & refreshments',
  description: 'Water, chips and a soft drink.',
  raw_text: 'QuickMart\nStore No: 017\nTotal: 420.00',
  items: [item('Water Bottle 1L', 150), item('Chips Packet', 120), item('Soft Drink 500ml', 130)],
};

http.createServer((req, res) => {
  if (req.method !== 'POST') return res.end('Fake Gemini');
  let body = '';
  req.on('data', (d) => (body += d)).on('end', () => {
    const { model, store, input } = JSON.parse(body);
    console.log(req.method, req.url, { model, store, type: input[1].type, mime: input[1].mime_type, bytes: input[1].data.length });
    setTimeout(() => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(answer) }] }] }));
    }, 2500);
  });
}).listen(4010, '127.0.0.1', () => console.log('Fake Gemini on http://127.0.0.1:4010'));
