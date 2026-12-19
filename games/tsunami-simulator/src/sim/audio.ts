import { SoundEvent, TsunamiPhase } from './types';

/**
 * Procedural Web Audio synthesizer for coastal surf, tsunami rumble,
 * wave crashes, and structural wood/concrete destruction sounds.
 * Zero external asset dependencies.
 */
export class TsunamiAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private surfGain: GainNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private rumbleGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.surfGain && this.rumbleGain) {
      if (m) {
        this.surfGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
        this.rumbleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
    }
  }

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
      this.ctx = new AudioCtx();
      this.unlocked = true;

      // Create 2s looping pink-ish noise buffer
      const sr = this.ctx.sampleRate;
      const len = sr * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 1.8));
      }

      // Continuous ocean surf bed
      const surfSrc = this.ctx.createBufferSource();
      surfSrc.buffer = this.noiseBuffer;
      surfSrc.loop = true;
      this.surfFilter = this.ctx.createBiquadFilter();
      this.surfFilter.type = 'lowpass';
      this.surfFilter.frequency.value = 320;
      this.surfGain = this.ctx.createGain();
      this.surfGain.gain.value = 0;
      surfSrc.connect(this.surfFilter).connect(this.surfGain).connect(this.ctx.destination);
      surfSrc.start();

      // Continuous deep tsunami rumble bed
      const rumbleSrc = this.ctx.createBufferSource();
      rumbleSrc.buffer = this.noiseBuffer;
      rumbleSrc.loop = true;
      const rumbleFilter = this.ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 95;
      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 0;
      rumbleSrc.connect(rumbleFilter).connect(this.rumbleGain).connect(this.ctx.destination);
      rumbleSrc.start();
    } catch {
      // Fail gracefully if Web Audio is blocked
    }
  }

  public updateAmbience(phase: TsunamiPhase, waveHeightM: number, active: boolean): void {
    if (!this.ctx || !this.surfGain || !this.surfFilter || !this.rumbleGain) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.surfGain.gain.setTargetAtTime(0, now, 0.12);
      this.rumbleGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    const energy = Math.min(1, waveHeightM / 18);
    const surfVol =
      phase === 'idle' || phase === 'calm'
        ? 0.035
        : phase === 'impact' || phase === 'flooding'
          ? 0.11 + energy * 0.14
          : 0.06 + energy * 0.08;
    const rumbleVol =
      phase === 'drawback'
        ? 0.09
        : phase === 'approaching' || phase === 'impact'
          ? 0.14 + energy * 0.18
          : phase === 'flooding'
            ? 0.08 + energy * 0.09
            : 0;
    const cutoff = 280 + energy * 920;

    this.surfGain.gain.setTargetAtTime(surfVol, now, 0.25);
    this.surfFilter.frequency.setTargetAtTime(cutoff, now, 0.25);
    this.rumbleGain.gain.setTargetAtTime(rumbleVol, now, 0.25);
  }

  public playEvent(ev: SoundEvent): void {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const gainVal = Math.min(0.32, 0.08 + ev.intensity * 0.2);

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      if (ev.type === 'collapse') {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520, now);
        filter.frequency.exponentialRampToValueAtTime(85, now + 0.55);
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        src.connect(filter).connect(gain).connect(this.ctx.destination);
        src.start(now, Math.random() * 0.8, 0.6);
      } else if (ev.type === 'crack' || ev.type === 'uproot') {
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(ev.type === 'crack' ? 880 : 340, now);
        filter.Q.value = 1.6;
        gain.gain.setValueAtTime(gainVal * 0.8, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        src.connect(filter).connect(gain).connect(this.ctx.destination);
        src.start(now, Math.random() * 0.8, 0.26);
      } else {
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(620, now);
        gain.gain.setValueAtTime(gainVal * 0.65, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        src.connect(filter).connect(gain).connect(this.ctx.destination);
        src.start(now, Math.random() * 0.8, 0.34);
      }
    } catch {
      // Ignore transient Web Audio scheduling errors
    }
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}
