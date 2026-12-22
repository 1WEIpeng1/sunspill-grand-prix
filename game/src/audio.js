// Sunspill Grand Prix — all sound is synthesized with WebAudio: a puttering kart
// engine that tracks speed, wind, item chimes, drift squeal and finish fanfare.
// No audio files, nothing loaded over the network.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    this.subOsc = sub;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    this.engineFilter = filter;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();

    // Wind: filtered noise, gain follows speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();
    this.noiseBuffer = buffer;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.55;
  }

  // Called every frame while racing. speedPct 0..1.3, drifting bool.
  updateEngine(speedPct, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + speedPct * 165 + (drifting ? 18 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.subOsc.frequency.setTargetAtTime(rpm / 2, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(480 + speedPct * 1500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedPct * 0.075 : 0, t, 0.09);
    this.windGain.gain.setTargetAtTime(racing ? Math.max(0, speedPct - 0.35) * 0.11 : 0, t, 0.12);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = 0, delay = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, vol, freq) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    src.stop(ctx.currentTime + dur + 0.02);
  }

  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.14); }
  pickup() { this.tone(660, 0.1, 'triangle', 0.18); this.tone(990, 0.16, 'triangle', 0.18, 0, 0.07); }
  boost() { this.noiseBurst(0.55, 0.22, 2400); this.tone(220, 0.5, 'sawtooth', 0.08, 720); }
  shieldUp() { this.tone(520, 0.35, 'sine', 0.16, 1040); }
  shieldBlock() { this.tone(1180, 0.22, 'triangle', 0.2, 700); }
  spin() { this.tone(700, 0.7, 'square', 0.1, 140); this.noiseBurst(0.5, 0.16, 900); }
  bump() { this.noiseBurst(0.14, 0.24, 500); this.tone(90, 0.16, 'sine', 0.24, 55); }
  lap() { this.tone(784, 0.14, 'triangle', 0.18); this.tone(1046, 0.24, 'triangle', 0.18, 0, 0.12); }
  finalLap() { [659, 784, 988, 1318].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.18, 0, i * 0.11)); }
  fanfare(win) {
    const notes = win ? [523, 659, 784, 1046, 784, 1046] : [392, 440, 523, 659];
    notes.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.2, 0, i * 0.16));
  }
  click() { this.tone(840, 0.06, 'triangle', 0.12); }
}
