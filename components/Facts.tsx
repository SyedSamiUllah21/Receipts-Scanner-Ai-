import { claimFacts } from '@/lib/checks';
import type { ClaimFields } from '@/lib/types';
import { ItemTable } from './ItemTable';

/** Every detail of a claim. Long ones get a full row. showEmpty also lists what was not given. */
export function Facts({ claim, showEmpty = false }: { claim: ClaimFields; showEmpty?: boolean }) {
  return (
    <dl className="summary">
      {claimFacts(claim).filter(([, value]) => value || showEmpty).map(([label, value]) => {
        const table = label === 'Description' ? claim.item_table : null;
        return (
          <div key={label} className={table || value.length > 45 || value.includes('\n') ? 'long' : ''}>
            <dt>{label}</dt>
            <dd dir="auto" className={value ? '' : 'none'}>{value || 'Not given'}{table && <ItemTable table={table} />}</dd>
          </div>
        );
      })}
    </dl>
  );
}
