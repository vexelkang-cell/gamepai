import type { MaterialType } from '../sim/data';

class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastImpactAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playImpact(material: MaterialType, speed: number, mass: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Prevent audio clipping during multi-object piles
    if (now - this.lastImpactAt < 0.028) return;
    this.lastImpactAt = now;

    const intensity = Math.min(1, Math.max(0.08, speed / 14));
    const massPitch = Math.max(0.6, Math.min(1.45, 1.25 - Math.log10(mass + 1) * 0.35));
    const jitter = 0.92 + Math.random() * 0.16;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    let dur = 0.11;
    let startFreq = 160;
    let endFreq = 65;

    switch (material) {
      case 'rubber':
      case 'leather':
      case 'felt':
        osc.type = 'sine';
        startFreq = (material === 'felt' ? 280 : 175) * massPitch * jitter;
        endFreq = startFreq * 0.48;
        dur = 0.12;
        break;
      case 'metal':
        osc.type = 'triangle';
        startFreq = 520 * massPitch * jitter;
        endFreq = startFreq * 0.72;
        dur = 0.22;
        break;
      case 'glass':
        osc.type = 'sine';
        startFreq = 1150 * jitter;
        endFreq = 860 * jitter;
        dur = 0.16;
        break;
      case 'wood':
      case 'paper':
        osc.type = 'triangle';
        startFreq = 210 * massPitch * jitter;
        endFreq = 88 * massPitch;
        dur = 0.09;
        break;
      case 'stone':
      case 'ceramic':
        osc.type = 'sine';
        startFreq = 118 * massPitch * jitter;
        endFreq = 46;
        dur = 0.14;
        break;
      case 'fruit':
      case 'plastic':
      default:
        osc.type = 'sine';
        startFreq = (material === 'plastic' ? 320 : 140) * massPitch * jitter;
        endFreq = startFreq * 0.42;
        dur = 0.09;
        break;
    }

    const peak = Math.min(0.22, intensity * (material === 'glass' ? 0.14 : 0.20));
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + dur);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.start(now);
    osc.stop(now + dur + 0.01);

    // Subtle secondary harmonic clink for glass/metal
    if ((material === 'metal' || material === 'glass') && intensity > 0.25) {
      const over = ctx.createOscillator();
      const overGain = ctx.createGain();
      over.type = 'sine';
      over.frequency.setValueAtTime(startFreq * 2.18, now);
      over.frequency.exponentialRampToValueAtTime(startFreq * 1.9, now + dur * 0.8);
      overGain.gain.setValueAtTime(peak * 0.28, now);
      overGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.85);
      over.connect(overGain);
      overGain.connect(ctx.destination);
      over.start(now);
      over.stop(now + dur);
    }
  }

  public playPlanetSwitch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [392, 523.25];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.055 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.26);
    });
  }

  public playRelease(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.09);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playSuccess(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }
}

export const sfx = new SoundFX();
