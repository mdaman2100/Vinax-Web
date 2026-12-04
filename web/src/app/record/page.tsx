'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  HelpCircle,
  Loader2,
  Mic,
  MonitorSpeaker,
  Pause,
  Play,
  Radio,
  Square,
  Star,
  Users,
  X
} from 'lucide-react';
import { ConsentModal } from '@/components/recording/consent-modal';
import { ParticipantJoinModal } from '@/components/recording/participant-join-modal';
import { SpeakerNamesEditor } from '@/components/recording/speaker-names-editor';
import { TranscriptView } from '@/components/recording/transcript-view';
import { useToast } from '@/components/toast';
import { Badge, Button, Card } from '@/components/ui';
import { useRecordingState } from '@/hooks/use-recording-state';
import { LANGUAGES, OUTPUT_LANGUAGES } from '@/lib/constants';
import { hasSeenHelp, markHelpSeen } from '@/lib/owner-token';
import { fmtClock } from '@/lib/time';
import type { Participant, SourceMode } from '@/lib/types';

const MODE_OPTIONS: Array<{
  id: SourceMode;
  title: string;
  desc: string;
}> = [
  {
    id: 'mic',
    title: 'Microphone only',
    desc: 'In-room conversations or voice notes'
  },
  {
    id: 'tab',
    title: 'Tab audio only',
    desc: 'Capture audio from a Meet, Zoom, or Teams tab'
  },
  {
    id: 'mic_tab',
    title: 'Mic + Tab (Stereo)',
    desc: 'Your mic on channel 1, remote call on channel 2'
  }
];

export default function RecordPage() {
  const { pushToast } = useToast();
  const {
    isRecording,
    isPaused,
    isStopping,
    sourceMode: activeMode,
    elapsedMs,
    audioLevel,
    connectionStatus,
    latencyMs,
    lines,
    interim,
    speakerNames,
    participants,
    highlights,
    outputLanguage,
    setOutputLanguage,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    addHighlight,
    renameSpeaker
  } = useRecordingState();

  const [mode, setMode] = useState<SourceMode>('mic');
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState('en');
  const [joinOpen, setJoinOpen] = useState(false);
  const [pendingParticipants, setPendingParticipants] = useState<Participant[]>([]);
  const [consentOpen, setConsentOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [highlightNote, setHighlightNote] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    setShowHelp(!hasSeenHelp());
  }, []);

  // Keyboard shortcut 'H' to highlight the current moment while recording
  useEffect(() => {
    if (!isRecording) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        addHighlight();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addHighlight, isRecording]);

  const speakerIndices = useMemo(() => {
    const set = new Set<number>();
    if ((isRecording ? activeMode : mode) === 'mic_tab') {
      set.add(1);
      set.add(2);
    }
    for (const l of lines) set.add(l.speaker);
    if (interim) set.add(interim.speaker);
    if (set.size === 0) set.add(1);
    return Array.from(set).sort((a, b) => a - b);
  }, [activeMode, interim, isRecording, lines, mode]);

  const handleJoinConfirmed = (roster: Participant[]) => {
    setPendingParticipants(roster);
    setJoinOpen(false);
    setConsentOpen(true);
  };

  const handleConfirmConsent = async () => {
    setConsentOpen(false);
    setStarting(true);
    try {
      await startRecording({
        title: title.trim() || undefined,
        mode,
        language,
        outputLanguage,
        participants: pendingParticipants
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to start capture.', 'error');
    } finally {
      setStarting(false);
    }
  };

  const dismissHelp = () => {
    markHelpSeen();
    setShowHelp(false);
  };

  const statusTone =
    connectionStatus === 'live'
      ? 'emerald'
      : connectionStatus === 'reconnecting' || connectionStatus === 'paused'
        ? 'amber'
        : connectionStatus === 'connecting' || connectionStatus === 'stopping'
          ? 'indigo'
          : 'slate';

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Live Meeting Recorder
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Desktop Chrome &amp; Edge · Consent required before capture starts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowHelp((v) => !v)}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Tab audio guide
        </button>
      </div>

      {showHelp && (
        <Card className="border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
              <p className="font-semibold text-indigo-900 dark:text-indigo-200">
                Quick setup: capturing Google Meet / Zoom / Teams audio in Chrome &amp; Edge
              </p>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  Pick <strong>Mic + Tab (Stereo)</strong> to record both your microphone and the
                  call participants on separate channels.
                </li>
                <li>
                  Confirm the consent prompt, then choose your meeting tab in the browser picker and
                  tick <strong>&ldquo;Also share tab audio&rdquo;</strong> at the bottom.
                </li>
                <li>
                  Press <kbd className="rounded border px-1 py-0.5 font-mono">H</kbd> anytime during
                  a call to bookmark an important moment.
                </li>
              </ol>
            </div>
            <button
              type="button"
              onClick={dismissHelp}
              aria-label="Dismiss guide"
              className="rounded p-1 text-slate-500 hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </Card>
      )}

      {!isRecording && !isStopping && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div>
            <span className="block text-sm font-semibold text-slate-900 dark:text-white mb-2.5">
              1. Choose audio source
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Audio source mode">
              {MODE_OPTIONS.map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMode(opt.id)}
                    className={`rounded-xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-white">
                      {opt.id === 'mic' ? (
                        <Mic className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                      ) : (
                        <MonitorSpeaker className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                      )}
                      {opt.title}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="rec-title" className="block text-xs font-semibold mb-1.5">
                Meeting title (optional)
              </label>
              <input
                id="rec-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Auto-generated if left blank"
                maxLength={120}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="rec-lang" className="block text-xs font-semibold mb-1.5">
                Spoken language
              </label>
              <select
                id="rec-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rec-out-lang" className="block text-xs font-semibold mb-1.5">
                Notes output language
              </label>
              <select
                id="rec-out-lang"
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {OUTPUT_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audio is streamed via 16 kHz PCM AudioWorklet and discarded after transcription.
            </p>
            <Button
              variant="primary"
              size="lg"
              disabled={starting}
              onClick={() => setJoinOpen(true)}
            >
              {starting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Users className="h-4 w-4" aria-hidden="true" />
              )}
              {starting ? 'Starting…' : 'Enter Participants & Start'}
            </Button>
          </div>
        </Card>
      )}

      {(isRecording || isStopping) && (
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={statusTone}>
                <Radio className="h-3 w-3" aria-hidden="true" />
                {connectionStatus}
              </Badge>

              <span className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                {fmtClock(elapsedMs)}
              </span>

              {latencyMs !== null && (
                <Badge tone={latencyMs < 2000 ? 'emerald' : 'amber'}>
                  <Activity className="h-3 w-3" aria-hidden="true" />
                  Latency: {latencyMs} ms
                </Badge>
              )}

              {/* Live mic/tab RMS level meter */}
              <div
                className="hidden sm:flex items-center gap-1.5 pl-1"
                aria-label="Audio input level"
              >
                <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-75"
                    style={{ width: `${Math.round(audioLevel * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {!isStopping && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={isPaused ? resumeRecording : pauseRecording}
                >
                  {isPaused ? (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause
                    </>
                  )}
                </Button>
                <Button variant="danger" size="sm" onClick={() => void stopRecording()}>
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Stop &amp; generate notes
                </Button>
              </div>
            )}
          </div>

          {!isStopping && (
            <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
              {participants.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-medium text-slate-500 dark:text-slate-400 mr-1">
                    Task email roster:
                  </span>
                  {participants.map((p) => (
                    <Badge key={p.email} tone="indigo">
                      {p.name} ({p.email})
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <SpeakerNamesEditor
                  speakerIndices={speakerIndices}
                  speakerNames={speakerNames}
                  sourceMode={activeMode}
                  onRename={renameSpeaker}
                />

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addHighlight(highlightNote);
                    setHighlightNote('');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <label htmlFor="highlight-note-input" className="sr-only">
                    Highlight note (optional)
                  </label>
                  <input
                    id="highlight-note-input"
                    type="text"
                    value={highlightNote}
                    onChange={(e) => setHighlightNote(e.target.value)}
                    placeholder="Highlight note…"
                    maxLength={100}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                        e.preventDefault();
                      }
                    }}
                    className="h-8 w-40 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs"
                  />
                  <Button type="submit" variant="secondary" size="sm" title="Shortcut: H">
                    <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    Highlight (H)
                  </Button>
                </form>
              </div>
            </div>
          )}

          {isStopping ? (
            <div className="flex flex-col items-center justify-center py-14 text-center space-y-3">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" aria-hidden="true" />
              <p className="text-base font-semibold text-slate-900 dark:text-white">
                Generating notes…
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Extracting summary, decisions, and action items with speaker attribution.
              </p>
            </div>
          ) : (
            <TranscriptView
              lines={lines}
              interim={interim}
              speakerNames={speakerNames}
              sourceMode={activeMode}
              highlights={highlights}
            />
          )}
        </Card>
      )}

      <ParticipantJoinModal
        open={joinOpen}
        onCancel={() => setJoinOpen(false)}
        onConfirm={handleJoinConfirmed}
      />

      <ConsentModal
        open={consentOpen}
        onCancel={() => setConsentOpen(false)}
        onConfirm={() => void handleConfirmConsent()}
      />
    </div>
  );
}
