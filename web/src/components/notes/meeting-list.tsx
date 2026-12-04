'use client';

import Link from 'next/link';
import { Clock, FileText, Share2 } from 'lucide-react';
import { tokenizeSnippet } from '@/lib/snippet';
import { fmtClock, fmtDate, fmtDuration } from '@/lib/time';
import type { Meeting, SearchMatch } from '@/lib/types';
import { Badge, Card } from '../ui';

interface MeetingListProps {
  meetings: Meeting[];
  matches?: SearchMatch[];
}

export function MeetingList({ meetings, matches = [] }: MeetingListProps) {
  const byMeeting = new Map<string, SearchMatch[]>();
  for (const m of matches) {
    const arr = byMeeting.get(m.meetingId) ?? [];
    arr.push(m);
    byMeeting.set(m.meetingId, arr);
  }

  return (
    <ul className="space-y-3">
      {meetings.map((m) => {
        const hits = byMeeting.get(m.id) ?? [];
        const statusTone =
          m.status === 'ready'
            ? 'emerald'
            : m.status === 'failed'
              ? 'red'
              : m.status === 'processing'
                ? 'amber'
                : 'indigo';

        return (
          <li key={m.id}>
            <Card className="p-4 transition-shadow hover:shadow-md">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/notes/${m.id}`}
                      className="text-base font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 truncate"
                    >
                      {m.title}
                    </Link>
                    <Badge tone={statusTone}>{m.status}</Badge>
                    {m.shareSlug && (
                      <Badge tone="indigo">
                        <Share2 className="h-3 w-3" aria-hidden="true" /> Shared
                      </Badge>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>{fmtDate(m.createdAt)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {fmtDuration(m.durationMs)}
                    </span>
                    <span className="uppercase tracking-wide font-mono text-[11px]">
                      {m.sourceMode.replace('_', ' + ')}
                    </span>
                  </div>

                  {m.summary && hits.length === 0 && (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                      {m.summary}
                    </p>
                  )}

                  {hits.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {hits.slice(0, 3).map((hit, i) => {
                        const tokens = tokenizeSnippet(hit.snippet);
                        const href =
                          hit.segmentId !== null
                            ? `/notes/${m.id}?seg=${hit.segmentId}#seg-${hit.segmentId}`
                            : `/notes/${m.id}`;
                        return (
                          <Link
                            key={`${hit.kind}-${i}`}
                            href={href}
                            className="block rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs hover:border-indigo-300 dark:hover:border-indigo-700"
                          >
                            <span className="mr-2 font-semibold uppercase tracking-wide text-[10px] text-indigo-600 dark:text-indigo-400">
                              {hit.kind}
                              {hit.atMs !== null ? ` · ${fmtClock(hit.atMs)}` : ''}
                            </span>
                            <span className="text-slate-700 dark:text-slate-300">
                              {tokens.map((tok, idx) =>
                                tok.highlighted ? (
                                  <mark
                                    key={idx}
                                    className="rounded bg-amber-200 dark:bg-amber-700/70 px-0.5 text-slate-900 dark:text-white"
                                  >
                                    {tok.text}
                                  </mark>
                                ) : (
                                  <span key={idx}>{tok.text}</span>
                                )
                              )}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                <Link
                  href={`/notes/${m.id}`}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Open notes
                </Link>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
