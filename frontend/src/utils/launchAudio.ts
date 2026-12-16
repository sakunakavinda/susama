// Procedural Web Audio sound engine for the SUSÁMÁ brand launch experience.
// Zero external audio assets required; all cues synthesize softly from a user gesture.

export class LaunchAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;

  public init(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.85;
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Audio playback gracefully disabled if browser restricts Web Audio
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, now, 0.04);
    } catch {
      // Ignore audio state errors
    }
  }

  public dispose(): void {
    if (!this.ctx) return;
    try {
      if (this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // Ignore cleanup errors
    } finally {
      this.ctx = null;
      this.masterGain = null;
    }
  }

  private playTone(
    freq: number,
    options: {
      startOffset?: number;
      duration?: number;
      peakGain?: number;
      attack?: number;
      type?: OscillatorType;
      filterCutoff?: number;
    } = {}
  ): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const {
      startOffset = 0,
      duration = 0.6,
      peakGain = 0.07,
      attack = 0.02,
      type = 'sine',
      filterCutoff = 2600,
    } = options;

    try {
      const now = this.ctx.currentTime + startOffset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterCutoff, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + duration + 0.04);
    } catch {
      // Ignore isolated node errors
    }
  }

  // Stage 1 -> Stage 2 button trigger chime
  public playLaunchStart(): void {
    this.playTone(261.63, { duration: 1.1, peakGain: 0.08, attack: 0.02, type: 'sine' }); // C4
    this.playTone(392.0, {
      startOffset: 0.06,
      duration: 1.2,
      peakGain: 0.06,
      attack: 0.03,
      type: 'triangle',
      filterCutoff: 1800,
    }); // G4
    this.playTone(587.33, { startOffset: 0.12, duration: 1.4, peakGain: 0.045, attack: 0.04, type: 'sine' }); // D5
  }

  // Stage 2 per-second pulse (10 -> 1)
  public playCountdownBeat(count: number): void {
    const isFinalThree = count <= 3;
    const baseFreq = isFinalThree ? 523.25 : 440;

    this.playTone(baseFreq, {
      duration: isFinalThree ? 0.55 : 0.38,
      peakGain: isFinalThree ? 0.075 : 0.045,
      attack: 0.01,
      type: 'sine',
      filterCutoff: 2200,
    });

    if (isFinalThree) {
      this.playTone(130.81, {
        duration: 0.65,
        peakGain: 0.06,
        attack: 0.015,
        type: 'triangle',
        filterCutoff: 600,
      });
    }
  }

  // Stage 4 celebratory harp-like completion chime when 100% is reached
  public playSuccessChime(): void {
    const arpeggio = [523.25, 659.25, 783.99, 987.77, 1174.66]; // Cmaj9 shimmer
    arpeggio.forEach((freq, idx) => {
      this.playTone(freq, {
        startOffset: idx * 0.075,
        duration: 1.5,
        peakGain: 0.06 - idx * 0.006,
        attack: 0.015,
        type: 'sine',
        filterCutoff: 3200,
      });
    });
  }

  // Stage 6 rich warm sanctuary chord on "WELCOME TO SUSÁMÁ"
  public playWelcomeResolve(): void {
    const chord = [196.0, 261.63, 329.63, 440.0, 587.33]; // G3 + C4 + E4 + A4 + D5
    chord.forEach((freq, idx) => {
      this.playTone(freq, {
        startOffset: idx * 0.09,
        duration: 2.5,
        peakGain: 0.042,
        attack: 0.4,
        type: 'sine',
        filterCutoff: 1800,
      });
    });
  }

  // Soft, refined precision click sound for automated demo interactions
  public playMouseClick(): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.028);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1350, now);
      filter.Q.setValueAtTime(1.2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.042);
    } catch {
      // Ignore isolated audio node errors
    }
  }

  // Subtle muted tactile keystroke sound for demo form auto-typing
  public playKeystroke(charIndex = 0): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const baseFreq = 420 + (charIndex % 5) * 28;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, now + 0.018);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.028, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.026);
    } catch {
      // Ignore isolated audio node errors
    }
  }
}
