import type { Check } from '@/lib/types';
import { Icon } from './icons';

export function Checks({ checks }: { checks: Check[] }) {
  const sorted = [...checks].sort((a, b) => Number(a.level === 'ok') - Number(b.level === 'ok'));
  return (
    <ul className="checks">
      {sorted.map((c) => (
        <li key={c.id} className={c.level}>
          <Icon name={c.level === 'ok' ? 'check' : 'alert'} size={17} />
          <span>{c.text}</span>
        </li>
      ))}
    </ul>
  );
}
