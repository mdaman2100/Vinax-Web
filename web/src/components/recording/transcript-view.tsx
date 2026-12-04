'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Star } from 'lucide-react';
import { SPEAKER_PALETTE, speakerDisplayName } from '@/lib/constants';
import { fmtClock } from '@/lib/time';
import type { Highlight, LiveLine, SourceMode } from '@/lib/types';

interface TranscriptViewProps {
  lines: LiveLine[];
  interim: LiveLine | null;
  speakerNames: Record<string, string>;
  sourceMode: SourceMode;
  highlights: Highlight[];
}

export function TranscriptView({
  lines,
  interim,
  speakerNames,
  sourceMode,
  highlights
}: TranscriptViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (el && autoScroll) {
      el.scrollTop = el.scrollHeight;
    }
  }, [lines, interim, autoScroll]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScroll(distanceFromBottom < 48);
  };

  const jumpToLatest = () => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    setAutoScroll(true);
  };

  const renderLine = (line: LiveLine) => {
    const palette = SPEAKER_PALETTE[(Math.max(1, line.speaker) - 1) % SPEAKER_PALETTE.length];
    const label = speakerDisplayName(line.speaker, speakerNames, sourceMode);
    const hasHighlight = highlights.some(
      (h) => h.atMs >= line.startMs - 2000 && h.atMs <= line.endMs + 2000
    );

    return (
      <div
        key={line.key}
        className={`group flex flex-col gap-1 rounded-xl px-3.5 py-2.5 transition-colors ${
          line.isFinal
            ? hasHighlight
              ? 'bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60'
              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
            : 'bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-700'
        }`}
      >
        <div className="flex items-center gap-2 text-xs">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium ${palette.badge}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${palette.dot}`} aria-hidden="true" />
            {label}
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {fmtClock(line.startMs)}
          </span>
          {!line.isFinal && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
              listening…
            </span>
          )}
          {hasHighlight && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" /> Highlighted
            </span>
          )}
        </div>
        <p
          className={`text-sm leading-relaxed ${
            line.isFinal
              ? 'text-slate-900 dark:text-slate-100'
              : 'text-slate-500 dark:text-slate-400 italic'
          }`}
        >
          {line.text}
        </p>
      </div>
    );
  };

  return (
    <div className="relative">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        aria-label="Live transcript"
        aria-live="polite"
        className="h-[420px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3 space-y-2"
      >
        {lines.length === 0 && !interim ? (
          <div className="flex h-full flex-col items-center justify-center text-center px-6">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Start speaking — words will appear here live.
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              Speaker labels and mm:ss timestamps update automatically as speech finishes.
            </p>
          </div>
        ) : (
          <>
            {lines.map(renderLine)}
            {interim && renderLine(interim)}
          </>
        )}
      </div>

      {!autoScroll && (
        <button
          type="button"
          onClick={jumpToLatest}
          className="absolute bottom-4 right-5 inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-indigo-700"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          Jump to latest
        </button>
      )}
    </div>
  );
}
