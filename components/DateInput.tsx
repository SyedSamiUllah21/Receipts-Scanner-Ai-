'use client';

import { useRef, useState } from 'react';
import { parseDate, showDate } from '@/lib/checks';
import { Icon } from './icons';

/** A date box that is day first for everyone. The browser's own date box follows the computer's language, so it can be month first. */
export function DateInput({ value, max, onChange, ...props }: { value: string; max: string; onChange: (iso: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'max' | 'onChange'>) {
  const [draft, setDraft] = useState<string | null>(null); // what is being typed, until it is a real date
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="date">
      <input
        {...props} inputMode="numeric" autoComplete="off" maxLength={10} placeholder="DD-MM-YYYY"
        value={draft ?? showDate(value)}
        onChange={(e) => { setDraft(e.target.value); onChange(parseDate(e.target.value) ?? ''); }}
        onBlur={() => { if (value) setDraft(null); }}
      />
      <button type="button" aria-label="Choose the date from a calendar" onClick={() => picker.current?.showPicker()}><Icon name="calendar" /></button>
      <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" max={max} value={value} onChange={(e) => { setDraft(null); onChange(e.target.value); }} />
    </div>
  );
}
