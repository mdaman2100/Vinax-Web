'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, FileText, Mic, Shield, Sparkles } from 'lucide-react';
import { MeetingList } from '@/components/notes/meeting-list';
import { Card, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import type { Meeting } from '@/lib/types';

export default function HomePage() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .listMeetings()
      .then((res) => {
        if (active) setMeetings(res.meetings.slice(0, 5));
      })
      .catch(() => {
        if (active) setMeetings([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12 space-y-10">
      <section className="rounded-2xl border border-indigo-200/70 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50 via-white to-slate-50 dark:from-indigo-950/50 dark:via-slate-900 dark:to-slate-950 p-6 sm:p-10 shadow-sm">
        <div className="max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 dark:border-indigo-800 bg-white/80 dark:bg-slate-900/80 px-3 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300">
            <span className="h-2 w-2 rounded-full bg-indigo-600" aria-hidden="true" />
            Vinxa by EVOCS · Escape Velocity 2.0
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
            Open a tab. Start talking. Get clean, shareable meeting notes.
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Vinxa Live Web captures your microphone or shared browser tab in Chrome &amp; Edge,
            streams live speaker-labelled transcripts in under 2 seconds, and turns every call
            into decisions, action items, and shareable notes before your next meeting begins.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              href="/record"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-md hover:bg-indigo-700 transition-colors"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              Start recording
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <Link
              href="/notes"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Browse notes
            </Link>

            <Link
              href="/ask"
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Ask past meetings
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="trust-heading" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Mic className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            Mic + Shared Tab Capture
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Record mic, Google Meet/Zoom/Teams browser tab audio, or both in dual-channel stereo so
            you and remote speakers are separated cleanly.
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Instant Structured Notes
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Stop recording to auto-generate summary, decisions, and owned action items. Export to
            Markdown or PDF, share read-only links, or push via webhook.
          </p>
        </Card>

        <Card className="p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Shield className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <h2 id="trust-heading">Consent &amp; Zero Audio Retention</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Explicit consent prompt before capture, sticky red recording indicator on every page,
            no raw audio stored on disk, and one-click permanent deletion.
          </p>
        </Card>
      </section>

      <section aria-labelledby="recent-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="recent-heading" className="text-lg font-semibold text-slate-900 dark:text-white">
            Recent meetings
          </h2>
          <Link
            href="/notes"
            className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            View all notes →
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : meetings.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No meetings recorded yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Hit Start recording above to capture your first live conversation.
            </p>
          </Card>
        ) : (
          <MeetingList meetings={meetings} />
        )}
      </section>
    </div>
  );
}
