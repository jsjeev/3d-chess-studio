class SoundManager {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), t + duration);

    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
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
}

export const soundManager = new SoundManager();
