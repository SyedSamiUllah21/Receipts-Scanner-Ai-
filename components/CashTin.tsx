'use client';

import { motion } from 'motion/react';

const COINS = [[92, 0.35], [118, 0.55], [104, 0.75], [130, 0.95], [86, 1.15]];

/** The cash box: coins drop in, then the lid shuts. */
export function CashTin() {
  return (
    <svg className="tin" viewBox="0 0 220 150" role="img" aria-label="Coins dropping into a cash box">
      <ellipse cx="110" cy="140" rx="82" ry="6" fill="#0f3d5e" opacity=".12" />
      <motion.g style={{ originX: 0.5, originY: 1 }} initial={{ rotateX: 0, y: -34 }} animate={{ y: [-34, -34, 0] }} transition={{ duration: 1.9, times: [0, 0.86, 1], ease: 'easeIn' }}>
        <path d="M42 76 52 54h116l10 22z" fill="#1b6a9c" />
        <path d="M94 54v-9h32v9" fill="none" stroke="#0f3d5e" strokeWidth="6" strokeLinejoin="round" />
      </motion.g>
      {COINS.map(([x, delay]) => (
        <motion.g key={x} initial={{ y: -40, opacity: 0 }} animate={{ y: [-40, 84], opacity: [0, 1, 1, 0] }} transition={{ delay, duration: 0.55, ease: 'easeIn', opacity: { delay, duration: 0.55, times: [0, 0.1, 0.9, 1] } }}>
          <circle cx={x} cy="10" r="10" fill="#f2a900" stroke="#b97f00" strokeWidth="2" />
          <path d={`M${x - 3} 10h6`} stroke="#b97f00" strokeWidth="2" strokeLinecap="round" />
        </motion.g>
      ))}
      <motion.g animate={{ y: [0, 2, 0, 2, 0, 3, 0] }} transition={{ delay: 0.85, duration: 1.1 }}>
        <rect x="38" y="76" width="144" height="62" rx="7" fill="#0f3d5e" />
        <rect x="38" y="76" width="144" height="9" rx="4" fill="#0a2c45" />
        <rect x="99" y="92" width="22" height="26" rx="4" fill="#f2a900" />
        <path d="M110 101v8" stroke="#0f3d5e" strokeWidth="4" strokeLinecap="round" />
      </motion.g>
    </svg>
  );
}
