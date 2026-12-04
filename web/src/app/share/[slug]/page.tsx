'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Clock, Download, FileDown, Lock } from 'lucide-react';
import { ActionItemList } from '@/components/notes/action-item-list';
import { TranscriptList } from '@/components/notes/transcript-list';
import { Badge, Button, Card, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { downloadMarkdown } from '@/lib/markdown';
import { downloadPdf } from '@/lib/pdf';
import { fmtDate, fmtDuration } from '@/lib/time';
import type { MeetingFull } from '@/lib/types';

export default function SharedMeetingPage() {
  const params = useParams<{ slug: string }>();
  const [full, setFull] = useState<MeetingFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getSharedMeeting(params.slug)
      .then((data) => {
        if (active) setFull(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'This share link does not exist or was revoked.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !full) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14">
        <Card className="p-8 text-center space-y-2">
          <Lock className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            Shared note unavailable
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {error ?? 'This link was disabled or permanently deleted by the meeting owner.'}
          </p>
        </Card>
      </div>
    );
  }

  const { meeting, segments, actionItems, highlights } = full;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="indigo">Read-only shared view</Badge>
          {meeting.topics.map((t) => (
            <Badge key={t} tone="slate">
              #{t}
            </Badge>
          ))}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {meeting.title}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>{fmtDate(meeting.createdAt)}</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {fmtDuration(meeting.durationMs)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => downloadMarkdown(full)}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .md
            </Button>
            <Button variant="secondary" size="sm" onClick={() => downloadPdf(full)}>
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              Export .pdf
            </Button>
          </div>
        </div>
      </div>

      <Card className="p-5 space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Summary</h2>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
          {meeting.summary || 'No summary generated.'}
        </p>
      </Card>

      <Card className="p-5 space-y-2">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Decisions</h2>
        {meeting.decisions.length > 0 ? (
          <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
            {meeting.decisions.map((d, i) => (
              <li key={i}>• {d}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500 italic">No explicit decisions recorded.</p>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Action Items</h2>
        <ActionItemList items={actionItems} readOnly />
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">Transcript</h2>
        <TranscriptList
          segments={segments}
          speakerNames={meeting.speakerNames}
          sourceMode={meeting.sourceMode}
          highlights={highlights}
        />
      </Card>
    </div>
  );
}
