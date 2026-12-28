'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { doubts, fieldErrors, runChecks } from '@/lib/checks';
import { ACCOUNTS, CATEGORIES, COMPANIES, CURRENCIES } from '@/lib/config';
import { addBill as saveBill, findDuplicate, setExtraction as saveExtraction, submitClaim } from '@/lib/db';
import type { Bill, Claim, ClaimFields, Extraction } from '@/lib/types';
import { BillText } from './BillText';
import { CashTin } from './CashTin';
import { Checks } from './Checks';
import { DateInput } from './DateInput';
import { Facts } from './Facts';
import { Icon } from './icons';
import { ItemTable } from './ItemTable';
import { ScanBill, type BillView, type Phase } from './ScanBill';
import { send } from './send';
import { Voucher } from './Voucher';

const STEPS = ['Bill', 'Account', 'Company', 'Details', 'Submit'];
const MB = 1024 * 1024;
const EMPTY: ClaimFields = {
  account: '', company: '', title: '', vendor: '', bill_date: '', invoice_no: '', currency: 'AED', total: null, vat_amount: null,
  vendor_trn: '', vehicle_no: '', generator_no: '', job_no: '', category: '', description: '',
  doc_type: '', billed_to: '', vendor_phone: '', vendor_address: '', advance: null, balance: null, handwriting: '', item_table: null,
};
type Key = keyof ClaimFields;
type Money = 'total' | 'vat_amount' | 'advance' | 'balance';
/** Every receipt should give these. If one is missing, say so instead of leaving a blank box. */
const FROM_BILL: Key[] = ['vendor', 'bill_date', 'invoice_no', 'total', 'vat_amount', 'vendor_trn'];
/** These describe the bill itself, so a new bill always replaces them. */
const BILL_ONLY: Key[] = [...FROM_BILL, 'doc_type', 'billed_to', 'vendor_phone', 'vendor_address', 'advance', 'balance', 'handwriting', 'item_table'];

/** Phone photos can be over 10 MB. Shrink them so uploads are quick and stay under hosting limits. */
async function prepare(file: File): Promise<File> {
  if (file.type === 'application/pdf') {
    if (file.size > 4 * MB) throw new Error('PDF is larger than 4 MB.');
    return file;
  }
  if (!file.type.startsWith('image/')) throw new Error('Please choose a photo or a PDF.');
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This photo format cannot be opened here. Use a JPG or PNG.');
  }
  const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.95));
  if (!blob) throw new Error('Could not read the file.');
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

export function ClaimFlow({ today, returned }: { today: string; returned: { claim: Claim; bill: Bill; billUrl: string } | null }) {
  const claim = returned?.claim ?? null;
  const savedReading = returned?.bill.extraction ?? null;
  const [step, setStep] = useState(claim ? 4 : 1);
  const [direction, setDirection] = useState(1);
  const [fields, setFields] = useState<ClaimFields>(() =>
    claim ? (Object.fromEntries(Object.keys(EMPTY).map((k) => [k, claim[k as Key] ?? EMPTY[k as Key]])) as ClaimFields)
      : { ...EMPTY, company: COMPANIES.length === 1 ? COMPANIES[0] : '' });
  const [auto, setAuto] = useState<Set<Key>>(new Set());
  const [phase, setPhase] = useState<Phase>(claim ? (savedReading ? 'read' : 'manual') : 'idle');
  const [saved, setSaved] = useState<Bill | null>(returned?.bill ?? null);
  const [bill, setBill] = useState<BillView | null>(returned ? { url: returned.billUrl, pdf: returned.claim.bill_mime === 'application/pdf', name: 'Existing bill' } : null);
  const [extraction, setExtraction] = useState<Extraction | null>(savedReading);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [billError, setBillError] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneId, setDoneId] = useState<string | null>(null);
  const touched = useRef<Set<Key>>(new Set(claim ? (Object.keys(EMPTY) as Key[]) : []));
  const lastFile = useRef<File | null>(null);
  const run = useRef(0); // ignores answers for a bill that has since been replaced
  const heading = useRef<HTMLDivElement>(null);

  const errors = useMemo(() => fieldErrors(fields, today), [fields, today]);
  const checks = useMemo(() => {
    const list = runChecks(fields, extraction, today);
    if (duplicate) list.unshift({ id: 'duplicate', level: 'warn', text: `This bill looks like claim ${duplicate}` });
    return list;
  }, [fields, extraction, today, duplicate]);
  const billReady = !!saved && phase !== 'uploading' && phase !== 'upload_failed';
  const valid = [billReady, !!fields.account, !!fields.company, Object.keys(errors).length === 0];
  const reachable = 1 + (valid.indexOf(false) === -1 ? 4 : valid.indexOf(false));

  useEffect(() => {
    const url = bill?.url;
    return () => { if (url && url !== returned?.billUrl) URL.revokeObjectURL(url); };
  }, [bill?.url, returned?.billUrl]);

  function go(to: number) {
    setDirection(to > step ? 1 : -1);
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => heading.current?.focus({ preventScroll: true }), 60);
  }

  function set<K extends Key>(key: K, value: ClaimFields[K]) {
    touched.current.add(key);
    setAuto((a) => { const next = new Set(a); next.delete(key); return next; });
    setFields((f) => ({ ...f, [key]: value }));
  }

  function applyReading(x: Extraction) {
    const read: Partial<ClaimFields> = {
      vendor: x.vendor ?? '', title: x.title ?? '', bill_date: x.bill_date ?? '', invoice_no: x.invoice_no ?? '',
      currency: x.currency && CURRENCIES.includes(x.currency) ? x.currency : undefined, total: x.total, vat_amount: x.vat_amount,
      vendor_trn: x.vendor_trn ?? '', vehicle_no: x.vehicle_no ?? '', generator_no: x.generator_no ?? '', job_no: x.job_no ?? '',
      category: x.category ?? '', description: x.description ?? '',
      doc_type: x.doc_type ?? '', billed_to: x.billed_to ?? '', vendor_phone: x.vendor_phone ?? '', vendor_address: x.vendor_address ?? '',
      advance: x.advance, balance: x.balance, handwriting: x.handwriting ?? '', item_table: x.item_table,
    };
    const filled = (Object.keys(read) as Key[]).filter((k) => read[k] != null && read[k] !== '' && !touched.current.has(k));
    setFields((f) => ({ ...f, ...Object.fromEntries(filled.map((k) => [k, read[k]])) }));
    setAuto(new Set(filled));
  }

  async function read(file: Bill, mine: number) {
    setPhase('reading');
    setBillError('');
    const form = new FormData();
    form.set('bill', new File([file.blob], file.name, { type: file.mime }));
    const r = await send<{ extraction: Extraction }>('/api/read', 'POST', form);
    if (mine !== run.current) return;
    if (!r.data) { setBillError(r.error); setPhase('manual'); return; }
    const x = r.data.extraction;
    let same: string | null;
    try {
      await saveExtraction(file.id, x);
      same = await findDuplicate(file, x, claim?.id);
    } catch {
      if (mine === run.current) { setBillError('This browser could not save the reading. Try again.'); setPhase('manual'); }
      return;
    }
    if (mine !== run.current) return;
    setExtraction(x);
    setDuplicate(same);
    applyReading(x);
    setPhase('read');
  }

  async function addBill(original: File) {
    const mine = ++run.current;
    lastFile.current = original;
    setBillError(''); setSaved(null); setExtraction(null); setDuplicate(null);
    // Values from the previous bill must not survive into this one, even if someone corrected them by hand.
    setFields((f) => ({ ...f, ...Object.fromEntries([...auto, ...BILL_ONLY].map((k) => [k, EMPTY[k]])) }));
    if (claim) touched.current = new Set();
    BILL_ONLY.forEach((k) => touched.current.delete(k));
    setAuto(new Set());
    setBill({ url: URL.createObjectURL(original), pdf: original.type === 'application/pdf', name: original.name });
    setPhase('uploading');
    try {
      const file = await saveBill(await prepare(original));
      if (mine !== run.current) return;
      setSaved(file);
      await read(file, mine);
    } catch (e) {
      if (mine !== run.current) return;
      setBillError(e instanceof Error ? e.message : 'Could not read the file.');
      setPhase('upload_failed');
    }
  }

  async function submit() {
    setSubmitting(true);
    setSubmitError('');
    try {
      setDoneId(await submitClaim(fields, saved!.id, claim?.id));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setSubmitError(e instanceof Error && e.message ? e.message : 'The claim could not be saved. Please try again.');
    }
    setSubmitting(false);
  }

  function restart() {
    if (claim) { window.location.href = '/'; return; }
    run.current++;
    touched.current = new Set();
    setFields({ ...EMPTY, account: fields.account, company: fields.company });
    setAuto(new Set()); setPhase('idle'); setBill(null); setSaved(null); setExtraction(null); setDuplicate(null);
    setBillError(''); setShowErrors(false); setDoneId(null); setDirection(-1); setStep(1);
  }

  const unsure: Key[] = extraction ? doubts(extraction, today) : [];
  if (checks.some((c) => c.id === 'name' && c.level === 'warn')) unsure.push('billed_to'); // not our company, or a misread name
  const control = (key: Key) => ({
    id: key,
    'aria-invalid': showErrors && !!errors[key],
    'aria-describedby': showErrors && errors[key] ? `${key}-err` : undefined,
  });
  const field = (key: Key, label: string, input: React.ReactNode, wide = false) => (
    <div className={`field ${wide ? 'wide' : ''} ${auto.has(key) ? 'auto' : ''}`}>
      <label htmlFor={key}>{label}{auto.has(key) ? (unsure.includes(key) ? <em className="miss">Please check</em> : <em>Auto</em>) : extraction && FROM_BILL.includes(key) && !fields[key] && fields[key] !== 0 && <em className="miss">Not found on bill</em>}</label>
      {input}
      {showErrors && errors[key] && <small className="err" id={`${key}-err`}>{errors[key]}</small>}
    </div>
  );
  const textInput = (key: Exclude<Key, Money | 'item_table'>, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input {...control(key)} value={fields[key]} onChange={(e) => set(key, e.target.value)} {...props} />
  );
  /** Some bills have these and others do not. Without a reading, every box is offered. */
  const onBill = (key: 'advance' | 'balance' | 'handwriting') => !extraction || (extraction[key] ?? '') !== '' || (fields[key] ?? '') !== '';
  const numberInput = (key: Money) => (
    <input {...control(key)} type="number" inputMode="decimal" min="0" step="0.01" value={fields[key] ?? ''} onChange={(e) => set(key, e.target.value === '' ? null : Number(e.target.value))} />
  );
  const footer = (next: { label: string; onClick: () => void; disabled?: boolean }) => (
    <div className="foot">
      {step > 1 ? <button className="btn" onClick={() => go(step - 1)} disabled={submitting}><Icon name="back" /> Back</button> : <span />}
      <button className="btn primary" onClick={next.onClick} disabled={next.disabled}>{next.label} <Icon name="next" /></button>
    </div>
  );
  const options = (key: 'account' | 'company', list: { name: string; hint?: string; mark: React.ReactNode }[]) => (
    <div className="options" role="radiogroup" aria-label={key === 'account' ? 'Payment account' : 'Company'}>
      {list.map((o, i) => (
        <motion.label key={o.name} className={`option ${fields[key] === o.name ? 'on' : ''}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }}>
          <input type="radio" name={key} checked={fields[key] === o.name} onChange={() => set(key, o.name)} />
          <span className="mark">{o.mark}</span>
          <span><b>{o.name}</b>{o.hint && <small>{o.hint}</small>}</span>
          {fields[key] === o.name && <motion.i className="tick" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}><Icon name="check" size={15} /></motion.i>}
        </motion.label>
      ))}
    </div>
  );

  return (
    <div className="flow">
      <div>
        <ol className="steps" aria-label="Progress">
          {STEPS.map((name, i) => {
            const n = i + 1;
            const state = doneId || n < step ? 'done' : n === step ? 'now' : '';
            return (
              <li key={name} className={state}>
                <button onClick={() => go(n)} disabled={!!doneId || submitting || n === step || n > reachable} aria-current={n === step ? 'step' : undefined}>
                  <span className="dot">{state === 'done' ? <Icon name="check" size={16} /> : n}</span>{name}
                </button>
              </li>
            );
          })}
          <motion.i className="rail" initial={false} animate={{ scaleX: doneId ? 1 : (step - 1) / 4 }} transition={{ type: 'spring', stiffness: 140, damping: 22 }} />
        </ol>

        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.section
            key={doneId ? 'done' : step} className="card" ref={heading} tabIndex={-1} custom={direction}
            variants={{ from: (d: number) => ({ opacity: 0, x: d * 36 }), here: { opacity: 1, x: 0 }, to: (d: number) => ({ opacity: 0, x: d * -36 }) }}
            initial="from" animate="here" exit="to" transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {doneId ? (
              <div className="finish">
                <CashTin />
                <h1>{claim ? 'Claim re-submitted' : 'Claim submitted'}</h1>
                <p className="lead">Reference <b className="ref">{doneId}</b>. Operations can now verify it. Track its status under Claims.</p>
                <div className="pick">
                  <button className="btn primary" onClick={restart}>Submit another bill</button>
                  <Link className="btn" href="/claims">View claims</Link>
                </div>
              </div>
            ) : step === 1 ? (
              <>
                <h1>Capture your bill</h1>
                <p className="lead">Take a clear photo of the whole bill, or upload one. We’ll read the details for you. You can also attach a PDF, but you fill in its details yourself.</p>
                <ScanBill phase={phase} bill={bill} extraction={extraction} error={billError} onFile={addBill}
                  onRetry={() => (saved ? read(saved, run.current) : lastFile.current && addBill(lastFile.current))} />
                {duplicate && <p className="note warn">This bill looks like claim {duplicate}. Check before you submit it again.</p>}
                {footer({ label: phase === 'reading' ? 'Next, keep reading' : 'Next', onClick: () => go(2), disabled: !billReady })}
              </>
            ) : step === 2 ? (
              <>
                <h1>How was it paid?</h1>
                <p className="lead">Choose the payment account used for this bill.</p>
                {options('account', ACCOUNTS.map((a) => ({ name: a.name, hint: a.hint, mark: <Icon name={a.icon} size={26} /> })))}
                {footer({ label: 'Next', onClick: () => go(3), disabled: !fields.account })}
              </>
            ) : step === 3 ? (
              <>
                <h1>Which company is this for?</h1>
                <p className="lead">The expense will be booked to this company.</p>
                {options('company', COMPANIES.map((name) => ({ name, mark: name.split(' ').map((w) => w[0]).join('').slice(0, 2) })))}
                {footer({ label: 'Next', onClick: () => go(4), disabled: !fields.company })}
              </>
            ) : step === 4 ? (
              <>
                <h1>Check the bill details</h1>
                <p className="lead">
                  {phase === 'reading' ? 'Still reading your bill. Details will appear here.' : auto.size ? 'Fields marked Auto were read from your bill. Please check and correct them.' : 'Enter the details from your bill.'}
                  {bill && <> <a href={bill.url} target="_blank" rel="noreferrer">Open the bill</a></>}
                </p>
                {claim?.review_note && <p className="note warn"><b>Operations asked:</b> {claim.review_note}</p>}
                <div className="grid">
                  {field('vendor', 'Vendor / shop name *', textInput('vendor', { maxLength: 160 }), true)}
                  {field('bill_date', 'Bill date *', <DateInput {...control('bill_date')} value={fields.bill_date} max={today} onChange={(iso) => set('bill_date', iso)} />)}
                  {field('invoice_no', 'Invoice / receipt no.', textInput('invoice_no', { maxLength: 80 }))}
                  {field('total', 'Total amount (incl. VAT) *', (
                    <div className="joined">
                      <select aria-label="Currency" value={fields.currency} onChange={(e) => set('currency', e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
                      {numberInput('total')}
                    </div>
                  ))}
                  {field('vat_amount', 'VAT amount', numberInput('vat_amount'))}
                  {field('vendor_trn', 'Vendor TRN', textInput('vendor_trn', { inputMode: 'numeric', maxLength: 15, placeholder: '15 digits' }))}
                  {field('category', 'Category *', (
                    <select {...control('category')} value={fields.category} onChange={(e) => set('category', e.target.value)}>
                      <option value="">Choose category…</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  ))}
                  {field('description', 'Description *', (
                    <>
                      {fields.item_table && <ItemTable table={fields.item_table} onChange={(t) => set('item_table', t)} />}
                      <textarea {...control('description')} rows={fields.item_table ? 2 : 3} maxLength={1000} placeholder="e.g. Diesel for generator at Site 4, JAFZA" value={fields.description} onChange={(e) => set('description', e.target.value)} />
                    </>
                  ), true)}
                </div>
                <h2 className="more">Also on the bill</h2>
                <div className="grid">
                  {field('doc_type', 'Bill type', textInput('doc_type', { maxLength: 60, placeholder: 'e.g. Tax Invoice, Quotation' }))}
                  {field('billed_to', 'Made out to', textInput('billed_to', { maxLength: 160 }))}
                  {field('vendor_phone', 'Vendor phone', textInput('vendor_phone', { maxLength: 160 }))}
                  {field('vendor_address', 'Vendor address', textInput('vendor_address', { maxLength: 300 }))}
                  {onBill('advance') && field('advance', 'Advance paid', numberInput('advance'))}
                  {onBill('balance') && field('balance', 'Balance due', numberInput('balance'))}
                  {onBill('handwriting') && field('handwriting', 'Handwriting on the bill', <textarea {...control('handwriting')} dir="auto" rows={6} maxLength={2000} value={fields.handwriting} onChange={(e) => set('handwriting', e.target.value)} />, true)}
                </div>
                <h2 className="more">If it applies</h2>
                <div className="grid">
                  {field('vehicle_no', 'Vehicle no.', textInput('vehicle_no', { maxLength: 40, placeholder: 'e.g. AD 12345' }))}
                  {field('generator_no', 'Generator / equipment no.', textInput('generator_no', { maxLength: 60 }))}
                  {field('job_no', 'Job / LPO no.', textInput('job_no', { maxLength: 60 }))}
                  {field('title', 'Expense title', textInput('title', { maxLength: 120, placeholder: 'Vendor name is used if empty' }))}
                </div>
                {!fields.item_table && !!extraction?.items.length && (
                  <details className="items">
                    <summary>Items on the bill ({extraction.items.length})</summary>
                    <div className="scroll"><table>
                      <thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead>
                      <tbody>{extraction.items.map((it, i) => <tr key={i}><td>{it.description}</td><td>{it.qty ?? '–'}</td><td>{it.unit_price?.toFixed(2) ?? '–'}</td><td>{it.total?.toFixed(2) ?? '–'}</td></tr>)}</tbody>
                    </table></div>
                  </details>
                )}
                {extraction?.raw_text && <BillText text={extraction.raw_text} />}
                {phase !== 'reading' && <Checks checks={checks} />}
                {footer({
                  label: 'Review', disabled: phase === 'reading',
                  onClick: () => {
                    const first = Object.keys(errors)[0];
                    if (!first) return go(5);
                    setShowErrors(true);
                    document.getElementById(first)?.focus();
                  },
                })}
              </>
            ) : (
              <>
                <h1>Review and submit</h1>
                <p className="lead">This claim will be sent to the Operations team for verification.</p>
                <Facts claim={fields} showEmpty />
                <h2>Checks Operations will see</h2>
                <Checks checks={checks} />
                {submitError && <p className="note bad" role="alert">{submitError}</p>}
                {footer({ label: submitting ? 'Submitting…' : 'Submit to Operations', onClick: submit, disabled: submitting || reachable < 5 })}
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </div>
      <Voucher fields={fields} id={doneId ?? claim?.id ?? null} stamped={!!doneId} />
    </div>
  );
}
