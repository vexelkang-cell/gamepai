import { MaterialId } from './types';

class BridgeAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastCreakAt = 0;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  isEnabled() {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, filterFreq: number, gainVal: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playPlace(material: MaterialId) {
    const pitchJitter = 0.94 + Math.random() * 0.12;
    if (material === 'cable') {
      this.tone(460 * pitchJitter, 290 * pitchJitter, 0.09, 'triangle', 0.12);
    } else if (material === 'road') {
      this.tone(150 * pitchJitter, 90 * pitchJitter, 0.11, 'square', 0.09);
      this.noiseBurst(0.06, 620, 0.07);
    } else if (material === 'pillar') {
      this.tone(125 * pitchJitter, 70 * pitchJitter, 0.14, 'triangle', 0.15);
    } else {
      this.tone(310 * pitchJitter, 180 * pitchJitter, 0.09, 'sawtooth', 0.07);
      this.tone(620 * pitchJitter, 420 * pitchJitter, 0.05, 'triangle', 0.06);
    }
  }

  playErase() {
    this.tone(240, 120, 0.08, 'triangle', 0.09);
  }

  playInvalid() {
    this.tone(160, 110, 0.12, 'sawtooth', 0.08);
  }

  playClick() {
    this.tone(520, 380, 0.04, 'sine', 0.06);
  }

  playStartTest() {
    this.tone(180, 260, 0.12, 'sawtooth', 0.07);
    setTimeout(() => this.tone(280, 420, 0.14, 'triangle', 0.08), 80);
  }

  playCreak(stress: number) {
    const now = performance.now();
    if (now - this.lastCreakAt < 380) return;
    this.lastCreakAt = now;
    const base = 110 + stress * 70 + Math.random() * 25;
    this.tone(base, base * 0.72, 0.14, 'sawtooth', 0.045);
  }

  playBreak() {
    this.noiseBurst(0.18, 950, 0.2);
    this.tone(210, 58, 0.22, 'sawtooth', 0.16);
  }

  playSplash() {
    this.noiseBurst(0.42, 420, 0.24);
    this.tone(140, 48, 0.28, 'sine', 0.14);
  }

  playSuccess() {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      setTimeout(() => this.tone(f, f * 1.005, 0.26, 'triangle', 0.12), idx * 90);
    });
  }

  playFail() {
    this.tone(210, 92, 0.36, 'sawtooth', 0.13);
    setTimeout(() => this.tone(140, 62, 0.42, 'triangle', 0.12), 140);
  }
}

export const bridgeAudio = new BridgeAudio();
