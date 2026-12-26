import type { Metadata, Viewport } from 'next';
import { Hanken_Grotesk, Spline_Sans_Mono } from 'next/font/google';
import { MotionConfig } from 'motion/react';
import { Header } from '@/components/Header';
import './globals.css';

const sans = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-sans' });
const mono = Spline_Sans_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'Noble Petty Cash',
  description: 'Capture a bill, check the details and send it for verification.',
};
export const viewport: Viewport = { themeColor: '#0f3d5e' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <MotionConfig reducedMotion="user">
          <Header />
          <main>{children}</main>
        </MotionConfig>
      </body>
    </html>
  );
}
