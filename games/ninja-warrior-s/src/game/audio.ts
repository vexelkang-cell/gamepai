import type { GameSettings } from './types';

export class NinjaAudio {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: GameSettings;
  private musicTimer: number | null = null;
  private stepIndex = 0;
  private musicPlaying = false;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    if (this.sfxGain) {
      this.sfxGain.gain.value = settings.sfxEnabled ? settings.sfxVolume : 0;
    }
    if (this.musicGain) {
      this.musicGain.gain.value = settings.musicEnabled ? settings.musicVolume * 0.42 : 0;
    }
    if (!settings.musicEnabled) {
      this.stopMusic();
    } else if (this.musicPlaying && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.gain.value = this.settings.sfxEnabled ? this.settings.sfxVolume : 0;
      this.musicGain.gain.value = this.settings.musicEnabled ? this.settings.musicVolume * 0.42 : 0;
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.musicPlaying && this.settings.musicEnabled && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 1.2;
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public setMusicActive(active: boolean): void {
    this.musicPlaying = active;
    if (active && this.settings.musicEnabled && this.ctx && this.musicTimer === null) {
      this.startMusicLoop();
    } else if (!active) {
      this.stopMusic();
    }
  }

  private startMusicLoop(): void {
    this.stopMusic();
    if (!this.ctx || !this.settings.musicEnabled) return;
    const bpm = 128;
    const stepMs = (60 / bpm / 2) * 1000; // eighth notes
    // Energetic athletic major-pentatonic bass + synth riff (D major / F#m vibe)
    const bassNotes = [73.42, 73.42, 110.0, 98.0, 82.41, 82.41, 98.0, 110.0];
    const leadNotes = [293.66, 0, 369.99, 440.0, 0, 587.33, 493.88, 440.0, 329.63, 0, 392.0, 493.88, 440.0, 0, 369.99, 293.66];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || !this.settings.musicEnabled) return;
      const now = this.ctx.currentTime;
      const idx = this.stepIndex % 16;

      // Kick on beats 0, 4, 8, 12 (and upbeat 14)
      if (idx % 4 === 0 || idx === 14) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
        g.gain.setValueAtTime(0.45, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.16);
      }

      // Crisp hi-hat on odd eighth notes
      if (idx % 2 === 1 && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 6500;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain);
        src.start(now);
        src.stop(now + 0.05);
      }

      // Driving synth bass
      if (idx % 2 === 0) {
        const bFreq = bassNotes[(idx / 2) % bassNotes.length];
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = bFreq;
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(620, now);
        filter.frequency.exponentialRampToValueAtTime(220, now + 0.18);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.21);
      }

      // Bright energetic lead arp
      const lFreq = leadNotes[idx];
      if (lFreq > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = lFreq;
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.15);
      }

      this.stepIndex += 1;
    }, stepMs);
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private canPlaySfx(): boolean {
    return Boolean(this.ctx && this.sfxGain && this.settings.sfxEnabled && this.ctx.state === 'running');
  }

  public playFootstep(isSprint: boolean): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const pitch = (isSprint ? 155 : 120) * (0.9 + Math.random() * 0.2);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.05);
    g.gain.setValueAtTime(isSprint ? 0.14 : 0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playJump(boosted = false): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = boosted ? 280 : 210;
    osc.frequency.setValueAtTime(base * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(boosted ? 760 : 520, now + (boosted ? 0.2 : 0.14));
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (boosted ? 0.24 : 0.16));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (boosted ? 0.26 : 0.18));
  }

  public playLand(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playSplash(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Big splash noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.62);
    filter.Q.value = 0.85;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.7);

    // Bubble plop undertones
    for (let i = 0; i < 4; i++) {
      const delay = 0.06 + i * 0.09 + Math.random() * 0.04;
      const osc = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      osc.type = 'sine';
      const f = 220 + Math.random() * 240;
      osc.frequency.setValueAtTime(f, now + delay);
      osc.frequency.exponentialRampToValueAtTime(f * 2.1, now + delay + 0.09);
      bg.gain.setValueAtTime(0.14, now + delay);
      bg.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.1);
      osc.connect(bg);
      bg.connect(this.sfxGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.11);
    }
  }

  public playGrab(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.07);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playHit(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.18);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playCheckpoint(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playObstaclePass(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.11);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playVictory(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const delays = [0, 0.09, 0.18, 0.28, 0.42, 0.54];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + delays[i];
      osc.frequency.setValueAtTime(freq, t);
      const dur = i === notes.length - 1 ? 0.65 : 0.22;
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    });
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
