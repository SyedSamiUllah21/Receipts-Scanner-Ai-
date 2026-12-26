import { claimFacts } from '@/lib/checks';
import type { ClaimFields } from '@/lib/types';

/** Every detail of a claim. Long ones get a full row. showEmpty also lists what was not given. */
export function Facts({ claim, showEmpty = false }: { claim: ClaimFields; showEmpty?: boolean }) {
  return (
    <dl className="summary">
      {claimFacts(claim).filter(([, value]) => value || showEmpty).map(([label, value]) => (
        <div key={label} className={value.length > 45 || value.includes('\n') ? 'long' : ''}>
          <dt>{label}</dt><dd dir="auto" className={value ? '' : 'none'}>{value || 'Not given'}</dd>
        </div>
      ))}
    </dl>
  );
}
