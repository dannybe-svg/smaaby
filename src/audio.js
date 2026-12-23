// Små syntetiserede lyde og en stille, generativ melodi.
const SC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
export class Audio2 {
  constructor() { this.on = localStorage.getItem('smaaby.sound') !== '0'; }
  init() {
    if (this.c) { if (this.c.state !== 'running') this.c.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.c = new A(); this.m = c.createGain(); this.m.gain.value = this.on ? 0.8 : 0; this.m.connect(c.destination);
    const d = c.createDelay(1), f = c.createGain(), lp = c.createBiquadFilter(); d.delayTime.value = 0.34; f.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 1900; this.fx = c.createGain(); this.fx.gain.value = 0.5; this.fx.connect(d); d.connect(lp); lp.connect(f); f.connect(d); lp.connect(this.m);
    const n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); let l = 0; for (let k = 0; k < n; k++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.03; x[k] = l * 3; } this.nb = b;
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; const g = c.createGain(); g.gain.value = 0.045; const o = c.createOscillator(), og = c.createGain(); o.frequency.value = 0.11; og.gain.value = 0.028; o.connect(og); og.connect(g.gain); s.connect(g); g.connect(this.m); s.start(); o.start(); this.next = c.currentTime + 1.5;
  }
  toggle() { this.on = !this.on; localStorage.setItem('smaaby.sound', this.on ? '1' : '0'); this.init(); if (this.c) this.m.gain.setTargetAtTime(this.on ? 0.8 : 0, this.c.currentTime, 0.05); return this.on; }
  suspend(v) { if (this.c) (v ? this.c.suspend() : this.c.resume()).catch(() => {}); }
  tone(f, { t = 0, a = 0.005, d = 0.3, v = 0.2, type = 'sine', to, wet } = {}) { if (!this.c || !this.on) return; const c = this.c, s = c.currentTime + t, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d * 0.6); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + a + d); o.connect(g); g.connect(this.m); if (wet) g.connect(this.fx); o.start(s); o.stop(s + a + d + 0.05); }
  noise(d, v, fr, q = 1) { if (!this.c || !this.on) return; const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.nb; f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(this.m); s.start(t, Math.random() * 2, d + 0.05); }
  act(k, h = 0) { const n = 220 * 2 ** (SC[Math.min(9, h)] / 12); if (k === 'del') { this.tone(330, { to: 130, d: 0.18, v: 0.2 }); this.noise(0.12, 0.35, 900); } else if (k === 'land' || k === 'dig') { this.noise(0.22, 0.7, k === 'land' ? 420 : 260); this.tone(k === 'land' ? 130 : 95, { to: k === 'land' ? 180 : 60, d: 0.2, v: 0.25 }); } else { this.tone(n * 1.9, { to: n, d: 0.2, v: 0.28 }); this.tone(n * 2, { t: 0.03, d: 0.5, v: 0.07, type: 'triangle', wet: 1 }); this.noise(0.07, 0.4, 1500); } }
  nope() { this.tone(170, { d: 0.12, v: 0.12, type: 'triangle' }); }
  find() { [0, 4, 7, 12, 16].forEach((s, k) => this.tone(523 * 2 ** (s / 12), { t: k * 0.09, d: 0.8, v: 0.11, type: 'triangle', wet: 1 })); }
  step(hard) { this.noise(0.06, 0.16, hard ? 1300 : 600); }
  bump() { this.tone(120, { to: 60, d: 0.16, v: 0.25 }); this.noise(0.1, 0.4, 500); }
  horn() { for (const f of [349, 440]) { this.tone(f, { d: 0.13, v: 0.09, type: 'square' }); this.tone(f, { t: 0.18, d: 0.26, v: 0.09, type: 'square' }); } }
  bell() { this.tone(1568, { d: 0.7, v: 0.12, wet: 1 }); this.tone(2093, { t: 0.12, d: 0.8, v: 0.09, wet: 1 }); }
  music(night) { const c = this.c; if (!c || !this.on || c.state !== 'running') return; if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.5; if (c.currentTime < this.next - 0.1) return; const r = night ? 196 : 262, t = this.next - c.currentTime; const n = SC[Math.floor(Math.random() * 8)]; this.tone(r * 2 ** (n / 12), { t: Math.max(0, t), a: 0.02, d: 2.2, v: 0.045, type: 'triangle', wet: 1 }); if (Math.random() < 0.28) this.tone(r / 2 * 2 ** (SC[Math.floor(Math.random() * 4)] / 12), { t: Math.max(0, t), a: 0.4, d: 4, v: 0.05, wet: 1 }); this.next += [0.6, 0.9, 1.2, 1.8, 2.8][Math.floor(Math.random() * 5)]; }
}
