// Sound from oscillators only — no files, no network. Twin-engine hum that
// follows the throttle, wind that follows the speed, stall horn, winch whine,
// pod-drop whistle, and the small chime when a ring threads clean.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = [];
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.enabled = true;
    this.started = false;
  }

  // Browsers demand a user gesture; main.js calls this on first key/click.
  ensure() {
    if (this.ctx || !this.enabled) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.buildEngine();
    this.buildWind();
    this.started = true;
  }

  buildEngine() {
    const ctx = this.ctx;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    this.engineGain.connect(filter);
    filter.connect(this.master);
    // Two props slightly out of sync: the twin-engine beat.
    for (const detune of [0, 7]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 52;
      osc.detune.value = detune;
      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = 26;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      osc.connect(g);
      sub.connect(g);
      g.connect(this.engineGain);
      osc.start();
      sub.start();
      this.engineOsc.push({ osc, sub });
    }
  }

  buildWind() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.6;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 480;
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    src.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    src.start();
  }

  // Called every frame with the plane's state.
  update(plane, ash) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 38 + plane.throttle * 88;
    for (const pair of this.engineOsc) {
      pair.osc.frequency.setTargetAtTime(rpm, t, 0.08);
      pair.sub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    }
    const engineVol = plane.onGround && plane.throttle < 0.05 ? 0.015 : 0.035 + plane.throttle * 0.085;
    this.engineGain.gain.setTargetAtTime(engineVol, t, 0.1);
    const windVol = Math.min(0.16, Math.max(0, (plane.speed - 24) / 520)) + ash * 0.05;
    this.windGain.gain.setTargetAtTime(plane.onGround ? windVol * 0.3 : windVol, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(360 + plane.speed * 7, t, 0.2);
  }

  blip(freq, dur, type, vol, slideTo) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  ringThreaded() {
    this.blip(880, 0.22, 'sine', 0.14);
    setTimeout(() => this.blip(1318, 0.3, 'sine', 0.12), 90);
  }

  objectiveDone() {
    this.blip(659, 0.18, 'triangle', 0.14);
    setTimeout(() => this.blip(988, 0.34, 'triangle', 0.14), 120);
  }

  podDropped() {
    this.blip(1200, 0.7, 'sine', 0.07, 320);
  }

  podLanded(good) {
    if (good) this.objectiveDone();
    else this.blip(220, 0.3, 'triangle', 0.1, 160);
  }

  stallHorn() {
    this.blip(740, 0.16, 'square', 0.045);
  }

  warning() {
    this.blip(520, 0.14, 'square', 0.05);
    setTimeout(() => this.blip(520, 0.14, 'square', 0.05), 190);
  }

  winchWhine() {
    this.blip(340, 0.5, 'sawtooth', 0.03, 520);
  }

  shutter() {
    this.blip(1800, 0.05, 'square', 0.08);
    setTimeout(() => this.blip(900, 0.07, 'square', 0.06), 70);
  }

  thump(hard) {
    this.blip(hard ? 70 : 95, 0.35, 'sine', hard ? 0.3 : 0.16, 42);
  }

  splash() {
    this.blip(300, 0.5, 'triangle', 0.12, 90);
  }

  fanfare() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => setTimeout(() => this.blip(n, 0.42, 'triangle', 0.13), i * 140));
  }

  toggleMute() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.value = this.enabled ? 0.5 : 0;
    return this.enabled;
  }
}
