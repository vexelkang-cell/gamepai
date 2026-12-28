import type { AudioSettings } from '../game/types';

// Cheerful pentatonic Pelog/Slendro-inspired Indonesian melody notes (Hz)
const GAMELAN_MELODY = [
  523.25, 587.33, 659.25, 783.99, 659.25, 587.33,
  523.25, 392.0, 440.0, 523.25, 659.25, 587.33,
  783.99, 880.0, 783.99, 659.25, 587.33, 523.25,
];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private noteIdx = 0;
  private settings: AudioSettings = {
    muted: false,
    musicVolume: 0.25,
    sfxVolume: 0.65,
  };

  private ensureContext(): AudioContext | null {
    if (this.settings.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setSettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (this.settings.muted || this.settings.musicVolume <= 0.01) {
      this.stopMusic();
    } else if (!this.musicTimer && this.ctx && this.ctx.state === 'running') {
      this.startMusic();
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    freqEnd?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  public startMusic(): void {
    if (this.musicTimer || this.settings.muted || this.settings.musicVolume <= 0.01) return;
    if (typeof window === 'undefined') return;
    this.musicTimer = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0.01) return;
      if (!this.ctx || this.ctx.state !== 'running') return;
      const freq = GAMELAN_MELODY[this.noteIdx % GAMELAN_MELODY.length];
      const vol = this.settings.musicVolume * 0.085;
      // Soft metallophone bell tone
      this.tone(freq, 0.72, 'triangle', vol);
      this.tone(freq * 2, 0.28, 'sine', vol * 0.28);
      // Warm gong accent every 6 notes
      if (this.noteIdx % 6 === 0) {
        this.tone(freq * 0.25, 1.35, 'sine', vol * 0.9);
      }
      this.noteIdx += 1;
    }, 620);
  }

  public stopMusic(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public playClick(): void {
    const v = this.settings.sfxVolume * 0.14;
    this.tone(660, 0.07, 'sine', v, 0, 520);
  }

  public playDice(): void {
    const v = this.settings.sfxVolume * 0.13;
    for (let i = 0; i < 6; i++) {
      this.tone(240 + Math.random() * 260, 0.055, 'triangle', v, i * 0.065);
    }
  }

  public playHop(): void {
    const v = this.settings.sfxVolume * 0.1;
    this.tone(360, 0.09, 'sine', v, 0, 540);
  }

  public playCash(positive = true): void {
    const v = this.settings.sfxVolume * 0.16;
    if (positive) {
      this.tone(659.25, 0.14, 'triangle', v, 0);
      this.tone(880, 0.22, 'triangle', v, 0.09);
    } else {
      this.tone(392, 0.15, 'triangle', v, 0, 290);
    }
  }

  // Distinct bright "ka-ching" bell + sparkling coin chime when receiving money from another player
  public playMoneyIn(): void {
    const v = this.settings.sfxVolume * 0.22;
    if (v <= 0.001) return;
    // Crisp initial coin register strike
    this.tone(987.77, 0.11, 'sine', v * 0.85, 0); // B5
    this.tone(1318.51, 0.14, 'triangle', v * 0.9, 0.055); // E6
    // Sparkling high register bell shimmer
    this.tone(1975.53, 0.42, 'sine', v * 0.65, 0.11); // B6
    this.tone(2637.02, 0.34, 'sine', v * 0.38, 0.125); // E7 harmonic
    // Warm golden tail note
    this.tone(1661.22, 0.28, 'triangle', v * 0.32, 0.19); // G#6
  }

  public playBuild(): void {
    const v = this.settings.sfxVolume * 0.18;
    this.tone(523.25, 0.18, 'triangle', v, 0);
    this.tone(659.25, 0.2, 'triangle', v, 0.08);
    this.tone(783.99, 0.34, 'triangle', v, 0.16);
  }

  public playCard(): void {
    const v = this.settings.sfxVolume * 0.15;
    this.tone(440, 0.12, 'sine', v, 0, 620);
    this.tone(660, 0.18, 'sine', v * 0.8, 0.08, 880);
  }

  public playVictory(): void {
    const v = this.settings.sfxVolume * 0.2;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.45, 'triangle', v, i * 0.13);
    });
  }
}

export const soundEngine = new SoundEngine();
