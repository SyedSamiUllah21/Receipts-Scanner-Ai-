'use client';

import { AnimatePresence, motion } from 'motion/react';
import { showDate } from '@/lib/checks';
import type { ClaimFields } from '@/lib/types';
import { Amount } from './Amount';

/** The petty cash voucher that fills itself in as the claim is made. */
export function Voucher({ fields: f, id, stamped }: { fields: ClaimFields; id: string | null; stamped: boolean }) {
  const rows: [string, string][] = [
    ['Pay to', f.vendor], ['For', f.title], ['Bill date', showDate(f.bill_date)], ['Invoice', f.invoice_no],
    ['Vehicle', f.vehicle_no], ['Generator', f.generator_no], ['Paid from', f.account], ['Company', f.company], ['Category', f.category],
  ];
  return (
    <aside className="voucher-wrap" aria-label="Voucher preview">
      <motion.div className="voucher" animate={stamped ? { rotate: [0, -1.6, 0.6, 0] } : { rotate: 0 }} transition={{ delay: 0.62, duration: 0.4 }}>
        <div className="voucher-head"><b>Petty cash voucher</b><span>{id ?? 'No. pending'}</span></div>
        <dl>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <AnimatePresence mode="wait" initial={false}>
                  {value && (
                    <motion.span key={value} initial={{ clipPath: 'inset(0 100% 0 0)' }} animate={{ clipPath: 'inset(0 0% 0 0)' }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>{value}</motion.span>
                  )}
                </AnimatePresence>
              </dd>
            </div>
          ))}
        </dl>
        <div className="voucher-total"><span>Total</span><Amount value={f.total ?? 0} currency={f.currency} /></div>
        {stamped && (
          <motion.div className="stamp" initial={{ scale: 3, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: -13 }} transition={{ delay: 0.4, duration: 0.24, ease: [0.5, 0, 1, 0.6] }}>
            Submitted
          </motion.div>
        )}
      </motion.div>
    </aside>
  );
}
