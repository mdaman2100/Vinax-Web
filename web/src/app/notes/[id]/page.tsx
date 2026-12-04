'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  Trash2
} from 'lucide-react';
import { ActionItemList } from '@/components/notes/action-item-list';
import { ShareControls } from '@/components/notes/share-controls';
import { TranscriptList } from '@/components/notes/transcript-list';
import { SpeakerNamesEditor } from '@/components/recording/speaker-names-editor';
import { useToast } from '@/components/toast';
import { Badge, Button, Card, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtClock, fmtDate, fmtDuration } from '@/lib/time';
import type { ActionItem, MeetingFull } from '@/lib/types';

export default function MeetingDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-8 space-y-4">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <MeetingDetailInner />
    </Suspense>
  );
}

function MeetingDetailInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { pushToast } = useToast();

  const meetingId = params.id;
  const focusedSegParam = searchParams.get('seg');
  const initialFocusedSeg = focusedSegParam ? Number(focusedSegParam) : null;

  const [full, setFull] = useState<MeetingFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusedSegId, setFocusedSegId] = useState<number | null>(initialFocusedSeg);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState('');
  const [newDecision, setNewDecision] = useState('');
  const [retrying, setRetrying] = useState(false);

  const fetchMeeting = useCallback(async () => {
    try {
      const data = await api.getMeeting(meetingId);
      setFull(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load meeting');
    } finally {
      setLoading(false);
    }
  }, [meetingId]);

  useEffect(() => {
    void fetchMeeting();
  }, [fetchMeeting]);

  // Poll while server is still generating notes
  useEffect(() => {
    if (!full || full.meeting.status !== 'processing') return;
    const id = setInterval(() => {
      void fetchMeeting();
    }, 2000);
    return () => clearInterval(id);
  }, [fetchMeeting, full]);

  const speakerIndices = useMemo(() => {
    if (!full) return [1, 2];
    const s = new Set<number>();
    for (const seg of full.segments) s.add(Number(seg.speaker) || 1);
    return s.size > 0 ? Array.from(s).sort((a, b) => a - b) : [1, 2];
  }, [full]);

  const saveTitle = async () => {
    if (!full || !titleDraft.trim()) {
      setEditingTitle(false);
      return;
    }
    try {
      const { meeting } = await api.updateMeeting(full.meeting.id, { title: titleDraft.trim() });
      setFull({ ...full, meeting });
      setEditingTitle(false);
      pushToast('Title updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update title', 'error');
    }
  };

  const saveSummary = async () => {
    if (!full) return;
    try {
      const { meeting } = await api.updateMeeting(full.meeting.id, { summary: summaryDraft.trim() });
      setFull({ ...full, meeting });
      setEditingSummary(false);
      pushToast('Summary updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update summary', 'error');
    }
  };

  const updateDecisions = async (decisions: string[]) => {
    if (!full) return;
    try {
      const { meeting } = await api.updateMeeting(full.meeting.id, { decisions });
      setFull({ ...full, meeting });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update decisions', 'error');
    }
  };

  const handleActionItemUpdate = async (
    id: number,
    patch: Partial<Pick<ActionItem, 'task' | 'owner' | 'due' | 'done'>>
  ) => {
    if (!full) return;
    try {
      const { item } = await api.updateActionItem(id, patch);
      setFull({
        ...full,
        actionItems: full.actionItems.map((a) => (a.id === id ? item : a))
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update action item', 'error');
    }
  };

  const handleRenameSpeaker = async (speakerIndex: number, name: string) => {
    if (!full) return;
    const next = { ...full.meeting.speakerNames };
    if (name.trim()) next[String(speakerIndex)] = name.trim();
    else delete next[String(speakerIndex)];
    try {
      const { meeting } = await api.updateMeeting(full.meeting.id, { speakerNames: next });
      setFull({ ...full, meeting });
      pushToast('Speaker name updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not rename speaker', 'error');
    }
  };

  const handleRetrySummary = async () => {
    if (!full) return;
    setRetrying(true);
    try {
      await api.retrySummarize(full.meeting.id);
      setFull({ ...full, meeting: { ...full.meeting, status: 'processing', llmError: null } });
      pushToast('Regenerating notes…', 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Retry failed', 'error');
    } finally {
      setRetrying(false);
    }
  };

  const jumpToHighlight = (atMs: number) => {
    if (!full || full.segments.length === 0) return;
    let best = full.segments[0];
    let bestDist = Math.abs(best.startMs - atMs);
    for (const seg of full.segments) {
      const dist = Math.abs(seg.startMs - atMs);
      if (dist < bestDist) {
        best = seg;
        bestDist = dist;
      }
    }
    setFocusedSegId(best.id);
    const el = document.getElementById(`seg-${best.id}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !full) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 space-y-4">
        <Link href="/notes" className="inline-flex items-center gap-1.5 text-sm text-indigo-600 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to notes
        </Link>
        <Card className="p-6 text-sm text-red-700 dark:text-red-300">
          {error ?? 'Meeting not found.'}
        </Card>
      </div>
    );
  }

  const { meeting, segments, actionItems, highlights } = full;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8 space-y-6">
      <div className="space-y-3">
        <Link
          href="/notes"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> All meetings
        </Link>

        <div className="flex flex-col gap-3">
          {editingTitle ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveTitle();
              }}
              className="flex items-center gap-2"
            >
              <label htmlFor="edit-title-input" className="sr-only">
                Meeting title
              </label>
              <input
                id="edit-title-input"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setEditingTitle(false);
                }}
                className="flex-1 rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 px-3 py-1.5 text-xl font-bold"
              />
              <Button type="submit" variant="primary" size="sm">
                <Check className="h-4 w-4" aria-hidden="true" /> Save
              </Button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                onClick={() => {
                  setTitleDraft(meeting.title);
                  setEditingTitle(true);
                }}
                title="Click to edit title"
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white cursor-pointer hover:underline decoration-dashed underline-offset-4"
              >
                {meeting.title}
              </h1>
              <Badge tone={meeting.status === 'ready' ? 'emerald' : meeting.status === 'failed' ? 'red' : 'amber'}>
                {meeting.status}
              </Badge>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>{fmtDate(meeting.createdAt)}</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {fmtDuration(meeting.durationMs)}
            </span>
            <span className="uppercase font-mono">{meeting.sourceMode.replace('_', ' + ')}</span>
            {meeting.topics.map((t) => (
              <Badge key={t} tone="slate">
                #{t}
              </Badge>
            ))}
          </div>

          <ShareControls
            full={full}
            onShareChanged={(slug) =>
              setFull({ ...full, meeting: { ...full.meeting, shareSlug: slug } })
            }
            onDeleted={() => router.push('/notes')}
          />
        </div>
      </div>

      {meeting.status === 'processing' && (
        <Card className="p-5 flex items-center gap-3 border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-semibold text-slate-900 dark:text-white">Generating notes…</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Summarizing transcript, decisions, and action items. This updates automatically.
            </p>
          </div>
        </Card>
      )}

      {meeting.status === 'failed' && (
        <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30">
          <div className="flex items-start gap-2.5 text-sm text-red-900 dark:text-red-100">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <p className="font-semibold">Summary generation failed — your transcript is safe below.</p>
              {meeting.llmError && <p className="text-xs opacity-80 mt-0.5">{meeting.llmError}</p>}
            </div>
          </div>
          <Button variant="primary" size="sm" disabled={retrying} onClick={() => void handleRetrySummary()}>
            <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
            Retry generating summary
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Summary</h2>
              {!editingSummary && (
                <button
                  type="button"
                  onClick={() => {
                    setSummaryDraft(meeting.summary ?? '');
                    setEditingSummary(true);
                  }}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Edit
                </button>
              )}
            </div>
            {editingSummary ? (
              <div className="space-y-2">
                <label htmlFor="summary-editor" className="sr-only">
                  Meeting summary
                </label>
                <textarea
                  id="summary-editor"
                  rows={4}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  className="w-full rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 p-2.5 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setEditingSummary(false)}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" onClick={() => void saveSummary()}>
                    Save summary
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {meeting.summary || 'No summary yet.'}
              </p>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Key Decisions
            </h2>
            {meeting.decisions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 italic">
                No explicit decisions recorded.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {meeting.decisions.map((d, idx) => (
                  <li
                    key={idx}
                    className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-sm"
                  >
                    <span>• {d}</span>
                    <button
                      type="button"
                      aria-label={`Remove decision "${d}"`}
                      onClick={() =>
                        void updateDecisions(meeting.decisions.filter((_, i) => i !== idx))
                      }
                      className="text-slate-400 hover:text-red-600 p-0.5 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newDecision.trim()) return;
                void updateDecisions([...meeting.decisions, newDecision.trim()]);
                setNewDecision('');
              }}
              className="flex gap-2 pt-1"
            >
              <label htmlFor="add-decision-input" className="sr-only">
                Add decision
              </label>
              <input
                id="add-decision-input"
                type="text"
                value={newDecision}
                onChange={(e) => setNewDecision(e.target.value)}
                placeholder="Add a decision…"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <Button type="submit" variant="secondary" size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
              </Button>
            </form>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Action Items
            </h2>
            <ActionItemList items={actionItems} onUpdate={handleActionItemUpdate} />
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Highlights
            </h2>
            {highlights.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No moments highlighted during this recording.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {highlights.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      onClick={() => jumpToHighlight(h.atMs)}
                      className="w-full flex items-center gap-2 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 px-3 py-2 text-left text-xs hover:bg-amber-100/70 dark:hover:bg-amber-950/60"
                    >
                      <Star className="h-3.5 w-3.5 shrink-0 fill-amber-500 text-amber-500" aria-hidden="true" />
                      <span className="font-mono font-semibold text-amber-800 dark:text-amber-300">
                        {fmtClock(h.atMs)}
                      </span>
                      <span className="truncate text-slate-700 dark:text-slate-200">
                        {h.note || 'Highlighted moment'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Speakers</h2>
            <SpeakerNamesEditor
              speakerIndices={speakerIndices}
              speakerNames={meeting.speakerNames}
              sourceMode={meeting.sourceMode}
              onRename={handleRenameSpeaker}
            />
          </Card>
        </div>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Full Transcript ({segments.length} lines)
          </h2>
        </div>
        <TranscriptList
          segments={segments}
          speakerNames={meeting.speakerNames}
          sourceMode={meeting.sourceMode}
          highlights={highlights}
          focusedSegmentId={focusedSegId}
        />
      </Card>
    </div>
  );
}
