'use client';

import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { useState } from 'react';
import { money, showDate } from '@/lib/checks';
import type { Extraction } from '@/lib/types';
import { Icon } from './icons';

export type Phase = 'idle' | 'uploading' | 'reading' | 'read' | 'manual' | 'upload_failed';
export type BillView = { url: string; pdf: boolean; name: string };

const LABEL: Record<Phase, string> = {
  idle: '', uploading: 'Uploading your bill…', reading: 'Reading the details…', read: 'Bill read', manual: 'Bill attached', upload_failed: 'Upload failed',
};

export function ScanBill({ phase, bill, extraction, error, onFile, onRetry }: {
  phase: Phase; bill: BillView | null; extraction: Extraction | null; error: string; onFile: (f: File) => void; onRetry: () => void;
}) {
  const [over, setOver] = useState(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-9, 9]), { stiffness: 160, damping: 18 });
  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [7, -7]), { stiffness: 160, damping: 18 });
  const busy = phase === 'uploading' || phase === 'reading';

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFile(file);
  };
  const buttons = (
    <div className="pick">
      <label className={`btn ${bill ? '' : 'primary'}`} aria-disabled={busy}>
        <Icon name="camera" /> Take photo
        <input type="file" accept="image/*" capture="environment" onChange={pick} disabled={busy} />
      </label>
      <label className="btn" aria-disabled={busy}>
        <Icon name="upload" /> {bill ? 'Replace file' : 'Upload file'}
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pick} disabled={busy} />
      </label>
    </div>
  );

  const x_ = extraction;
  const found: [string, string | null][] = x_ ? [
    ['Vendor', x_.vendor], ['Bill type', x_.doc_type ?? null], ['Total', x_.total == null ? null : x_.currency ? money(x_.total, x_.currency) : x_.total.toFixed(2)],
    ['Date', showDate(x_.bill_date) || null], ['Invoice no.', x_.invoice_no], ['VAT', x_.vat_amount == null ? null : x_.vat_amount.toFixed(2)], ['Vendor TRN', x_.vendor_trn], ['Vehicle no.', x_.vehicle_no], ['Generator no.', x_.generator_no], ['Made out to', x_.billed_to], ['Vendor phone', x_.vendor_phone ?? null], ['Vendor address', x_.vendor_address ?? null],
  ] : [];

  return (
    <div
      className={`drop ${over ? 'over' : ''} ${bill ? 'has-bill' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) onFile(f); }}
    >
      {!bill ? (
        <div className="empty">
          <motion.svg viewBox="0 0 120 120" className="slot" animate={over ? 'over' : 'rest'} initial="rest" aria-hidden="true">
            <motion.g variants={{ rest: { y: [0, 7, 0], transition: { duration: 3, repeat: Infinity, ease: 'easeInOut' } }, over: { y: 22 } }}>
              <path d="M36 10h48v68l-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4z" fill="#fff" stroke="#0f3d5e" strokeWidth="2.5" strokeLinejoin="round" />
              <path d="M45 24h30M45 34h20M45 44h30" stroke="#b9c7d2" strokeWidth="3" strokeLinecap="round" />
              <path d="M58 56h17" stroke="#f2a900" strokeWidth="5" strokeLinecap="round" />
            </motion.g>
            <rect x="14" y="80" width="92" height="30" rx="7" fill="#0f3d5e" />
            <rect x="26" y="86" width="68" height="5" rx="2.5" fill="#07263c" />
          </motion.svg>
          <p>{over ? 'Drop it in' : 'Drop a bill here, or choose one'}</p>
          {buttons}
        </div>
      ) : (
        <div className="scan">
          <div
            className="scan-stage"
            onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); x.set((e.clientX - r.left) / r.width - 0.5); y.set((e.clientY - r.top) / r.height - 0.5); }}
            onPointerLeave={() => { x.set(0); y.set(0); }}
          >
            <motion.div key={bill.url} className="sheet" style={{ rotateX, rotateY }} initial={{ y: -160, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 130, damping: 17 }}>
              {bill.pdf ? <div className="pdf"><Icon name="bill" size={44} /><span>{bill.name}</span></div> : <img src={bill.url} alt="Your bill" />}
              {busy && <motion.i className="beam" animate={{ top: ['0%', '100%', '0%'] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} />}
            </motion.div>
          </div>
          <div className="scan-info">
            <h2 role="status">{LABEL[phase]}</h2>
            {error && <p className="note warn">{error}</p>}
            {busy && <div className="skeleton" aria-hidden="true">{[70, 45, 60, 38].map((w) => <i key={w} style={{ width: `${w}%` }} />)}</div>}
            {phase === 'read' && (
              <motion.dl className="found" initial="off" animate="on" variants={{ on: { transition: { staggerChildren: 0.09 } } }}>
                {found.map(([label, value]) => (
                  <motion.div key={label} variants={{ off: { opacity: 0, x: -14 }, on: { opacity: 1, x: 0 } }}>
                    <dt>{label}</dt><dd className={value ? '' : 'none'}>{value ?? 'Not on the bill'}</dd>
                  </motion.div>
                ))}
              </motion.dl>
            )}
            {error && <button className="btn" onClick={onRetry}><Icon name="refresh" /> Try again</button>}
            {buttons}
          </div>
        </div>
      )}
    </div>
  );
}
