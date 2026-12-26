'use client';

import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { money, showDate } from '@/lib/checks';
import { TIME_ZONE } from '@/lib/config';
import { getBill, listClaims, reviewClaim } from '@/lib/db';
import type { Claim, Status } from '@/lib/types';
import { Amount } from './Amount';
import { Checks } from './Checks';
import { Icon } from './icons';

const STATUS: Record<Status, string> = { pending: 'Pending verification', approved: 'Approved', returned: 'Returned', rejected: 'Rejected' };
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function totals(claims: Claim[]): [string, number][] {
  const sums = new Map<string, number>();
  for (const c of claims) sums.set(c.currency, (sums.get(c.currency) ?? 0) + Number(c.total));
  return sums.size ? [...sums].sort((a, b) => b[1] - a[1]) : [['AED', 0]];
}

function Review({ claim, onDone }: { claim: Claim; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function decide(status: Exclude<Status, 'pending'>) {
    setBusy(true);
    setError('');
    try {
      await reviewClaim(claim.id, status, note);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The review could not be saved.');
    }
    setBusy(false);
  }
  return (
    <div className="review">
      <label className="field"><span>Note to claimant (required to return or reject)</span>
        <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p className="note bad" role="alert">{error}</p>}
      <div className="pick">
        <button className="btn ok" disabled={busy} onClick={() => decide('approved')}>Approve</button>
        <button className="btn" disabled={busy} onClick={() => decide('returned')}>Return for changes</button>
        <button className="btn danger" disabled={busy} onClick={() => decide('rejected')}>Reject</button>
      </div>
    </div>
  );
}

function BillLink({ claim }: { claim: Claim }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let made: string | undefined;
    let live = true;
    getBill(claim.bill_id).then((b) => { if (live && b) setUrl((made = URL.createObjectURL(b.blob))); }, () => {});
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [claim.bill_id]);
  return (
    <a className="thumb" href={url} target="_blank" rel="noreferrer">
      {claim.bill_mime === 'application/pdf' ? <span className="pdf"><Icon name="bill" size={40} /></span> : url && <img src={url} alt={`Bill for ${claim.id}`} />}
      <span>Open bill</span>
    </a>
  );
}

export function ClaimsList({ ops = false }: { ops?: boolean }) {
  const [loaded, setLoaded] = useState<Claim[]>();
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try { setLoaded(await listClaims()); setLoadError(false); } catch { setLoadError(true); }
    setRefreshing(false);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const claims = loaded ?? [];
  const [filter, setFilter] = useState<Status | 'all'>(ops ? 'pending' : 'all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const matches = claims.filter((c) => !q || [c.id, c.title, c.vendor, c.invoice_no, c.vehicle_no, c.generator_no].some((v) => v.toLowerCase().includes(q)));
  const shown = matches.filter((c) => filter === 'all' || c.status === filter);
  const stats: [string, Claim[]][] = [
    ['Waiting for verification', claims.filter((c) => c.status === 'pending')],
    ['Approved', claims.filter((c) => c.status === 'approved')],
    ['Needs changes', claims.filter((c) => c.status === 'returned')],
  ];

  return (
    <div className="claims">
      <div className="title-row">
        <h1>{ops ? 'Operations' : 'Claims'}</h1>
        <button className="btn" onClick={refresh} disabled={refreshing}><span className={refreshing ? 'spin' : ''}><Icon name="refresh" /></span> Refresh</button>
      </div>

      <div className="stats">
        {stats.map(([label, list]) => (
          <div key={label}>
            <span>{label}</span>
            {totals(list).map(([cur, sum]) => <Amount key={cur} value={sum} currency={cur} />)}
            <small>{list.length} {list.length === 1 ? 'claim' : 'claims'}</small>
          </div>
        ))}
      </div>

      <div className="tools">
        <div className="tabs" role="group" aria-label="Filter by status">
          {(['all', 'pending', 'approved', 'returned', 'rejected'] as const).map((s) => (
            <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
              {filter === s && <motion.i layoutId="tab" className="tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <span>{s === 'all' ? 'All' : s === 'pending' ? 'Pending' : STATUS[s]} {matches.filter((c) => s === 'all' || c.status === s).length}</span>
            </button>
          ))}
        </div>
        <label className="search"><Icon name="search" size={18} /><input type="search" aria-label="Search claims" placeholder="Search vendor, vehicle, reference" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      </div>

      {loadError && <p className="note bad" role="alert">Claims cannot be opened. This browser may be blocking storage, for example in a private window.</p>}
      {loaded && !shown.length && (
        <div className="card none-yet">
          <Icon name="bill" size={40} />
          <h2>{claims.length ? 'No claims match' : 'No claims yet'}</h2>
          {claims.length ? <button className="btn" onClick={() => { setFilter('all'); setQuery(''); }}>Show all claims</button> : !ops && <Link className="btn primary" href="/">Submit the first bill</Link>}
        </div>
      )}

      <ul className="list">
        <AnimatePresence initial={false}>
          {shown.map((c) => {
            const warnings = c.checks.filter((k) => k.level === 'warn').length;
            const facts: [string, string][] = [
              ['Vendor', c.vendor], ['Bill date', showDate(c.bill_date)], ['Invoice no.', c.invoice_no], ['VAT', c.vat_amount != null ? money(Number(c.vat_amount), c.currency) : ''],
              ['Vendor TRN', c.vendor_trn], ['Vehicle no.', c.vehicle_no], ['Generator no.', c.generator_no], ['Job / LPO no.', c.job_no], ['Category', c.category],
              ['Paid from', c.account], ['Company', c.company], ['Description', c.description],
            ];
            return (
              <motion.li key={c.id} layout="position" className={`claim ${c.status}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }}>
                <button className="claim-head" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                  <span className="claim-main">
                    <b>{c.title}</b>
                    <small><span className="ref">{c.id}</span> {c.vendor}, {showDate(c.bill_date)}</small>
                  </span>
                  <span className="claim-side">
                    <b className="ref">{money(Number(c.total), c.currency)}</b>
                    <span className="badges">
                      {ops && warnings > 0 && <em className="badge warnings">{warnings} to check</em>}
                      <em className={`badge ${c.status}`}>{STATUS[c.status]}</em>
                    </span>
                  </span>
                  <motion.span className="chev" animate={{ rotate: open === c.id ? 180 : 0 }}><Icon name="down" /></motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {open === c.id && (
                    <motion.div className="claim-body" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.26, ease: 'easeOut' }}>
                      <div className="claim-in">
                        {c.status === 'returned' && !ops && (
                          <div className="note warn"><p><b>Operations asked:</b> {c.review_note}</p><Link className="btn primary" href={`/?fix=${c.id}`}>Fix and re-submit</Link></div>
                        )}
                        <div className="claim-cols">
                          <BillLink claim={c} />
                          <dl className="summary">{facts.filter(([, v]) => v).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
                        </div>
                        <Checks checks={c.checks} />
                        <ol className="history">
                          {c.history.map((h) => <li key={h.at}><b>{h.action}</b> {when(h.at)}{h.note && <q>{h.note}</q>}</li>)}
                        </ol>
                        {ops && c.status === 'pending' && <Review claim={c} onDone={refresh} />}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}
