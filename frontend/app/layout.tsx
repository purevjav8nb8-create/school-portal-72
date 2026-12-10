import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import { SCHOOL_BRAND } from './school-brand';
import DraggableDialogs from './components/DraggableDialogs';
import './styles/globals.css';

export const metadata: Metadata = {
  title: `${SCHOOL_BRAND.formalName} ${SCHOOL_BRAND.systemName}`,
  description: SCHOOL_BRAND.description,
  icons: { icon: SCHOOL_BRAND.logoPath },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="mn">
      <head>
        <link rel="preload" href={SCHOOL_BRAND.loginBackgroundPath} as="image" type="image/webp" fetchPriority="high" />
      </head>
      <body>
        {children}
        <DraggableDialogs />
        <Analytics />
      </body>
    </html>
  );
}