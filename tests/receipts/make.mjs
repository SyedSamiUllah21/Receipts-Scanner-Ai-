// Draws the test receipts with headless Chrome. Usage: node tests/receipts/make.mjs
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { cases, page } from './cases.mjs';

const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const out = path.join(import.meta.dirname, 'out');
fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'receipts-'));
const queue = [...cases];
await Promise.all(Array.from({ length: 4 }, async (_, w) => {
  for (let c; (c = queue.shift()); ) {
    const html = path.join(tmp, `${c.id}.html`);
    fs.writeFileSync(html, page(c));
    const target = path.join(out, `${c.id}.${c.pdf ? 'pdf' : 'png'}`);
    const size = c.html.includes('a4') ? (c.items ? '900,1500' : '900,1000') : '760,860';
    await promisify(execFile)(chrome, ['--headless', '--disable-gpu', `--user-data-dir=${path.join(tmp, `p${w}`)}`, '--hide-scrollbars', '--force-device-scale-factor=1.5', `--window-size=${size}`,
      ...(c.pdf ? ['--no-pdf-header-footer', `--print-to-pdf=${target}`] : [`--screenshot=${target}`]), pathToFileURL(html).href]);
  }
}));
fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(fs.readdirSync(out).length, 'receipts in', out);
