// Gå eller kør en tur i det, man har bygget.
import * as THREE from 'three';
import { N, K, INSET, RW, FH, D4, toGrid, toWorld } from './world.js';
import { makeWalker, makeCar, makeShadow } from './life.js';

const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Ride {
  constructor(sc, game, tex) {
    this.sc = sc; this.g = game; this.tex = tex; this.active = false; this.first = false; this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.touch = null; this.lookT = null;
    const el = sc.renderer.domElement;
    el.addEventListener('pointerdown', (e) => this.down(e)); el.addEventListener('pointermove', (e) => this.move(e)); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => this.up(e));
    addEventListener('keydown', (e) => { if (this.active && !e.target.closest?.('input')) { this.keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); } }); addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { this.keys.clear(); this.release(); });
  }
  release() { this.touch = this.lookT = null; this.stick.x = this.stick.y = 0; this.g.ui?.stick(null); }
  down(e) {
    if (!this.active) return; try { this.sc.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* syntetiske events */ }
    if (!this.touch && e.clientX < innerWidth * 0.55 && e.pointerType !== 'mouse') { this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.g.ui.stick(this.touch, 0, 0); }
    else if (!this.lookT) this.lookT = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  move(e) {
    if (!this.active) return;
    if (this.touch?.id === e.pointerId) { let dx = e.clientX - this.touch.x, dy = e.clientY - this.touch.y; const m = Math.hypot(dx, dy), R = 52; if (m > R) { dx *= R / m; dy *= R / m; } this.stick.x = dx / R; this.stick.y = dy / R; this.g.ui.stick(this.touch, dx, dy); }
    else if (this.lookT?.id === e.pointerId) { this.camYaw -= (e.clientX - this.lookT.x) * 0.006; this.camPitch = clamp(this.camPitch + (e.clientY - this.lookT.y) * 0.004, -0.35, 1.1); this.lookT.x = e.clientX; this.lookT.y = e.clientY; this.free = 1.6; }
  }
  up(e) { if (this.touch?.id === e.pointerId) { this.touch = null; this.stick.x = this.stick.y = 0; this.g.ui.stick(null); } if (this.lookT?.id === e.pointerId) this.lookT = null; }

  // Nærmeste vej – ellers nærmeste farbare plet.
  spawn(x, z) {
    const w = this.g.world, [gx, gy] = toGrid(x, z); let best = null, bs = 1e9;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const road = w.isDeck(i, j), d = Math.hypot(i + 0.5 - gx, j + 0.5 - gy) + (road ? (w.kd(i, j) === K.ROAD ? 0 : 3) : 40); if (d >= bs) continue; const p = toWorld(i + 0.5, j + 0.5); if (this.blocked(p[0], p[1], 0.8)) continue; bs = d; best = [i, j, p];
    }
    return best;
  }
  start(kind) {
    this.kind = kind; this.tc = null; const c = this.g.build.cam, s = this.spawn(c.x, c.z); if (!s) return false;
    const w = this.g.world, [i, j, p] = s; this.x = p[0]; this.z = p[1]; this.v = 0; this.active = true; this.t = 0; this.free = 0; this.first = false; this.trip = this.trip || 0;
    let h = 0; for (let q = 0; q < 4; q++) if (w.roadOpen(i, j, q)) { const n = toWorld(i + 0.5 + D4[q][0], j + 0.5 + D4[q][1]); h = Math.atan2(n[0] - this.x, n[1] - this.z); break; }
    this.h = h; this.camYaw = h; this.camPitch = 0.24; this.y = this.ground(this.x, this.z); this.make(); this.intro = 1; this.from = { p: this.sc.camera.position.clone(), q: this.sc.camera.quaternion.clone() }; return true;
  }
  make() {
    if (this.obj) { this.sc.scene.remove(this.obj, this.shadow, this.beam); this.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
    const car = this.kind === 'car'; this.r = car ? 0.78 : 0.34; this.obj = car ? makeCar(this.g.carColor()) : makeWalker(); this.shadow = makeShadow(this.tex, car ? 2.7 : 1.1, car ? 4 : 1.1);
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(5, 9).rotateX(-Math.PI / 2).translate(0, 0, 5.4), new THREE.MeshBasicMaterial({ map: this.tex, color: '#ffd58c', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.beam.renderOrder = 3;
    this.sc.scene.add(this.obj, this.shadow, this.beam); this.v = 0;
  }
  switch(kind) { if (kind === this.kind) return; this.kind = kind; if (this.blocked(this.x, this.z, kind === 'car' ? 0.78 : 0.34)) { const s = this.spawn(this.x, this.z); if (s) { this.x = s[2][0]; this.z = s[2][1]; } } this.make(); }
  stop() { this.active = false; this.release(); this.sc.scene.remove(this.obj, this.shadow, this.beam); this.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.obj = null; const c = this.g.build; c.cam.x = this.x; c.cam.z = this.z; c.cam.yaw = this.camYaw + Math.PI; c.limit(); Object.assign(c.cur, { x: c.cam.x, z: c.cam.z, yaw: c.cam.yaw, dist: 26 }); }

  ground(x, z) { const g = toGrid(x, z); return this.g.world.surface(g[0], g[1]); }
  solid(x, z) {
    const w = this.g.world, [gx, gy] = toGrid(x, z), i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j; if (!w.in(i, j)) return true;
    if (w.isPortal(i, j)) { const k = INSET + 0.1, s = (d) => w.roadOpen(i, j, d); if ((u < k || u > 1 - k) && (v < k || v > 1 - k)) return true; if (!s(0) && v < k || !s(1) && u > 1 - k || !s(2) && v > 1 - k || !s(3) && u < k) return true; }
    else if (w.nf(i, j) && w.inHouse(i, j, u, v, INSET - 0.01)) return true;
    if (w.isDeck(i, j)) { if (w.water(i, j) && w.kd(i, j) === K.ROAD) { const o = (d) => w.roadOpen(i, j, d), k = RW + 0.02; if (!o(0) && v < k || !o(1) && u > 1 - k || !o(2) && v > 1 - k || !o(3) && u < k) return true; } if (w.special[w.id(i, j)] === 'fountain') { const c = toWorld(i + 0.5, j + 0.5); if (Math.hypot(x - c[0], z - c[1]) < 1.8) return true; } return false; }
    return w.surface(gx, gy) < 0.12;
  }
  blocked(x, z, r) {
    if (this.solid(x, z)) return true; for (let k = 0; k < 8; k++) if (this.solid(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r)) return true;
    const [gx, gy] = toGrid(x, z), ci = Math.floor(gx), cj = Math.floor(gy), w = this.g.world; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (w.kd(ci + a, cj + b) === K.TREE) for (const t of this.trees(ci + a, cj + b)) if (Math.hypot(t.x - x, t.z - z) < r + 0.2 * t.s) return true;
    return false;
  }
  // Træernes placering er dyr at beregne; verden er uændret under turen.
  trees(i, j) { this.tc ??= new Map(); const k = j * N + i; if (!this.tc.has(k)) this.tc.set(k, this.g.world.trees(i, j)); return this.tc.get(k); }
  step(dx, dz) {
    const y0 = this.ground(this.x, this.z), free = (x, z) => !this.blocked(x, z, this.r) && this.ground(x, z) - y0 < Math.hypot(x - this.x, z - this.z) * 1.5 + 0.03;
    if (this.blocked(this.x, this.z, this.r)) { const c = this.spawn(this.x, this.z); if (c) { this.x = c[2][0]; this.z = c[2][1]; } return true; }
    const d = Math.hypot(dx, dz); if (d < 1e-6) return true; if (free(this.x + dx, this.z + dz)) { this.x += dx; this.z += dz; return true; }
    const a = Math.atan2(dx, dz); for (const o of [0.35, -0.35, 0.75, -0.75, 1.15, -1.15]) { const m = d * Math.cos(o), nx = this.x + Math.sin(a + o) * m, nz = this.z + Math.cos(a + o) * m; if (free(nx, nz)) { this.x = nx; this.z = nz; if (this.kind === 'car') { this.h += o * Math.min(0.25, m); this.v *= 0.97; } return true; } }
    return false;
  }
  update(dt) {
    this.t += dt; const kb = this.keys, K2 = (...n) => n.some((k) => kb.has(k)); let sx = this.stick.x, sy = -this.stick.y; if (K2('w', 'arrowup')) sy = 1; if (K2('s', 'arrowdown')) sy = -1; if (K2('a', 'arrowleft')) sx = -1; if (K2('d', 'arrowright')) sx = 1;
    let m = Math.min(1, Math.hypot(sx, sy)); if (m < 0.12) m = 0; const car = this.kind === 'car', want = this.camYaw - Math.atan2(sx, sy), w = this.g.world, g = toGrid(this.x, this.z), road = w.isDeck(Math.floor(g[0]), Math.floor(g[1]));
    if (car) {
      const df = ang(want - this.h), rev = m && Math.abs(df) > 2.3, top = (road ? 10.5 : 6.5) * (rev ? -0.4 : 1) * m * (rev ? 1 : 1 - Math.min(0.5, Math.abs(df) * 0.3));
      this.v += clamp(top - this.v, -dt * (m ? 11 : 8), dt * 6.5); const st = m ? (rev ? -ang(df - Math.PI) : df) : 0; this.steer = (this.steer || 0) + (clamp(st * 1.3, -0.6, 0.6) - (this.steer || 0)) * Math.min(1, dt * 9); this.h += this.steer * clamp(this.v / 3, -1, 1) * dt * 3.4;
      if (!this.step(Math.sin(this.h) * this.v * dt, Math.cos(this.h) * this.v * dt)) { if (Math.abs(this.v) > 3) this.g.audio.bump(); this.v *= -0.2; }
    } else { const top = m * (K2('shift') || m > 0.93 ? 4.6 : 2.8); this.v += (top - this.v) * Math.min(1, dt * 9); if (m) this.h += ang(want - this.h) * Math.min(1, dt * 10); if (!this.step(Math.sin(this.h) * this.v * dt, Math.cos(this.h) * this.v * dt)) this.v = 0; }
    this.trip += Math.abs(this.v) * dt; const gy = this.ground(this.x, this.z); this.y += (gy - this.y) * Math.min(1, dt * 14); this.phase = (this.phase || 0) + this.v * dt * 3.1;
    // Hældning
    const f = car ? 0.95 : 0, s = Math.sin(this.h), c = Math.cos(this.h), yf = f && this.ground(this.x + s * f, this.z + c * f), yb = f && this.ground(this.x - s * f, this.z - c * f), pit = f ? -Math.atan2(yf - yb, 2 * f) : 0; this.pit = (this.pit || 0) + (pit - (this.pit || 0)) * Math.min(1, dt * 9);
    const o = this.obj; o.position.set(this.x, this.y + 0.04, this.z); o.rotation.set(this.pit, this.h, 0, 'YXZ'); this.shadow.position.set(this.x, this.y + 0.07, this.z); this.shadow.rotation.set(this.pit, this.h, 0, 'YXZ'); this.beam.position.set(this.x, this.y + 0.1, this.z); this.beam.rotation.set(this.pit, this.h, 0, 'YXZ');
    const night = this.sc.u.uNight.value; this.beam.material.opacity = car ? night * 0.5 : 0; this.beam.visible = car && night > 0.02;
    if (car) { for (const q of o.userData.wheels) { q.s.rotation.x += this.v * dt / 0.33; if (q.front) q.p.rotation.y = this.steer * 0.8; } o.userData.lm.emissiveIntensity = 0.3 + night; o.position.y += Math.sin(this.t * 24) * 0.006; } else { const p = o.userData.parts, a = Math.sin(this.phase) * Math.min(0.75, this.v * 0.24); p.l.rotation.x = a; p.r.rotation.x = -a; p.a.rotation.x = -a * 0.8; p.b.rotation.x = a * 0.8; o.position.y += Math.abs(Math.cos(this.phase)) * 0.045 * Math.min(1, this.v); const st = Math.floor(this.phase / Math.PI); if (st !== this.lastStep && this.v > 0.6) { this.lastStep = st; this.g.audio.step(road); } }
    // Kamera
    this.free = Math.max(0, this.free - dt); if (this.lookT) this.free = 1.6; const fwd = !(car && this.v < -0.1); if (this.v > 0.7 && !this.free && fwd) this.camYaw += ang(this.h - this.camYaw) * Math.min(1, dt * (car ? 2.3 : 1.25)); this.camPitch += this.free || this.v < 0.7 ? 0 : (0.24 - this.camPitch) * dt;
    const cam = this.sc.camera, cy = this.camYaw, head = this.y + (car ? 1.35 : 1.62), cp = Math.cos(this.camPitch), look = new THREE.Vector3(this.x, head, this.z);
    if (this.first) { o.visible = false; this.shadow.visible = false; cam.position.set(this.x, head + (car ? 0.15 : 0) , this.z); cam.rotation.set(clamp(0.18 - this.camPitch, -0.9, 0.9), cy + Math.PI, 0, 'YXZ'); this.sc.setFov(72, 78); this.dist = 0; }
    else {
      o.visible = this.shadow.visible = true; const D = car ? 8.2 : 5.6, bx = -Math.sin(cy) * cp, bz = -Math.cos(cy) * cp, by = Math.sin(this.camPitch) + 0.05; let d = D;
      for (let q = 0.8; q < D; q += 0.3) { const x = this.x + bx * q, z = this.z + bz * q, y = head + by * q, gg = toGrid(x, z), i = Math.floor(gg[0]), j = Math.floor(gg[1]); if (w.in(i, j) && (w.nf(i, j) && y < w.base(i, j) + w.nf(i, j) * FH + 1.5 && w.inHouse(i, j, gg[0] - i, gg[1] - j, INSET - 0.05) && !(w.isPortal(i, j) && y < w.base(i, j) + 2) || w.surface(gg[0], gg[1]) > y - 0.25)) { d = Math.max(1.3, q - 0.5); break; } }
      this.dist = this.dist ? this.dist + (d - this.dist) * Math.min(1, dt * (d < this.dist ? 16 : 2.5)) : d; const e = this.dist; const p = new THREE.Vector3(this.x + bx * e, head + by * e + 0.15, this.z + bz * e); look.y += 0.35;
      if (this.intro > 0) { this.intro = Math.max(0, this.intro - dt / 1.3); const k = this.intro ** 2 * (3 - 2 * this.intro); cam.position.copy(p); cam.lookAt(look); const q = cam.quaternion.clone(); cam.position.lerp(this.from.p, k); cam.quaternion.copy(q.slerp(this.from.q, k)); } else { cam.position.copy(p); cam.lookAt(look); }
      this.sc.setFov(62, 72);
    }
  }
}
