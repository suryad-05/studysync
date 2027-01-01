import type { Metadata } from 'next';
import { Figtree } from 'next/font/google';
import { ThemeProvider } from '@/components/ThemeProvider';
import './globals.css';

const figtree = Figtree({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-figtree'
});

export const metadata: Metadata = {
  title: 'StudySync — Personal Study Productivity & Focus Tracker',
  description:
    'Focus sessions, daily habit streaks, study-hour analytics, calendar tracking, and task management in one calm workspace.'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={figtree.variable}>
      <body className="min-h-screen font-sans">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
