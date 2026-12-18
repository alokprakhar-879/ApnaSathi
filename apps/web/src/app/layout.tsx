import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Apno Saath — Trusted Local Help for Elders',
  description: 'When children are far away, trusted help should be close.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#C2410C',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-orange-200 selection:text-slate-900">
        {children}
      </body>
    </html>
  );
}
