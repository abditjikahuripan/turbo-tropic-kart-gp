// Tiny WebAudio synth: engine hum, item jingles, boost whoosh, countdown
// beeps and a cheerful marimba-ish race loop. No audio files, all offline.
export class SoundBank {
  constructor() { this.ctx = null; this.muted = false; this.musicTimer = 0; this.step = 0; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 700;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }
  tone(freq, dur = 0.15, type = 'sine', vol = 0.25, slide = 0, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  engine(speedRatio, racing) {
    if (!this.ctx) return;
    const target = racing && !this.muted ? 0.035 + speedRatio * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.1);
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, this.ctx.currentTime, 0.08);
  }
  pickup() { this.tone(880, 0.12, 'triangle', 0.3); this.tone(1318, 0.18, 'triangle', 0.3, 0, 0.08); }
  boost() { this.tone(220, 0.45, 'sawtooth', 0.18, 660); }
  spin() { this.tone(700, 0.5, 'square', 0.16, -520); }
  thud() { this.tone(90, 0.18, 'sine', 0.4, -40); }
  count(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.2, 'square', 0.22); }
  fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.3, 0, i * 0.16)); }
  music(dt, racing) {
    if (!this.ctx || this.muted || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.24;
    const scale = [262, 294, 330, 392, 440, 523, 587, 659];
    const pattern = [0, 2, 4, 7, 4, 2, 5, 4, 0, 2, 4, 7, 6, 4, 2, 1];
    const note = scale[pattern[this.step % pattern.length]];
    this.tone(note, 0.22, 'triangle', 0.07);
    if (this.step % 4 === 0) this.tone(note / 2, 0.4, 'sine', 0.09);
    this.step++;
  }
}
