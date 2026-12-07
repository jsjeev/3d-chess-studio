class SoundManager {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0,
    endFreqRatio = 0.45
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * endFreqRatio), t + duration);

    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  playClick() {
    this.playTone(620, 0.032, 'sine', 0.08, 0, 0.65);
  }

  playMove() {
    this.playTone(220, 0.065, 'triangle', 0.14);
  }

  playCapture() {
    this.playTone(310, 0.08, 'sawtooth', 0.16);
    this.playTone(150, 0.09, 'triangle', 0.14, 0.02);
  }

  playCastle() {
    this.playTone(210, 0.06, 'triangle', 0.13);
    this.playTone(240, 0.06, 'triangle', 0.13, 0.08);
  }

  playCheck() {
    this.playTone(520, 0.14, 'sine', 0.15);
    this.playTone(680, 0.16, 'sine', 0.12, 0.05);
  }

  playGameEnd() {
    this.playTone(392, 0.18, 'sine', 0.14, 0);
    this.playTone(494, 0.18, 'sine', 0.14, 0.1);
    this.playTone(587, 0.28, 'sine', 0.16, 0.2);
  }

  playWin() {
    this.playTone(523.25, 0.14, 'triangle', 0.16, 0, 0.98);
    this.playTone(659.25, 0.14, 'triangle', 0.16, 0.09, 0.98);
    this.playTone(783.99, 0.16, 'triangle', 0.17, 0.18, 0.98);
    this.playTone(1046.5, 0.36, 'sine', 0.2, 0.28, 0.95);
  }

  playLoss() {
    this.playTone(349.23, 0.22, 'sawtooth', 0.1, 0, 0.9);
    this.playTone(311.13, 0.22, 'sawtooth', 0.1, 0.18, 0.88);
    this.playTone(261.63, 0.42, 'triangle', 0.14, 0.36, 0.72);
  }

  playPromotionCelebration() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.42 : 0.13, 'triangle', 0.16, idx * 0.075, 0.98);
    });
  }

  playSadDemote() {
    // Classic descending sad trombone notes (Bb -> A -> Ab -> G drop)
    this.playTone(233.08, 0.24, 'sawtooth', 0.11, 0, 0.96);
    this.playTone(220.0, 0.24, 'sawtooth', 0.11, 0.23, 0.96);
    this.playTone(207.65, 0.24, 'sawtooth', 0.11, 0.46, 0.96);
    this.playTone(196.0, 0.55, 'sawtooth', 0.13, 0.69, 0.72);
  }
}

export const soundManager = new SoundManager();
