'use client';

import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';

const format = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A figure that counts up to its new value. */
export function Amount({ value, currency }: { value: number; currency: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const still = useReducedMotion();
  useEffect(() => {
    const run = animate(shown.current, value, {
      duration: still ? 0 : 0.8,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (n) => { shown.current = n; if (ref.current) ref.current.textContent = format(n); },
    });
    return () => run.stop();
  }, [value, still]);
  return <span className="amount"><small>{currency}</small> <span ref={ref}>{format(value)}</span></span>;
}
