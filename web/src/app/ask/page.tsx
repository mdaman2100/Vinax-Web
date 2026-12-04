'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtClock } from '@/lib/time';
import type { AskCitation } from '@/lib/types';

const SAMPLE_QUESTIONS = [
  'What did we decide on pricing?',
  'Who owns the usage dashboard?',
  'How did we solve WebSocket reconnects?',
  'What did Everest Logistics ask about privacy?'
];

export default function AskPage() {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [citations, setCitations] = useState<AskCitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q');
    if (q) setQuestion(q);
  }, []);

  const submitQuestion = async (text: string) => {
    const clean = text.trim();
    if (clean.length < 3) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.ask(clean);
      setAnswer(res.answer);
      setCitations(res.citations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to ask past meetings');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          Ask Past Meetings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Ask questions across all your saved transcripts and summaries, with timestamped citations.
        </p>
      </div>

      <Card className="p-4 sm:p-5 space-y-3">
        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="space-y-3"
        >
          <label htmlFor="ask-question" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Your question
          </label>
          <textarea
            id="ask-question"
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                formRef.current?.requestSubmit();
              }
            }}
            placeholder="e.g. What did we decide on pricing?"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setQuestion(q);
                    void submitQuestion(q);
                  }}
                  className="rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                >
                  {q}
                </button>
              ))}
            </div>
            <Button type="submit" variant="primary" disabled={loading || question.trim().length < 3}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              Ask Vinxa
            </Button>
          </div>
        </form>
      </Card>

      {error && (
        <Card className="p-4 border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </Card>
      )}

      {answer !== null && (
        <Card className="p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400 mb-2">
              Answer
            </h2>
            <p className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line">
              {answer}
            </p>
          </div>

          {citations.length > 0 && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Sources &amp; Timestamps
              </h3>
              <ul className="space-y-2">
                {citations.map((c, idx) => (
                  <li key={`${c.segmentId}-${idx}`}>
                    <Link
                      href={`/notes/${c.meetingId}?seg=${c.segmentId}#seg-${c.segmentId}`}
                      className="block rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 hover:border-indigo-400"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                        <span>
                          [{idx + 1}] {c.title}
                        </span>
                        <span className="font-mono">{fmtClock(c.atMs)}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        &ldquo;{c.snippet}&rdquo;
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
