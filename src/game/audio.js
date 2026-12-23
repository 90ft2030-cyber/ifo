// Everything is synthesised. The context starts on the first user gesture.
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19]; // minor pentatonic
const hz = (n) => 146.83 * 2 ** (n / 12);

export class Sound {
  constructor(settings) { this.set = settings; this.ctx = null; this.next = 0; this.note = 4; this.beat = 0; this.tension = 0; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain();
      const comp = c.createDynamicsCompressor();
      this.master.connect(comp).connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.55; this.sfx.connect(this.master);
      this.music = c.createGain(); this.music.gain.value = 0.22;
      const echo = c.createDelay(1), fb = c.createGain();
      echo.delayTime.value = 0.42; fb.gain.value = 0.38;
      this.music.connect(this.master); this.music.connect(echo); echo.connect(fb).connect(echo); fb.connect(this.master);
      const n = this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.#drone(); this.apply();
      c.resume?.().catch(() => {});
    } catch { this.ctx = null; }
  }
  apply() { if (this.ctx) this.master.gain.setTargetAtTime(this.set.sound ? this.set.volume ?? 0.8 : 0, this.ctx.currentTime, 0.04); }
  suspend(off) { if (this.ctx) (off ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }

  #drone() {
    const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 260; g.gain.value = 0.16;
    for (const f of [73.4, 73.9, 110.2]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); }
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 110;
    lfo.connect(lg).connect(lp.frequency); lfo.start(); lp.connect(g).connect(this.music);
  }
  tone(f, to, dur, vol, type = 'sine', delay = 0, bus = this.sfx) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(f, to, dur, vol, q = 1, delay = 0, type = 'bandpass') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  play(id) {
    if (!this.ctx || !this.set.sound) return;
    const T = (...a) => this.tone(...a), N = (...a) => this.noise(...a), v = 0.94 + Math.random() * 0.12;
    switch (id) {
      case 'swing0': case 'swing1': N(900 * v, 3400, 0.17, 0.5, 1.6); break;
      case 'swing2': N(500 * v, 4200, 0.28, 0.7, 1.4); break;
      case 'hit': T(190 * v, 55, 0.13, 0.8, 'triangle'); N(2600, 700, 0.09, 0.6, 0.8); break;
      case 'crit': T(240 * v, 50, 0.2, 0.9, 'triangle'); T(1500, 900, 0.25, 0.16, 'square'); N(3800, 700, 0.14, 0.7, 0.7); break;
      case 'hurt': T(130, 45, 0.22, 0.9, 'sawtooth'); N(600, 200, 0.16, 0.6); break;
      case 'warn': T(620, 500, 0.1, 0.12, 'square'); break;
      case 'boom': T(95, 28, 0.6, 1, 'sine'); N(700, 70, 0.55, 0.9, 0.5, 0, 'lowpass'); break;
      case 'jump': N(500, 1300, 0.14, 0.22); break;
      case 'jump2': N(700, 2600, 0.24, 0.35, 2); T(440, 880, 0.16, 0.12); break;
      case 'clang': T(1900 * v, 1300, 0.12, 0.22, 'square'); N(5200, 2400, 0.1, 0.5, 2); break;
      case 'parry': T(2600, 2300, 0.5, 0.3, 'triangle'); T(3900, 3500, 0.4, 0.14, 'sine'); N(7000, 2500, 0.16, 0.8, 1.2); T(120, 50, 0.2, 0.7); break;
      case 'dodge': N(600 * v, 2200, 0.2, 0.4, 1.2); break;
      case 'witch': T(1400, 220, 0.7, 0.3, 'sine'); N(4000, 300, 0.6, 0.4, 2); break;
      case 'shatter': T(170, 40, 0.35, 0.9, 'triangle'); N(5200, 900, 0.3, 0.8, 0.8); T(980, 420, 0.25, 0.2, 'square'); break;
      case 'howl': T(300, 620, 0.5, 0.35, 'sawtooth'); T(620, 380, 0.6, 0.3, 'sawtooth', 0.45); break;
      case 'land': T(100, 50, 0.1, 0.4); break;
      case 'splash': N(1500, 350, 0.4, 0.5, 0.6); break;
      case 'fly': N(300, 2500, 0.6, 0.5, 1.5); T(220, 660, 0.5, 0.2, 'triangle'); break;
      case 'kill': T(330, 110, 0.3, 0.35, 'triangle'); T(740, 1480, 0.24, 0.12, 'sine', 0.06); break;
      case 'pick': [0, 4, 7, 12].forEach((n, i) => T(660 * 2 ** (n / 12), 660 * 2 ** (n / 12), 0.35, 0.22, 'sine', i * 0.07)); break;
      case 'ring': [12, 19, 24].forEach((n, i) => T(hz(n + 12), hz(n + 12), 0.9, 0.2, 'triangle', i * 0.09)); break;
      case 'ui': T(520, 660, 0.06, 0.16, 'triangle'); break;
      case 'deny': T(180, 140, 0.12, 0.25, 'square'); break;
      case 'talk': T(330 * v, 300, 0.05, 0.12, 'triangle'); break;
      case 'quest': [7, 12, 15, 19].forEach((n, i) => T(hz(n + 12), hz(n + 12), 0.7, 0.22, 'triangle', i * 0.12)); break;
      case 'break': T(55, 220, 1.1, 0.8, 'sawtooth'); N(200, 5000, 1.1, 0.6, 0.8); T(80, 25, 1.2, 1, 'sine', 1.0); N(4000, 200, 1.2, 0.7, 0.5, 1.0, 'lowpass');
        [0, 7, 12, 15, 19, 24].forEach((n, i) => T(hz(n + 12), hz(n + 12), 1.6, 0.2, 'triangle', 1.0 + i * 0.07)); break;
      case 'death': T(220, 40, 1.4, 0.7, 'sawtooth'); break;
      case 'roar': T(110 * v, 48, 1.1, 0.8, 'sawtooth'); T(83, 40, 1.2, 0.6, 'square'); N(500, 120, 1, 0.6, 0.7); break;
      case 'time': for (let i = 0; i < 6; i++) T(i % 2 ? 900 : 1250, 850, 0.06, 0.35, 'square', i * 0.16); T(700, 90, 1.1, 0.4, 'sine'); break;
      case 'earth': for (let i = 0; i < 6; i++) { T(110 - i * 6, 35, 0.25, 0.7, 'triangle', i * 0.07); N(500, 90, 0.2, 0.5, 0.6, i * 0.07); } break;
      case 'storm': N(250, 1300, 1.6, 0.8, 3); N(900, 300, 2.6, 0.5, 2, 1.2); break;
      case 'demon': T(70, 160, 0.7, 0.8, 'sawtooth'); T(74, 150, 0.8, 0.6, 'square'); N(300, 2000, 0.7, 0.5); break;
      case 'light': T(2400, 500, 0.45, 0.35, 'sawtooth'); N(6000, 1800, 0.5, 0.6, 0.8); T(1200, 2400, 0.4, 0.2); break;
      case 'void': T(900, 60, 0.32, 0.6, 'sine'); N(3000, 150, 0.35, 0.5, 2); T(60, 30, 0.4, 0.7, 'sine', 0.06); break;
    }
  }
  /** Sparse plucks over the drone; low drums while a boss is fighting. */
  update(tension) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.set.sound) return;
    if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.3;
    while (this.next < c.currentTime + 0.2) {
      const d = this.next - c.currentTime, step = tension ? 0.29 : 0.62;
      if (Math.random() < (tension ? 0.5 : 0.42)) {
        this.note = Math.max(0, Math.min(SCALE.length - 1, this.note + Math.floor(Math.random() * 5) - 2));
        const f = hz(SCALE[this.note]);
        this.tone(f, f * 0.998, 1.5, 0.32, 'triangle', Math.max(0, d), this.music);
        this.tone(f * 2, f * 2, 0.5, 0.08, 'sine', Math.max(0, d), this.music);
      }
      if (tension && this.beat % 4 !== 3) this.tone(this.beat % 4 ? 82 : 98, 40, 0.24, this.beat % 4 ? 0.55 : 0.95, 'sine', Math.max(0, d), this.music);
      this.beat++; this.next += step;
    }
  }
}
