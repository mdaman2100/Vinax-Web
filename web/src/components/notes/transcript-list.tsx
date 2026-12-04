'use client';

import { useEffect } from 'react';
import { Star } from 'lucide-react';
import { SPEAKER_PALETTE, speakerDisplayName } from '@/lib/constants';
import { fmtClock } from '@/lib/time';
import type { Highlight, Segment, SourceMode } from '@/lib/types';

interface TranscriptListProps {
  segments: Segment[];
  speakerNames: Record<string, string>;
  sourceMode: SourceMode;
  highlights: Highlight[];
  focusedSegmentId?: number | null;
}

export function TranscriptList({
  segments,
  speakerNames,
  sourceMode,
  highlights,
  focusedSegmentId = null
}: TranscriptListProps) {
  useEffect(() => {
    if (!focusedSegmentId) return;
    const el = document.getElementById(`seg-${focusedSegmentId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusedSegmentId]);

  if (segments.length === 0) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400 italic">
        No transcript lines saved for this meeting.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {segments.map((seg) => {
        const spkNum = Number(seg.speaker) || 1;
        const palette = SPEAKER_PALETTE[(Math.max(1, spkNum) - 1) % SPEAKER_PALETTE.length];
        const label = speakerDisplayName(seg.speaker, speakerNames, sourceMode);
        const isFocused = focusedSegmentId === seg.id;
        const nearHighlight = highlights.find(
          (h) => h.atMs >= seg.startMs - 2500 && h.atMs <= seg.endMs + 2500
        );

        return (
          <div
            key={seg.id}
            id={`seg-${seg.id}`}
            className={`rounded-xl border px-3.5 py-2.5 transition-colors ${
              isFocused
                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/30'
                : nearHighlight
                  ? 'border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
                  : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/60'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-medium ${palette.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${palette.dot}`} aria-hidden="true" />
                {label}
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {fmtClock(seg.startMs)}
              </span>
              {nearHighlight && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                  {nearHighlight.note || 'Highlighted'}
                </span>
              )}
            </div>
            <p className="text-sm leading-relaxed text-slate-900 dark:text-slate-100">{seg.text}</p>
          </div>
        );
      })}
    </div>
  );
}
