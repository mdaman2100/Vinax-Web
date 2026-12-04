import sampleJson from '../../sample/sample-meeting.json';
import { env } from '../env.js';
import type { SttEvent, SttSession, SttSessionOptions } from './types.js';

export interface SampleFile {
  title: string;
  language: string;
  notes: {
    title: string;
    summary: string;
    decisions: string[];
    action_items: Array<{ task: string; owner: string; due: string | null }>;
    topics: string[];
  };
  lines: Array<{ speaker: number; text: string }>;
}

export function loadSample(): SampleFile {
  return sampleJson as unknown as SampleFile;
}

export function loadSampleNotes(): SampleFile['notes'] {
  return loadSample().notes;
}

const MS_PER_WORD = 340;
const GAP_MS = 350;

/**
 * Demo-day offline transcriber: replays sample-meeting.json word by word in real
 * time (scaled by DEMO_SPEED), emitting interim + final events like Deepgram.
 */
export function createMockSession(opts: SttSessionOptions): SttSession {
  const sample = loadSample();
  const speed = Math.max(0.5, Math.min(10, env.DEMO_SPEED));
  const finals: SttEvent[] = [];
  let stopped = false;
  let paused = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lineIdx = 0;
  let wordIdx = 0;
  let lineStartMs = 0;

  const emit = (ev: SttEvent) => {
    const shifted: SttEvent = {
      ...ev,
      startMs: ev.startMs + opts.offsetMs,
      endMs: ev.endMs + opts.offsetMs
    };
    if (shifted.kind === 'final') finals.push(shifted);
    if (!stopped) opts.onEvent(shifted);
  };

  const lineDuration = (text: string) => Math.max(1200, text.split(/\s+/).length * MS_PER_WORD);

  const tick = () => {
    if (stopped) return;
    if (paused) {
      timer = setTimeout(tick, 100);
      return;
    }
    if (lineIdx >= sample.lines.length) return;

    const line = sample.lines[lineIdx];
    const words = line.text.split(/\s+/);
    const dur = lineDuration(line.text);

    if (wordIdx < words.length) {
      wordIdx += 1;
      emit({
        kind: 'interim',
        speaker: line.speaker,
        text: words.slice(0, wordIdx).join(' '),
        startMs: lineStartMs,
        endMs: lineStartMs + Math.round((wordIdx / words.length) * dur),
        channel: line.speaker
      });
      timer = setTimeout(tick, 280 / speed);
    } else {
      emit({
        kind: 'final',
        speaker: line.speaker,
        text: line.text,
        startMs: lineStartMs,
        endMs: lineStartMs + dur,
        channel: line.speaker
      });
      lineStartMs += dur + GAP_MS;
      lineIdx += 1;
      wordIdx = 0;
      timer = setTimeout(tick, GAP_MS / speed);
    }
  };

  timer = setTimeout(tick, 300);

  return {
    sendAudio() {
      /* mock ignores real audio */
    },
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
    },
    finish() {
      return new Promise<SttEvent[]>((resolve) => {
        stopped = true;
        if (timer) clearTimeout(timer);
        if (lineIdx < sample.lines.length && wordIdx > 0) {
          const line = sample.lines[lineIdx];
          const dur = lineDuration(line.text);
          emit({
            kind: 'final',
            speaker: line.speaker,
            text: line.text,
            startMs: lineStartMs,
            endMs: lineStartMs + dur,
            channel: line.speaker
          });
        }
        resolve(finals.splice(0));
      });
    }
  };
}
