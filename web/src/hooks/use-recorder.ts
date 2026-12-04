import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { startAudioCapture, type AudioCaptureHandle } from '@/lib/recorder';
import type { Highlight, Participant, SourceMode } from '@/lib/types';
import { useTranscriptSocket } from './use-transcript-socket';

export interface RecorderOptions {
  onNavigateToNotes: (meetingId: string) => void;
  onToast: (msg: string, variant?: 'info' | 'success' | 'error') => void;
}

export function useRecorder({ onNavigateToNotes, onToast }: RecorderOptions) {
  const socket = useTranscriptSocket();
  const captureRef = useRef<AudioCaptureHandle | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [meetingId, setMeetingId] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<SourceMode>('mic');
  const [language, setLanguage] = useState('en');
  const [outputLanguage, setOutputLanguage] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [speakerNames, setSpeakerNames] = useState<Record<string, string>>({});
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);

  const elapsedRef = useRef(0);
  const pausedRef = useRef(false);
  const lastTickRef = useRef(0);
  const meetingIdRef = useRef<string | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    lastTickRef.current = performance.now();
    timerRef.current = setInterval(() => {
      const now = performance.now();
      if (!pausedRef.current) {
        elapsedRef.current += now - lastTickRef.current;
        setElapsedMs(Math.round(elapsedRef.current));
      }
      lastTickRef.current = now;
    }, 250);
  }, [stopTimer]);

  const teardownCapture = useCallback(async () => {
    stopTimer();
    setAudioLevel(0);
    if (captureRef.current) {
      await captureRef.current.stop();
      captureRef.current = null;
    }
  }, [stopTimer]);

  const stopRecording = useCallback(async () => {
    if (!meetingIdRef.current || isStopping) return;
    setIsStopping(true);
    setIsRecording(false);
    setIsPaused(false);
    pausedRef.current = false;
    await teardownCapture();
    socket.stop(speakerNames, outputLanguage || undefined, participants);
  }, [isStopping, outputLanguage, participants, socket, speakerNames, teardownCapture]);

  const stopRef = useRef(stopRecording);
  stopRef.current = stopRecording;

  const startRecording = useCallback(
    async (cfg: {
      title?: string;
      mode: SourceMode;
      language: string;
      outputLanguage?: string;
      participants?: Participant[];
    }) => {
      if (isRecording || isStopping) return;

      let capture: AudioCaptureHandle | null = null;
      try {
        capture = await startAudioCapture({
          mode: cfg.mode,
          onPcmChunk: (buf, rms) => {
            setAudioLevel(Math.min(1, rms * 5));
            socket.sendAudio(buf);
          },
          onTabEnded: () => {
            if (cfg.mode === 'tab') {
              onToast('Tab sharing stopped — finishing recording and generating notes…', 'info');
              void stopRef.current();
            } else {
              onToast('Shared tab audio stopped — continuing with microphone only.', 'info');
            }
          }
        });

        const { meeting } = await api.createMeeting({
          title: cfg.title,
          sourceMode: cfg.mode,
          language: cfg.language
        });

        const roster = cfg.participants ?? [];
        const initialNames: Record<string, string> =
          cfg.mode === 'mic_tab' ? { '1': 'Speaker 1 (You)', '2': 'Speaker 2' } : {};
        roster.forEach((p, idx) => {
          if (p.name.trim()) initialNames[String(idx + 1)] = p.name.trim();
        });

        captureRef.current = capture;
        meetingIdRef.current = meeting.id;
        setMeetingId(meeting.id);
        setSourceMode(cfg.mode);
        setLanguage(cfg.language);
        setOutputLanguage(cfg.outputLanguage ?? '');
        setParticipants(roster);
        setSpeakerNames(initialNames);
        setHighlights([]);
        elapsedRef.current = 0;
        setElapsedMs(0);
        setIsPaused(false);
        pausedRef.current = false;
        setIsRecording(true);
        startTimer();

        socket.connect({
          meetingId: meeting.id,
          language: cfg.language,
          mode: cfg.mode,
          initialSpeakerNames: initialNames,
          onHighlightSaved: (h) => setHighlights((prev) => [...prev, h]),
          onSummaryDone: () => {
            setIsStopping(false);
            const id = meetingIdRef.current;
            meetingIdRef.current = null;
            if (id) onNavigateToNotes(id);
          },
          onSummaryFailed: (msg) => {
            setIsStopping(false);
            const id = meetingIdRef.current;
            meetingIdRef.current = null;
            onToast(`Transcript saved, summary failed: ${msg}`, 'error');
            if (id) onNavigateToNotes(id);
          },
          onNotice: (msg) => onToast(msg, 'info'),
          onError: (msg) => onToast(msg, 'error')
        });
      } catch (err) {
        if (capture) await capture.stop();
        const message = err instanceof Error ? err.message : 'Could not start recording.';
        onToast(message, 'error');
        throw err;
      }
    },
    [isRecording, isStopping, onNavigateToNotes, onToast, socket, startTimer]
  );

  const pauseRecording = useCallback(() => {
    if (!isRecording || isPaused) return;
    pausedRef.current = true;
    setIsPaused(true);
    setAudioLevel(0);
    captureRef.current?.setPaused(true);
    socket.sendControl({ type: 'pause' });
  }, [isPaused, isRecording, socket]);

  const resumeRecording = useCallback(() => {
    if (!isRecording || !isPaused) return;
    pausedRef.current = false;
    setIsPaused(false);
    captureRef.current?.setPaused(false);
    socket.sendControl({ type: 'resume' });
  }, [isPaused, isRecording, socket]);

  const addHighlight = useCallback(
    (note = '') => {
      if (!isRecording) return;
      const atMs = Math.round(elapsedRef.current);
      socket.sendControl({ type: 'highlight', atMs, note });
      onToast(`Moment highlighted at ${Math.floor(atMs / 1000)}s`, 'success');
    },
    [isRecording, onToast, socket]
  );

  const renameSpeaker = useCallback(
    (speakerIndex: number, name: string) => {
      const trimmed = name.trim().slice(0, 40);
      setSpeakerNames((prev) => {
        const next = { ...prev };
        if (trimmed) next[String(speakerIndex)] = trimmed;
        else delete next[String(speakerIndex)];
        socket.sendControl({ type: 'rename', speakerNames: next });
        return next;
      });
    },
    [socket]
  );

  useEffect(() => {
    return () => {
      stopTimer();
      void captureRef.current?.stop();
    };
  }, [stopTimer]);

  return {
    isRecording,
    isPaused,
    isStopping,
    meetingId,
    sourceMode,
    language,
    outputLanguage,
    elapsedMs,
    audioLevel,
    connectionStatus: socket.status,
    latencyMs: socket.latencyMs,
    lines: socket.lines,
    interim: socket.interim,
    speakerNames,
    participants,
    highlights,
    setOutputLanguage,
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    addHighlight,
    renameSpeaker
  };
}
