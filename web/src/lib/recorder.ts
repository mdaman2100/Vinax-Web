import type { SourceMode } from './types';

export interface AudioCaptureHandle {
  stop: () => Promise<void>;
  setPaused: (paused: boolean) => void;
}

export interface StartAudioCaptureOptions {
  mode: SourceMode;
  onPcmChunk: (buffer: ArrayBuffer, rms: number) => void;
  onTabEnded: () => void;
}

/**
 * Captures mic and/or shared browser tab audio, routes through AudioWorklet (/pcm-worklet.js)
 * to downsample to 16 kHz Int16 PCM, and emits ~160 ms chunks without using MediaRecorder.
 */
export async function startAudioCapture(
  opts: StartAudioCaptureOptions
): Promise<AudioCaptureHandle> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
    throw new Error('Audio capture requires a modern browser (Chrome or Edge) on HTTPS or localhost.');
  }

  let micStream: MediaStream | null = null;
  let tabStream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let worklet: AudioWorkletNode | null = null;
  let paused = false;

  const cleanupStreams = () => {
    micStream?.getTracks().forEach((t) => t.stop());
    tabStream?.getTracks().forEach((t) => t.stop());
  };

  try {
    if (opts.mode === 'mic' || opts.mode === 'mic_tab') {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          channelCount: 1
        }
      });
    }

    if (opts.mode === 'tab' || opts.mode === 'mic_tab') {
      tabStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });
      // Immediately release the video track — we only capture audio.
      tabStream.getVideoTracks().forEach((t) => t.stop());

      const audioTracks = tabStream.getAudioTracks();
      if (audioTracks.length === 0) {
        cleanupStreams();
        throw new Error(
          'No tab audio was shared. In Chrome or Edge, choose a Browser Tab and tick "Also share tab audio" at the bottom of the picker.'
        );
      }

      audioTracks[0].addEventListener('ended', () => {
        opts.onTabEnded();
      });
    }

    ctx = new AudioContext();
    await ctx.audioWorklet.addModule('/pcm-worklet.js');

    const channels = opts.mode === 'mic_tab' ? 2 : 1;
    worklet = new AudioWorkletNode(ctx, 'pcm-worklet', {
      numberOfInputs: channels,
      numberOfOutputs: 1,
      processorOptions: { channels }
    });

    // Keep the worklet graph alive without playing audio back through speakers (mute gain = 0).
    const silence = ctx.createGain();
    silence.gain.value = 0;
    worklet.connect(silence);
    silence.connect(ctx.destination);

    if (opts.mode === 'mic' && micStream) {
      ctx.createMediaStreamSource(micStream).connect(worklet, 0, 0);
    } else if (opts.mode === 'tab' && tabStream) {
      ctx.createMediaStreamSource(tabStream).connect(worklet, 0, 0);
    } else if (opts.mode === 'mic_tab' && micStream && tabStream) {
      ctx.createMediaStreamSource(micStream).connect(worklet, 0, 0);
      ctx.createMediaStreamSource(tabStream).connect(worklet, 0, 1);
    }

    worklet.port.onmessage = (e: MessageEvent<{ type: string; buffer: ArrayBuffer; rms: number }>) => {
      if (paused || e.data?.type !== 'pcm') return;
      opts.onPcmChunk(e.data.buffer, e.data.rms ?? 0);
    };

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    return {
      setPaused(next: boolean) {
        paused = next;
      },
      async stop() {
        paused = true;
        try {
          worklet?.disconnect();
          silence.disconnect();
        } catch {
          /* ignore */
        }
        cleanupStreams();
        if (ctx && ctx.state !== 'closed') {
          await ctx.close().catch(() => {});
        }
      }
    };
  } catch (err) {
    cleanupStreams();
    if (ctx && ctx.state !== 'closed') {
      await ctx.close().catch(() => {});
    }
    throw err;
  }
}
