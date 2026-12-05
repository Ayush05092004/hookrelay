import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'HookRelay — Reliable Webhook & Async Job Queue Platform',
  description:
    'Developer observability dashboard for webhook delivery, exponential backoff retries, HMAC signing, and Dead-Letter Queue replay.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
