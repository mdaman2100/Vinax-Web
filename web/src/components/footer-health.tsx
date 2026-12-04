'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import type { HealthStatus } from '@/lib/types';

export function FooterHealth() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const h = await api.health();
        if (active) {
          setHealth(h);
          setOffline(false);
        }
      } catch {
        if (active) setOffline(true);
      }
    };
    void load();
    const id = setInterval(load, 20_000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 mt-auto">
      <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>
            Privacy first: raw audio is streamed for transcription only and never saved by default.
            Transcripts can be permanently deleted anytime.
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0 font-mono" aria-label="System health">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                offline || !health?.ok ? 'bg-red-500' : 'bg-emerald-500'
              }`}
            />
            {offline ? 'API: offline' : `DB: ${health?.db ?? '…'} (${health?.dbDriver ?? '…'})`}
          </span>
          {health && (
            <>
              <span>STT: {health.stt}</span>
              <span>LLM: {health.llm}</span>
              {health.demoMode && (
                <span className="rounded bg-amber-100 dark:bg-amber-950 px-1.5 py-0.5 text-amber-800 dark:text-amber-200">
                  DEMO
                </span>
              )}
            </>
          )}
        </div>
      </div>
    </footer>
  );
}
