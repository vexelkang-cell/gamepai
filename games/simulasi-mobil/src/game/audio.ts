/**
 * Lightweight procedural Web Audio synthesizer for VEXEL DRIVE SCHOOL 3D.
 * Zero external audio files — all sounds synthesized on demand.
 */
export class DrivingAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private roadNoiseGain: GainNode | null = null;
  private roadNoiseFilter: BiquadFilterNode | null = null;
  private hornGain: GainNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private enabled = true;
  private unlocked = false;
  private lastBeepTime = 0;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? 0.45 : 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic drone
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 180;
      engineFilter.Q.value = 1.6;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 54;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 108;

      osc1.connect(engineFilter);
      osc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Subtle road / ambient wind noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.4;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const roadFilter = ctx.createBiquadFilter();
      roadFilter.type = 'bandpass';
      roadFilter.frequency.value = 320;
      roadFilter.Q.value = 0.7;

      const roadGain = ctx.createGain();
      roadGain.gain.value = 0;

      noiseSrc.connect(roadFilter);
      roadFilter.connect(roadGain);
      roadGain.connect(master);
      noiseSrc.start();

      this.roadNoiseFilter = roadFilter;
      this.roadNoiseGain = roadGain;

      // Dual-tone car horn
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      const horn1 = ctx.createOscillator();
      horn1.type = 'sawtooth';
      horn1.frequency.value = 370;
      const horn2 = ctx.createOscillator();
      horn2.type = 'sawtooth';
      horn2.frequency.value = 466;
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.frequency.value = 1500;
      horn1.connect(hornFilter);
      horn2.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(master);
      horn1.start();
      horn2.start();

      this.hornOsc1 = horn1;
      this.hornOsc2 = horn2;
      this.hornGain = hornGain;

      this.unlocked = true;
    } catch {
      // Audio unavailable
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.45 : 0, this.ctx.currentTime, 0.04);
    }
  }

  public pause(): void {
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    if (this.roadNoiseGain && this.ctx) {
      this.roadNoiseGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    if (this.hornGain && this.ctx) {
      this.hornGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
  }

  public updateContinuous(params: {
    engineOn: boolean;
    rpm: number;
    speedKmh: number;
    throttle: number;
    horn: boolean;
    braking: boolean;
    gear: string;
    rearDistanceM: number;
    paused: boolean;
  }): void {
    if (!this.unlocked || !this.ctx || !this.enabled || params.paused) {
      this.pause();
      return;
    }
    const now = this.ctx.currentTime;

    if (this.engineOsc1 && this.engineOsc2 && this.engineFilter && this.engineGain) {
      if (params.engineOn) {
        const rpmNorm = Math.max(0, Math.min(1, params.rpm / 6000));
        const baseFreq = 46 + rpmNorm * 138;
        this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
        this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.04);
        this.engineFilter.frequency.setTargetAtTime(160 + rpmNorm * 580 + params.throttle * 260, now, 0.05);
        this.engineGain.gain.setTargetAtTime(0.08 + params.throttle * 0.09 + rpmNorm * 0.04, now, 0.06);
      } else {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    if (this.roadNoiseFilter && this.roadNoiseGain) {
      const spdNorm = Math.min(1, Math.abs(params.speedKmh) / 90);
      this.roadNoiseFilter.frequency.setTargetAtTime(220 + spdNorm * 650, now, 0.08);
      this.roadNoiseGain.gain.setTargetAtTime(0.015 + spdNorm * 0.09, now, 0.08);
    }

    if (this.hornGain) {
      this.hornGain.gain.setTargetAtTime(params.horn ? 0.14 : 0, now, 0.02);
    }

    // Reverse parking sensor beep when in R and obstacle < 4.5m
    if (params.gear === 'R' && params.rearDistanceM < 4.5) {
      const interval = params.rearDistanceM < 1.2 ? 0.14 : params.rearDistanceM < 2.5 ? 0.28 : 0.5;
      if (now - this.lastBeepTime >= interval) {
        this.lastBeepTime = now;
        this.playTone(params.rearDistanceM < 1.2 ? 1280 : 960, 0.065, 'sine', 0.07);
      }
    }
  }

  public playStarter(): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.linearRampToValueAtTime(160, now + 0.18);
    osc.frequency.linearRampToValueAtTime(115, now + 0.34);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.55);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  public playSignalTick(isHigh: boolean): void {
    if (!this.enabled || !this.unlocked || !this.ctx || !this.masterGain) return;
    this.playTone(isHigh ? 780 : 610, 0.025, 'triangle', 0.055);
  }

  public playGearShift(): void {
    if (!this.enabled || !this.unlocked || !this.ctx || !this.masterGain) return;
    this.playTone(190, 0.05, 'triangle', 0.11);
    setTimeout(() => this.playTone(280, 0.04, 'sine', 0.06), 45);
  }

  public playChime(positive = true): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    if (positive) {
      this.playTone(523.25, 0.12, 'sine', 0.09);
      setTimeout(() => this.playTone(659.25, 0.14, 'sine', 0.09), 110);
      setTimeout(() => this.playTone(783.99, 0.22, 'sine', 0.1), 220);
    } else {
      this.playTone(340, 0.12, 'triangle', 0.09);
      setTimeout(() => this.playTone(260, 0.18, 'triangle', 0.08), 110);
    }
  }

  public playCollision(intensity = 0.5): void {
    if (!this.enabled || !this.unlocked || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.32, 0.1 + intensity * 0.18);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playBrakeHint(): void {
    if (!this.enabled || !this.unlocked || !this.ctx || !this.masterGain) return;
    this.playTone(1100, 0.08, 'sine', 0.03);
  }

  private playTone(freq: number, duration: number, type: OscillatorType, volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
