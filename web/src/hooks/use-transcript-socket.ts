import { useCallback, useEffect, useRef, useState } from 'react';
import { WS_URL } from '@/lib/constants';
import { getOwnerToken } from '@/lib/owner-token';
import type { ConnectionStatus, Highlight, LiveLine, Meeting, Participant, SourceMode } from '@/lib/types';

export interface SocketConnectParams {
  meetingId: string;
  language: string;
  mode: SourceMode;
  initialSpeakerNames?: Record<string, string>;
  onSummaryDone?: (meeting: Meeting | null) => void;
  onSummaryFailed?: (message: string) => void;
  onHighlightSaved?: (highlight: Highlight) => void;
  onNotice?: (message: string) => void;
  onError?: (message: string) => void;
}

interface WsServerMsg {
  type: string;
  speaker?: number;
  text?: string;
  startMs?: number;
  endMs?: number;
  channel?: number;
  status?: string;
  message?: string;
  meeting?: Meeting | null;
  highlight?: Highlight;
}

const MAX_BUFFER_BYTES = 16000 * 2 * 2 * 10; // ~10 seconds of stereo 16kHz PCM16

export function useTranscriptSocket() {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [lines, setLines] = useState<LiveLine[]>([]);
  const [interim, setInterim] = useState<LiveLine | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const paramsRef = useRef<SocketConnectParams | null>(null);
  const intentionallyClosedRef = useRef(false);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bufferRef = useRef<ArrayBuffer[]>([]);
  const bufferBytesRef = useRef(0);
  const lastChunkAtRef = useRef<number>(0);
  const latencySamplesRef = useRef<number[]>([]);
  const lastEndMsRef = useRef<number>(0);
  const lineSeqRef = useRef(0);

  const clearReconnectTimer = () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const recordLatency = () => {
    if (!lastChunkAtRef.current) return;
    const delta = performance.now() - lastChunkAtRef.current;
    if (delta <= 0 || delta > 5000) return;
    const samples = latencySamplesRef.current;
    samples.push(Math.round(delta));
    if (samples.length > 8) samples.shift();
    const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
    setLatencyMs(avg);
  };

  const openSocket = useCallback((p: SocketConnectParams, isReconnect: boolean) => {
    clearReconnectTimer();
    setStatus(isReconnect ? 'reconnecting' : 'connecting');

    const qs = new URLSearchParams({
      meetingId: p.meetingId,
      language: p.language,
      mode: p.mode,
      token: getOwnerToken()
    });
    const ws = new WebSocket(`${WS_URL}/ws/record?${qs.toString()}`);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttemptRef.current = 0;
      ws.send(
        JSON.stringify({
          type: 'start',
          offsetMs: lastEndMsRef.current,
          speakerNames: p.initialSpeakerNames ?? {}
        })
      );
      setStatus('live');

      // Flush buffered audio from reconnect window
      while (bufferRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
        const chunk = bufferRef.current.shift()!;
        bufferBytesRef.current = Math.max(0, bufferBytesRef.current - chunk.byteLength);
        ws.send(chunk);
      }
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      let msg: WsServerMsg;
      try {
        msg = JSON.parse(event.data) as WsServerMsg;
      } catch {
        return;
      }

      if (msg.type === 'interim' && msg.text) {
        recordLatency();
        setInterim({
          key: 'interim',
          speaker: msg.speaker ?? 1,
          text: msg.text,
          startMs: msg.startMs ?? 0,
          endMs: msg.endMs ?? 0,
          channel: msg.channel ?? 1,
          isFinal: false
        });
        return;
      }

      if (msg.type === 'final' && msg.text) {
        recordLatency();
        const endMs = msg.endMs ?? 0;
        if (endMs > lastEndMsRef.current) lastEndMsRef.current = endMs;
        lineSeqRef.current += 1;
        setInterim(null);
        setLines((prev) => [
          ...prev,
          {
            key: `seg-${lineSeqRef.current}`,
            speaker: msg.speaker ?? 1,
            text: msg.text!,
            startMs: msg.startMs ?? 0,
            endMs,
            channel: msg.channel ?? 1,
            isFinal: true
          }
        ]);
        return;
      }

      if (msg.type === 'status') {
        if (msg.status === 'paused') setStatus('paused');
        else if (msg.status === 'live') setStatus('live');
        return;
      }

      if (msg.type === 'highlight_saved' && msg.highlight) {
        paramsRef.current?.onHighlightSaved?.(msg.highlight);
        return;
      }

      if (msg.type === 'summary_started') {
        setStatus('stopping');
        return;
      }

      if (msg.type === 'summary_done') {
        intentionallyClosedRef.current = true;
        setStatus('idle');
        ws.close();
        paramsRef.current?.onSummaryDone?.(msg.meeting ?? null);
        return;
      }

      if (msg.type === 'summary_failed') {
        intentionallyClosedRef.current = true;
        setStatus('idle');
        ws.close();
        paramsRef.current?.onSummaryFailed?.(msg.message ?? 'Summary generation failed');
        return;
      }

      if (msg.type === 'notice' && msg.message) {
        paramsRef.current?.onNotice?.(msg.message);
        return;
      }

      if (msg.type === 'error' && msg.message) {
        paramsRef.current?.onError?.(msg.message);
      }
    };

    ws.onclose = () => {
      if (intentionallyClosedRef.current) return;
      const attempt = reconnectAttemptRef.current;
      reconnectAttemptRef.current += 1;
      const delay = Math.min(8000, 500 * Math.pow(2, attempt));
      setStatus('reconnecting');
      reconnectTimerRef.current = setTimeout(() => {
        if (!intentionallyClosedRef.current && paramsRef.current) {
          openSocket(paramsRef.current, true);
        }
      }, delay);
    };
  }, []);

  const connect = useCallback(
    (p: SocketConnectParams) => {
      intentionallyClosedRef.current = false;
      reconnectAttemptRef.current = 0;
      bufferRef.current = [];
      bufferBytesRef.current = 0;
      latencySamplesRef.current = [];
      lastEndMsRef.current = 0;
      lineSeqRef.current = 0;
      setLines([]);
      setInterim(null);
      setLatencyMs(null);
      paramsRef.current = p;
      openSocket(p, false);
    },
    [openSocket]
  );

  const sendAudio = useCallback((pcm: ArrayBuffer) => {
    lastChunkAtRef.current = performance.now();
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(pcm);
      return;
    }
    // Buffer up to 10s of audio while reconnecting
    bufferRef.current.push(pcm);
    bufferBytesRef.current += pcm.byteLength;
    while (bufferBytesRef.current > MAX_BUFFER_BYTES && bufferRef.current.length > 0) {
      const dropped = bufferRef.current.shift()!;
      bufferBytesRef.current -= dropped.byteLength;
    }
  }, []);

  const sendControl = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const stop = useCallback(
    (
      speakerNames: Record<string, string>,
      outputLanguage?: string,
      participants: Participant[] = []
    ) => {
      intentionallyClosedRef.current = true;
      clearReconnectTimer();
      setStatus('stopping');
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'stop', speakerNames, outputLanguage, participants }));
      } else {
        setStatus('idle');
        paramsRef.current?.onSummaryFailed?.('Connection closed before stop.');
      }
    },
    []
  );

  const reset = useCallback(() => {
    intentionallyClosedRef.current = true;
    clearReconnectTimer();
    try {
      wsRef.current?.close();
    } catch {
      /* ignore */
    }
    wsRef.current = null;
    setStatus('idle');
    setLines([]);
    setInterim(null);
    setLatencyMs(null);
  }, []);

  useEffect(() => {
    return () => {
      intentionallyClosedRef.current = true;
      clearReconnectTimer();
      try {
        wsRef.current?.close();
      } catch {
        /* ignore */
      }
    };
  }, []);

  return {
    status,
    lines,
    interim,
    latencyMs,
    connect,
    sendAudio,
    sendControl,
    stop,
    reset
  };
}
