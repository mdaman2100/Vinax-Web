import { useMockStt } from '../env.js';
import { createDeepgramSession } from './deepgram.js';
import { createMockSession } from './mock.js';
import type { SttEvent, SttSession, SttSessionOptions } from './types.js';

export type { SttEvent, SttSession, SttSessionOptions } from './types.js';
export { labelForSpeaker, mergeUtterance } from './speaker.js';

/**
 * Picks Deepgram live streaming or the offline mock, and automatically fails over
 * to the offline mock if Deepgram rejects the key or cannot connect.
 */
export function createSttSession(opts: SttSessionOptions): SttSession {
  if (useMockStt()) return createMockSession(opts);

  let paused = false;
  let finished = false;
  let lastEndMs = opts.offsetMs;

  const wrappedOpts: SttSessionOptions = {
    ...opts,
    onEvent(ev: SttEvent) {
      if (ev.endMs > lastEndMs) lastEndMs = ev.endMs;
      opts.onEvent(ev);
    },
    onFatal(reason: string) {
      if (finished) return;
      console.warn(`[stt] ${reason} — shifting automatically to mock transcriber`);
      opts.onNotice?.(`${reason} — shifted automatically to demo mode.`);
      active = createMockSession({
        ...opts,
        offsetMs: lastEndMs,
        onEvent: wrappedOpts.onEvent
      });
      if (paused) active.pause();
    }
  };

  let active: SttSession = createDeepgramSession(wrappedOpts);

  return {
    sendAudio(pcm: Buffer) {
      active.sendAudio(pcm);
    },
    pause() {
      paused = true;
      active.pause();
    },
    resume() {
      paused = false;
      active.resume();
    },
    finish() {
      finished = true;
      return active.finish();
    }
  };
}
