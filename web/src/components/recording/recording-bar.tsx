'use client';

import Link from 'next/link';
import { Loader2, Pause, Play, Square } from 'lucide-react';
import { useRecordingState } from '@/hooks/use-recording-state';
import { fmtClock } from '@/lib/time';

const SOURCE_LABELS = {
  mic: 'Mic',
  tab: 'Tab audio',
  mic_tab: 'Mic + Tab'
} as const;

export function RecordingBar() {
  const {
    isRecording,
    isPaused,
    isStopping,
    elapsedMs,
    sourceMode,
    pauseRecording,
    resumeRecording,
    stopRecording
  } = useRecordingState();

  if (!isRecording && !isStopping) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-40 border-b border-red-200 dark:border-red-900/70 bg-red-50/95 dark:bg-red-950/90 backdrop-blur-md text-red-950 dark:text-red-50"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-sm">
        <div className="flex items-center gap-3">
          {isStopping ? (
            <Loader2 className="h-4 w-4 animate-spin text-red-600 dark:text-red-300" aria-hidden="true" />
          ) : (
            <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
              {!isPaused && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  isPaused ? 'bg-amber-500' : 'bg-red-600'
                }`}
              />
            </span>
          )}

          <span className="font-semibold">
            {isStopping ? 'Generating notes…' : isPaused ? 'Paused' : 'Recording'}
          </span>

          <span className="font-mono font-semibold tabular-nums">
            {fmtClock(elapsedMs)}
          </span>

          <span className="hidden sm:inline-flex rounded-md bg-red-100 dark:bg-red-900/70 px-2 py-0.5 text-xs font-medium">
            {SOURCE_LABELS[sourceMode]}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/record"
            className="rounded-md px-2.5 py-1 text-xs font-medium underline underline-offset-2 hover:bg-red-100 dark:hover:bg-red-900/60"
          >
            Open live view
          </Link>
          {!isStopping && (
            <>
              <button
                type="button"
                onClick={isPaused ? resumeRecording : pauseRecording}
                className="inline-flex items-center gap-1 rounded-md border border-red-300 dark:border-red-700 bg-white/80 dark:bg-red-900/50 px-2.5 py-1 text-xs font-medium hover:bg-white dark:hover:bg-red-900"
              >
                {isPaused ? (
                  <>
                    <Play className="h-3 w-3" aria-hidden="true" /> Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" aria-hidden="true" /> Pause
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void stopRecording()}
                className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" /> Stop
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
