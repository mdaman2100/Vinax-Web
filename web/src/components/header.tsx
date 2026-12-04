'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileText, Mic, Search, Settings, Sparkles } from 'lucide-react';
import { ThemeToggle } from './theme-toggle';

const NAV_ITEMS = [
  { href: '/record', label: 'Record', icon: Mic },
  { href: '/notes', label: 'Notes', icon: FileText },
  { href: '/ask', label: 'Ask AI', icon: Sparkles },
  { href: '/settings', label: 'Settings', icon: Settings }
];

export function Header() {
  const pathname = usePathname();
  if (pathname?.startsWith('/share/')) {
    return (
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
              V
            </span>
            <span>Vinxa Live</span>
            <span className="text-xs font-normal text-slate-500">Shared Note (Read-only)</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>
    );
  }

  return (
    <header className="border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-950/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-semibold text-slate-900 dark:text-white shrink-0"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-sm">
            V
          </span>
          <div className="leading-tight">
            <span className="block text-sm font-bold tracking-tight">Vinxa Live</span>
            <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
              by EVOCS · Meetings Layer
            </span>
          </div>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href || (item.href !== '/' && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
          <Link
            href="/notes"
            aria-label="Search notes"
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Search
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
