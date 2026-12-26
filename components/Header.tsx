'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [['/', 'New claim'], ['/claims', 'Claims'], ['/ops', 'Operations']];

export function Header() {
  const path = usePathname();
  return (
    <header className="top">
      <div className="top-in">
        <Link href="/" className="brand">
          <span className="logo" aria-hidden="true">N</span>
          <b>Noble Petty Cash</b>
        </Link>
        <nav aria-label="Main">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
              {path === href && <motion.i layoutId="nav" className="nav-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
