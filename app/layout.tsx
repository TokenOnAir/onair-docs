import type { Metadata, Viewport } from 'next';
import { Instrument_Sans } from 'next/font/google';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { appName, author } from '@/lib/shared';
import './global.css';

const instrument = Instrument_Sans({
  subsets: ['latin'],
  variable: '--font-instrument',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: appName, template: `%s | ${appName}` },
  description:
    'How to use OnAir, the prediction market app on app.tokenonair.com, and how to build on it: user guide, developer docs, SDK reference and an SDK playground.',
  applicationName: appName,
  authors: [{ name: author }],
  creator: author,
  publisher: author,
  alternates: {
    types: {
      'text/plain': '/llms.txt',
    },
  },
  icons: {
    icon: [
      { url: '/icons/favicon-48.png', sizes: '48x48', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#233096' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1020' },
  ],
};

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={instrument.variable} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider search={{ options: { type: 'static' } }}>{children}</RootProvider>
      </body>
    </html>
  );
}
