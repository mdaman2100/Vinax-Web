import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FooterHealth } from '@/components/footer-health';
import { Header } from '@/components/header';
import { RecordingBar } from '@/components/recording/recording-bar';
import { RecordingProvider } from '@/components/recording/recording-provider';
import { ToastProvider } from '@/components/toast';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vinxa Live — AI Meeting Notetaker',
  description:
    'Open a tab, start talking, get live transcripts, decisions, and shareable action items in seconds.'
};

const FOUC_SCRIPT = `try{var v=localStorage.getItem("color-scheme");if(v==="light"||v==="dark"){document.querySelector('meta[name="color-scheme"]').setAttribute("content",v);}}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: FOUC_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col font-sans antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <ToastProvider>
          <RecordingProvider>
            <RecordingBar />
            <Header />
            <main id="main-content" tabIndex={-1} className="flex-1">
              {children}
            </main>
            <FooterHealth />
          </RecordingProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
