'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mic, Search, Sparkles, X } from 'lucide-react';
import { MeetingList } from '@/components/notes/meeting-list';
import { Card, Skeleton } from '@/components/ui';
import { useDebounce } from '@/hooks/use-debounce';
import { api } from '@/lib/api';
import type { Meeting, SearchMatch } from '@/lib/types';

export default function NotesListPage() {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 250);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .listMeetings(debouncedQuery)
      .then((res) => {
        if (!active) return;
        setMeetings(res.meetings);
        setMatches(res.matches ?? []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load meetings');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Saved Meeting Notes
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Search across titles, summaries, action items, and full transcripts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={query.trim() ? `/ask?q=${encodeURIComponent(query.trim())}` : '/ask'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Ask AI
          </Link>
          <Link
            href="/record"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            New recording
          </Link>
        </div>
      </div>

      <div className="relative">
        <label htmlFor="notes-search" className="sr-only">
          Search meeting notes
        </label>
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          id="notes-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search keywords (e.g. pricing, pilot, AudioWorklet, Priya)…"
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-10 py-2.5 text-sm shadow-sm"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : error ? (
        <Card className="p-6 border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </Card>
      ) : meetings.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            {debouncedQuery ? `No matches for "${debouncedQuery}"` : 'No saved meetings yet'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {debouncedQuery
              ? 'Try another keyword or ask a question across meetings on the Ask AI page.'
              : 'Record a meeting or run npm run db:seed to populate sample notes.'}
          </p>
        </Card>
      ) : (
        <MeetingList meetings={meetings} matches={matches} />
      )}
    </div>
  );
}
