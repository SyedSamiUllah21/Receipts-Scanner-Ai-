'use client';

import { useEffect, useState } from 'react';
import { getBill, getClaim } from '@/lib/db';
import type { Bill, Claim } from '@/lib/types';
import { ClaimFlow } from './ClaimFlow';

type Loaded = { claim: Claim; bill: Bill; billUrl: string } | null;

/** Starts an empty claim, or opens a returned one (?fix=PC-...) with its bill. */
export function NewClaim({ today, fix }: { today: string; fix: string | null }) {
  const [returned, setReturned] = useState<Loaded | undefined>(fix ? undefined : null);
  useEffect(() => {
    if (!fix) { setReturned(null); return; }
    let live = true;
    (async () => {
      const claim = await getClaim(fix);
      const bill = claim?.status === 'returned' ? await getBill(claim.bill_id) : undefined;
      if (live) setReturned(claim && bill ? { claim, bill, billUrl: URL.createObjectURL(bill.blob) } : null);
    })().catch(() => live && setReturned(null));
    return () => { live = false; };
  }, [fix]);
  if (returned === undefined) return null;
  return <ClaimFlow key={returned?.claim.id ?? 'new'} today={today} returned={returned} />;
}
