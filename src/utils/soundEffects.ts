class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastSparkTime = 0;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.playTone(620, 0.09, 'triangle', 0.1);
  }

  public playCountdownBeep(step: 3 | 2 | 1): void {
    const freqs: Record<3 | 2 | 1, number> = {
      3: 523.25, // C5
      2: 587.33, // D5
      1: 659.25, // E5
    };
    this.playTone(freqs[step], 0.18, 'triangle', 0.16);
  }

  public playGoChime(): void {
    this.playTone(783.99, 0.16, 'triangle', 0.18, 0); // G5
    this.playTone(1046.5, 0.32, 'sine', 0.2, 0.09); // C6
  }

  public playFireworkSpark(): void {
    const now = performance.now();
    if (now - this.lastSparkTime < 340) return;
    this.lastSparkTime = now;
    const notes = [880, 1046.5, 1174.66, 1318.51];
    const pitch = notes[Math.floor(Math.random() * notes.length)];
    this.playTone(pitch, 0.15, 'sine', 0.06, 0);
  }

  public playTieSound(): void {
    this.playTone(523.25, 0.16, 'triangle', 0.15, 0);
    this.playTone(523.25, 0.22, 'triangle', 0.15, 0.18);
  }

  public playVictoryFanfare(): void {
    // Cheerful ascending fanfare for Friendly Crown
    const melody: Array<[number, number, number, OscillatorType]> = [
      [523.25, 0.16, 0.0, 'triangle'], // C5
      [659.25, 0.16, 0.13, 'triangle'], // E5
      [783.99, 0.16, 0.26, 'triangle'], // G5
      [1046.5, 0.45, 0.39, 'sine'], // C6
      [783.99, 0.14, 0.56, 'triangle'], // G5
      [1046.5, 0.65, 0.7, 'sine'], // C6 hold
    ];
    for (const [freq, dur, delay, type] of melody) {
      this.playTone(freq, dur, type, 0.16, delay);
    }
  }

  public playSummaryFanfare(): void {
    const chord: Array<[number, number, number]> = [
      [523.25, 0.6, 0.0],
      [659.25, 0.6, 0.08],
      [783.99, 0.6, 0.16],
      [987.77, 0.7, 0.24],
      [1046.5, 0.9, 0.32],
    ];
    for (const [freq, dur, delay] of chord) {
      this.playTone(freq, dur, 'sine', 0.12, delay);
    }
  }
}

export const soundEngine = new SoundEngine();
