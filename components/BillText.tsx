'use client';

import { useState } from 'react';

/** All the text read from a bill, with a copy button. */
export function BillText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* the text can still be selected by hand */ }
  }
  return (
    <details className="items">
      <summary>All text on the bill</summary>
      <pre dir="auto">{text}</pre>
      <button className="btn" onClick={copy}>{copied ? 'Text copied' : 'Copy text'}</button>
    </details>
  );
}
