/**
 * AudioWorkletProcessor that downsamples incoming browser audio (usually 44.1 or 48 kHz)
 * to 16 kHz Int16 PCM and posts chunks every ~160 ms (2560 frames at 16 kHz).
 * Supports 1 channel (mic or tab) or 2 channels (stereo: ch0 = mic, ch1 = tab).
 */
class Pcm16WorkletProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.channels = opts.channels === 2 ? 2 : 1;
    this.targetRate = 16000;
    this.chunkFrames = 2560; // 160 ms at 16 kHz
    this.ratio = sampleRate / this.targetRate;
    this.phase = 0;
    this.buffer = new Int16Array(this.chunkFrames * this.channels);
    this.offset = 0;
    this.lastRmsAt = 0;
  }

  static get parameterDescriptors() {
    return [];
  }

  floatToInt16(val) {
    const clamped = val < -1 ? -1 : val > 1 ? 1 : val;
    return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
  }

  process(inputs) {
    // inputs[0] = mic (or single source), inputs[1] = tab (in 2-channel mode when connected separately)
    const in0 = inputs[0] && inputs[0][0];
    const in1 = this.channels === 2 ? (inputs[1] && inputs[1][0]) || (inputs[0] && inputs[0][1]) : null;
    const len = in0 ? in0.length : in1 ? in1.length : 0;
    if (len === 0) return true;

    let energy = 0;
    let idx = this.phase;
    while (idx < len) {
      const i0 = Math.floor(idx);
      const frac = idx - i0;
      const i1 = i0 + 1 < len ? i0 + 1 : i0;

      const s0 = in0 ? in0[i0] + (in0[i1] - in0[i0]) * frac : 0;
      energy += s0 * s0;

      if (this.channels === 2) {
        const s1 = in1 ? in1[i0] + (in1[i1] - in1[i0]) * frac : 0;
        energy += s1 * s1;
        this.buffer[this.offset * 2] = this.floatToInt16(s0);
        this.buffer[this.offset * 2 + 1] = this.floatToInt16(s1);
      } else {
        this.buffer[this.offset] = this.floatToInt16(s0);
      }

      this.offset += 1;
      if (this.offset >= this.chunkFrames) {
        const out = this.buffer.slice(0, this.chunkFrames * this.channels);
        const rms = Math.sqrt(energy / Math.max(1, this.chunkFrames * this.channels));
        this.port.postMessage({ type: 'pcm', buffer: out.buffer, rms }, [out.buffer]);
        this.offset = 0;
        energy = 0;
      }

      idx += this.ratio;
    }

    this.phase = idx - len;
    return true;
  }
}

registerProcessor('pcm-worklet', Pcm16WorkletProcessor);
