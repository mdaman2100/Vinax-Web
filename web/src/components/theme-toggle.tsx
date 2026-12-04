'use client';

import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

export type ThemeChoice = 'light dark' | 'light' | 'dark';

function readStoredScheme(): ThemeChoice {
  if (typeof window === 'undefined') return 'light dark';
  try {
    const v = localStorage.getItem('color-scheme');
    if (v === 'light' || v === 'dark') return v;
  } catch {
    /* ignore */
  }
  return 'light dark';
}

export function applyColorScheme(choice: ThemeChoice): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', choice);
  try {
    if (choice === 'light dark') {
      localStorage.removeItem('color-scheme');
    } else {
      localStorage.setItem('color-scheme', choice);
    }
  } catch {
    /* ignore */
  }
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Compact header toggle following the 2-state divergence-at-storage-time pattern:
 * switches to the opposite of the currently rendered scheme, and removes the override
 * if the target matches the OS preference.
 */
export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>('light dark');
  const [sysDark, setSysDark] = useState(false);

  useEffect(() => {
    setChoice(readStoredScheme());
    setSysDark(getSystemDark());
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => setSysDark(mq.matches);
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = readStoredScheme();
        setChoice(next);
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.setAttribute('content', next);
      }
    };
    mq.addEventListener('change', onMq);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onMq);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const renderedDark = choice === 'dark' || (choice === 'light dark' && sysDark);

  const handleToggle = () => {
    const target: 'light' | 'dark' = renderedDark ? 'light' : 'dark';
    const next: ThemeChoice =
      (target === 'dark') === sysDark ? 'light dark' : target;
    applyColorScheme(next);
    setChoice(next);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={renderedDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
    >
      {renderedDark ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}

/** Three-state selector for the Settings page (System / Light / Dark). */
export function ThemeSelector() {
  const [choice, setChoice] = useState<ThemeChoice>('light dark');
  const [sysDark, setSysDark] = useState(false);

  useEffect(() => {
    setChoice(readStoredScheme());
    setSysDark(getSystemDark());
  }, []);

  const select = (next: ThemeChoice) => {
    applyColorScheme(next);
    setChoice(next);
  };

  const options: Array<{ value: ThemeChoice; label: string; icon: typeof Monitor }> = [
    { value: 'light dark', label: `System (${sysDark ? 'currently dark' : 'currently light'})`, icon: Monitor },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon }
  ];

  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color theme">
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = choice === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => select(opt.value)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
              active
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
