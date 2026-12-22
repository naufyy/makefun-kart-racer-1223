// Tiny WebAudio synth: engine hum, boost whoosh, pickup chime, spin thud.
// No audio files — every sound is generated, so the game loads nothing.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
    this.engineOsc.start();
  }

  engine(speedRatio, boosting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165 + (boosting ? 40 : 0), t, 0.06);
    this.engineGain.gain.setTargetAtTime(speedRatio > 0.02 ? 0.035 : 0.012, t, 0.1);
  }

  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  pickup() { this.tone(880, 0.12, "triangle", 0.09); this.tone(1318, 0.18, "triangle", 0.07); }
  boost() { this.tone(320, 0.45, "sawtooth", 0.05, 980); }
  spin() { this.tone(520, 0.5, "square", 0.05, 130); }
  shieldPop() { this.tone(1200, 0.16, "sine", 0.09, 2400); }
  countdown(final) { this.tone(final ? 1046 : 587, final ? 0.5 : 0.22, "triangle", 0.1); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.34, "triangle", 0.09), i * 140));
  }
}
