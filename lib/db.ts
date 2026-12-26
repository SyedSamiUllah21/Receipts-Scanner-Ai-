// Demo storage: bills and claims live in this browser only (IndexedDB). Clearing site data removes them.
import { dupKey, fieldErrors, runChecks, today } from './checks';
import { TIME_ZONE } from './config';
import type { Bill, Claim, ClaimFields, Extraction, Status } from './types';

const wait = <T>(r: IDBRequest<T>) =>
  new Promise<T>((done, failed) => { r.onsuccess = () => done(r.result); r.onerror = () => failed(r.error); });

let opening: Promise<IDBDatabase> | undefined;
function open() {
  opening ??= (() => {
    const r = indexedDB.open('petty-cash', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('bills', { keyPath: 'id' });
      r.result.createObjectStore('claims', { keyPath: 'id' });
    };
    return wait(r);
  })();
  return opening;
}

/** Runs one all-or-nothing change, so two tabs cannot take the same claim number. */
async function change<T>(run: (bills: IDBObjectStore, claims: IDBObjectStore) => Promise<T>): Promise<T> {
  const tx = (await open()).transaction(['bills', 'claims'], 'readwrite');
  const finished = new Promise<void>((done, failed) => { tx.oncomplete = () => done(); tx.onerror = tx.onabort = () => failed(tx.error ?? new Error('Not saved')); });
  finished.catch(() => {}); // reported below, or replaced by the error from run()
  try {
    const result = await run(tx.objectStore('bills'), tx.objectStore('claims'));
    await finished;
    return result;
  } catch (e) {
    try { tx.abort(); } catch { /* already finished */ }
    throw e;
  }
}

const get = async <T>(store: 'bills' | 'claims', id: string): Promise<T | undefined> =>
  wait((await open()).transaction(store).objectStore(store).get(id));

export const getBill = (id: string) => get<Bill>('bills', id);
export const getClaim = (id: string) => get<Claim>('claims', id);

export async function listClaims(): Promise<Claim[]> {
  const all: Claim[] = await wait((await open()).transaction('claims').objectStore('claims').getAll());
  return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function addBill(file: File): Promise<Bill> {
  const bytes = await file.arrayBuffer();
  // crypto.subtle only exists on https and localhost.
  const hash = globalThis.crypto?.subtle
    ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')
    : `${file.name}:${file.size}`;
  const bill: Bill = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    name: file.name, mime: file.type, hash, blob: new Blob([bytes], { type: file.type }), extraction: null, created_at: new Date().toISOString(),
  };
  await change((bills) => wait(bills.put(bill)));
  return bill;
}

export const setExtraction = (id: string, extraction: Extraction) =>
  change(async (bills) => {
    const bill: Bill | undefined = await wait(bills.get(id));
    if (bill) await wait(bills.put({ ...bill, extraction }));
  });

const duplicateIn = (claims: Claim[], hash: string, key: string | null, exceptId?: string) =>
  claims.find((c) => c.id !== exceptId && c.status !== 'rejected' && (c.bill_hash === hash || (key && c.dup_key === key)))?.id ?? null;

export async function findDuplicate(bill: Bill, x: Extraction, exceptId?: string) {
  return duplicateIn(await listClaims(), bill.hash, dupKey(x.vendor ?? '', x.invoice_no ?? ''), exceptId);
}

/** Saves a new claim, or re-submits one that Operations returned. Resolves to its reference number. */
export async function submitClaim(raw: ClaimFields, billId: string, returnedId?: string): Promise<string> {
  const fields = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as ClaimFields;
  fields.title ||= fields.vendor;
  const now = today(TIME_ZONE);
  const problem = Object.values(fieldErrors(fields, now))[0];
  if (problem) throw new Error(problem);

  return change(async (bills, claims) => {
    const bill: Bill | undefined = await wait(bills.get(billId));
    if (!bill) throw new Error('The bill has not uploaded. Go back to step 1 and retry the upload.');
    const all: Claim[] = await wait(claims.getAll());
    const old = returnedId ? all.find((c) => c.id === returnedId) : undefined;
    if (returnedId && old?.status !== 'returned') throw new Error('Only returned claims can be changed.');

    const key = dupKey(fields.vendor, fields.invoice_no);
    const checks = runChecks(fields, bill.extraction, now);
    const duplicate = duplicateIn(all, bill.hash, key, returnedId);
    if (duplicate) checks.unshift({ id: 'duplicate', level: 'warn', text: `This bill looks like claim ${duplicate}` });

    const prefix = `PC-${now.slice(0, 7).replace('-', '')}-`;
    const last = Math.max(0, ...all.filter((c) => c.id.startsWith(prefix)).map((c) => Number(c.id.slice(prefix.length))));
    const at = new Date().toISOString();
    const claim: Claim = {
      ...fields, id: old?.id ?? prefix + String(last + 1).padStart(4, '0'),
      bill_id: bill.id, bill_mime: bill.mime, bill_hash: bill.hash, dup_key: key, checks,
      status: 'pending', review_note: null, created_at: old?.created_at ?? at,
      history: [...(old?.history ?? []), { at, action: old ? 'Re-submitted' : 'Submitted' }],
    };
    await wait(claims.put(claim));
    return claim.id;
  });
}

const ACTION = { approved: 'Approved', returned: 'Returned', rejected: 'Rejected' };

export async function reviewClaim(id: string, status: Exclude<Status, 'pending'>, rawNote: string) {
  const note = rawNote.trim();
  if (status !== 'approved' && !note) throw new Error('Add a note so the claimant knows what to fix.');
  await change(async (_bills, claims) => {
    const claim: Claim | undefined = await wait(claims.get(id));
    if (claim?.status !== 'pending') throw new Error('This claim has already been reviewed.');
    await wait(claims.put({
      ...claim, status, review_note: note || null,
      history: [...claim.history, { at: new Date().toISOString(), action: ACTION[status], ...(note && { note }) }],
    }));
  });
}
