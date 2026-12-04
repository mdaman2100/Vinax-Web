import WebSocket from 'ws';
import { env } from '../env.js';
import { mergeUtterance, type PendingUtterance } from './speaker.js';
import type { SttEvent, SttSession, SttSessionOptions } from './types.js';

interface DgWord {
  word: string;
  speaker?: number;
  start?: number;
  end?: number;
}

interface DgMessage {
  type: string;
  channel?: { alternatives?: Array<{ transcript: string; words?: DgWord[] }> };
  channel_index?: [number, number];
  start?: number;
  duration?: number;
  is_final?: boolean;
  speech_final?: boolean;
}

/**
 * Live Deepgram session (nova-2). Receives PCM16 frames from the browser, forwards
 * them to Deepgram, and translates Results/UtteranceEnd messages into SttEvents.
 */
export function createDeepgramSession(opts: SttSessionOptions): SttSession {
  const params = new URLSearchParams({
    model: 'nova-2',
    encoding: 'linear16',
    sample_rate: '16000',
    channels: String(opts.channels),
    punctuate: 'true',
    smart_format: 'true',
    interim_results: 'true',
    diarize: 'true',
    utterance_end_ms: '1000',
    endpointing: '300'
  });

  if (opts.language === 'auto' || opts.language === 'multi') {
    params.set('language', 'multi');
  } else {
    params.set('language', opts.language);
  }
  if (opts.channels > 1) params.set('multichannel', 'true');

  const ws = new WebSocket(`wss://api.deepgram.com/v1/listen?${params.toString()}`, {
    headers: { Authorization: `Token ${env.DEEPGRAM_API_KEY}` }
  });

  const pending = new Map<number, PendingUtterance>();
  const lastSpeaker = new Map<number, number>();
  const finals: SttEvent[] = [];
  let opened = false;
  let gotHttpRejection = false;
  let fatalTriggered = false;
  let closed = false;
  let finishing = false;
  let finishResolve: ((events: SttEvent[]) => void) | null = null;

  const triggerFatal = (reason: string) => {
    if (fatalTriggered || finishing) return;
    fatalTriggered = true;
    clearInterval(keepAlive);
    closed = true;
    try {
      ws.terminate();
    } catch {
      /* ignore */
    }
    if (opts.onFatal) {
      opts.onFatal(reason);
    } else {
      opts.onError(reason);
    }
  };

  const keepAlive = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'KeepAlive' }));
      } catch {
        /* stream already gone */
      }
    }
  }, 5000);

  const emit = (ev: SttEvent) => {
    const shifted: SttEvent = {
      ...ev,
      startMs: ev.startMs + opts.offsetMs,
      endMs: ev.endMs + opts.offsetMs
    };
    if (shifted.kind === 'final') finals.push(shifted);
    if (!finishing) opts.onEvent(shifted);
  };

  const flushChannel = (chIdx: number, speaker: number) => {
    const p = pending.get(chIdx);
    if (!p) return;
    pending.delete(chIdx);
    emit({
      kind: 'final',
      speaker,
      text: p.text,
      startMs: p.startMs,
      endMs: p.endMs,
      channel: chIdx + 1
    });
  };

  ws.on('open', () => {
    opened = true;
  });

  ws.on('unexpected-response', (_req, res) => {
    gotHttpRejection = true;
    let body = '';
    res.on('data', (chunk) => {
      body += String(chunk);
    });
    res.on('end', () => {
      let detail = body.slice(0, 220) || res.statusMessage || 'Unauthorized';
      try {
        const parsed = JSON.parse(body) as { err_msg?: string; details?: string; message?: string };
        detail = parsed.details || parsed.err_msg || parsed.message || detail;
      } catch {
        /* keep raw snippet */
      }
      triggerFatal(`Deepgram rejected connection (${res.statusCode ?? 0}): ${detail}`);
    });
  });

  ws.on('error', (err: Error) => {
    if (gotHttpRejection) return;
    if (!opened) {
      triggerFatal(`Deepgram unreachable: ${err.message}`);
      return;
    }
    opts.onError(`Speech-to-text error: ${err.message}`);
  });

  ws.on('close', () => {
    clearInterval(keepAlive);
    closed = true;
    if (fatalTriggered) {
      if (finishResolve) {
        finishResolve([]);
        finishResolve = null;
      }
      return;
    }
    for (const chIdx of [...pending.keys()]) {
      flushChannel(chIdx, lastSpeaker.get(chIdx) ?? chIdx + 1);
    }
    if (finishResolve) {
      finishResolve(finals.splice(0));
      finishResolve = null;
    }
  });

  ws.on('message', (data: unknown) => {
    let msg: DgMessage;
    try {
      msg = JSON.parse(String(data)) as DgMessage;
    } catch {
      return;
    }

    if (msg.type === 'UtteranceEnd') {
      const chIdx = msg.channel_index ? msg.channel_index[0] : 0;
      flushChannel(chIdx, opts.channels > 1 ? chIdx + 1 : lastSpeaker.get(chIdx) ?? chIdx + 1);
      return;
    }

    if (msg.type !== 'Results') return;

    const chIdx = msg.channel_index ? msg.channel_index[0] : 0;
    const alt = msg.channel?.alternatives?.[0];
    const text = alt?.transcript?.trim();
    if (!text) return;

    const startMs = Math.round((msg.start ?? 0) * 1000);
    const endMs = Math.round(((msg.start ?? 0) + (msg.duration ?? 0)) * 1000);
    const speaker = opts.channels > 1 ? chIdx + 1 : (alt?.words?.[0]?.speaker ?? chIdx) + 1;
    lastSpeaker.set(chIdx, speaker);

    if (msg.is_final) {
      pending.set(chIdx, mergeUtterance(pending.get(chIdx) ?? null, text, startMs, endMs));
    } else {
      const p = pending.get(chIdx);
      emit({
        kind: 'interim',
        speaker,
        text: p ? `${p.text} ${text}` : text,
        startMs: p ? p.startMs : startMs,
        endMs: Math.max(p?.endMs ?? 0, endMs),
        channel: chIdx + 1
      });
    }

    if (msg.speech_final) flushChannel(chIdx, speaker);
  });

  return {
    sendAudio(pcm: Buffer) {
      if (!closed && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(pcm);
        } catch {
          /* client buffers on reconnect */
        }
      }
    },
    pause() {
      /* KeepAlive keeps the stream open while paused */
    },
    resume() {
      /* nothing needed upstream */
    },
    finish() {
      return new Promise<SttEvent[]>((resolve) => {
        if (closed || finishing) {
          resolve(finals.splice(0));
          return;
        }
        finishing = true;
        finishResolve = resolve;
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'CloseStream' }));
          } catch {
            /* fall through */
          }
        }
        setTimeout(() => {
          if (!closed) {
            try {
              ws.close();
            } catch {
              /* already closing */
            }
          }
        }, 3000);
        setTimeout(() => {
          if (finishResolve) {
            finishResolve(finals.splice(0));
            finishResolve = null;
          }
        }, 4500);
      });
    }
  };
}
