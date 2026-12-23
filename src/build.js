// Byggetilstand: panorama-kamera, berøring og værktøjer.
import * as THREE from 'three';
import { N, K, FH, MAXL, MAXF, LH, toGrid, toWorld } from './world.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Build {
  constructor(sc, game) {
    this.sc = sc; this.g = game; this.pts = new Map(); this.tool = 'house'; this.color = 0; this.mode = 'orbit'; this.enabled = true;
    this.cam = { x: 0, z: 0, yaw: 0.6, pitch: 0.36, dist: 78 }; this.cur = { ...this.cam, y: 1 }; this.vel = { yaw: 0, pitch: 0 };
    this.look = { yaw: 0, pitch: -0.12, h: 13 }; this.lookCur = { ...this.look }; this.blend = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 6 * 3), 3));
    this.mark = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0, depthTest: false, side: THREE.DoubleSide, fog: false })); this.mark.renderOrder = 9; this.mark.frustumCulled = false; sc.scene.add(this.mark); this.markT = 0;
    const el = this.el = sc.renderer.domElement;
    el.addEventListener('pointerdown', (e) => this.down(e)); el.addEventListener('pointermove', (e) => this.move(e));
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => this.up(e, n === 'pointercancel'));
    el.addEventListener('wheel', (e) => { if (!this.enabled) return; e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -80, 80) * 0.004)); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  zoom(f) { if (this.mode === 'orbit') this.cam.dist = clamp(this.cam.dist * f, 16, 175); else this.look.h = clamp(this.look.h * f, 3, 46); }
  pan(dx, dy) {
    const pano = this.mode === 'pano', k = pano ? 0.09 : this.cur.dist * 0.0021, yaw = pano ? this.look.yaw : this.cam.yaw, s = Math.sin(yaw), c = Math.cos(yaw);
    this.cam.x -= (dx * c + dy * s * 1.5) * k; this.cam.z -= (-dx * s + dy * c * 1.5) * k; this.limit();
  }
  limit() { const m = Math.hypot(this.cam.x, this.cam.z), R = 92; if (m > R) { this.cam.x *= R / m; this.cam.z *= R / m; } }
  down(e) {
    if (!this.enabled) return;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* syntetiske events */ }
    this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.vel.yaw = this.vel.pitch = 0;
    if (this.pts.size === 1) {
      this.start = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, pan: e.button === 2 || e.shiftKey }; this.painting = null;
      const hit = this.pick(e.clientX, e.clientY); if (hit) this.showMark(hit);
      clearTimeout(this.hold);
      if (!this.start.pan) this.hold = setTimeout(() => { if (this.pts.size === 1 && !this.start.moved) this.beginPaint(); }, 300);
    } else { clearTimeout(this.hold); this.endPaint(); this.start.moved = true; this.markT = 0; this.gest = this.gesture(); }
  }
  gesture() { const [a, b] = [...this.pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), r: Math.atan2(b.y - a.y, b.x - a.x) }; }
  move(e) {
    const p = this.pts.get(e.pointerId); if (!p || !this.enabled) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (this.pts.size >= 2) {
      const n = this.gesture(), o = this.gest; this.pan(n.x - o.x, n.y - o.y); this.zoom(o.d / n.d);
      let dr = n.r - o.r; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); if (this.mode === 'orbit') this.cam.yaw += dr; else this.look.yaw += dr; this.gest = n; return;
    }
    if (this.painting) { this.paintAt(e.clientX, e.clientY); return; }
    if (!this.start.moved) { if (Math.hypot(p.x - this.start.x, p.y - this.start.y) < 9) return; this.start.moved = true; clearTimeout(this.hold); this.markT = 0; }
    if (this.start.pan) { this.pan(dx, dy); return; }
    const k = 0.0052;
    if (this.mode === 'orbit') { this.cam.yaw -= dx * k; this.cam.pitch = clamp(this.cam.pitch + dy * k * 0.8, 0.1, 1.35); this.vel.yaw = -dx * k; this.vel.pitch = 0; }
    else { this.look.yaw += dx * 0.0042; this.look.pitch = clamp(this.look.pitch + dy * 0.0036, -1.1, 0.5); this.vel.yaw = dx * 0.0042; }
  }
  up(e, cancel) {
    if (!this.pts.has(e.pointerId)) return; this.pts.delete(e.pointerId); clearTimeout(this.hold);
    if (this.painting) { this.endPaint(); return; }
    if (this.pts.size) { if (this.pts.size >= 2) this.gest = this.gesture(); return; }
    if (cancel || !this.enabled || !this.start || this.start.moved || this.start.pan) return;
    const hit = this.pick(e.clientX, e.clientY); if (hit) this.g.apply([hit]);
  }
  beginPaint() { this.painting = new Set(); this.g.beginStroke(); navigator.vibrate?.(12); this.paintAt(this.start.x, this.start.y); }
  paintAt(x, y) {
    const h = this.pick(x, y); if (!h) return; const last = this.lastPaint, list = [];
    // Udfyld huller, når fingeren bevæger sig hurtigt
    if (last && this.painting.size) { const n = Math.max(Math.abs(h[0] - last[0]), Math.abs(h[1] - last[1])); if (n < 7) for (let k = 1; k < n; k++) list.push([Math.round(last[0] + (h[0] - last[0]) * k / n), Math.round(last[1] + (h[1] - last[1]) * k / n)]); }
    list.push(h); this.lastPaint = h; const fresh = list.filter(([i, j]) => { const k = j * N + i; if (this.painting.has(k)) return false; this.painting.add(k); return true; });
    this.showMark(h); if (fresh.length) this.g.apply(fresh, true);
  }
  endPaint() { if (this.painting) { this.painting = null; this.lastPaint = null; this.g.endStroke(); } }

  // Følg strålen gennem gitteret, til den rammer jord, vand eller hus.
  pick(px, py) {
    const r = this.el.getBoundingClientRect(), c = this.sc.camera, w = this.g.world;
    const v = new THREE.Vector3((px - r.left) / r.width * 2 - 1, -(py - r.top) / r.height * 2 + 1, 0.5).unproject(c).sub(c.position).normalize(), o = c.position;
    let t = o.y > 48 && v.y < 0 ? (48 - o.y) / v.y : 0;
    for (; t < 420; t += 0.3) {
      const y = o.y + v.y * t; if (y < -0.1) t = Math.max(0, (0 - o.y) / v.y); const x = o.x + v.x * t, z = o.z + v.z * t;
      if (Math.abs(x) > N * 3 || Math.abs(z) > N * 3) { if (y < 0) return null; continue; }
      const [gx, gy] = toGrid(x, z), i = Math.floor(gx), j = Math.floor(gy); if (!w.in(i, j)) { if (y < 0) return null; continue; }
      const n = w.nf(i, j); if (n && y < w.base(i, j) + n * FH + 1.1 && w.inHouse(i, j, gx - i, gy - j)) return [i, j];
      if (y <= Math.max(0, w.surface(gx, gy))) return [i, j];
    }
    return null;
  }
  showMark([i, j]) {
    const w = this.g.world, p = this.mark.geometry.attributes.position, y = (u, v) => Math.max(0.05, w.surface(Math.min(N - 0.001, i + u * 0.998 + 0.001), Math.min(N - 0.001, j + v * 0.998 + 0.001))) + 0.12; let q = 0;
    const P = (u, v) => { const [x, z] = toWorld(i + u, j + v); p.setXYZ(q++, x, y(u, v), z); }, t = 0.06;
    for (let s = 0; s < 4; s++) for (let k = 0; k < 4; k++) { const a = k / 4, b = (k + 1) / 4, f = (e, d) => (s === 0 ? [e, d] : s === 1 ? [1 - d, e] : s === 2 ? [1 - e, 1 - d] : [d, 1 - e]); P(...f(a, 0)); P(...f(b, 0)); P(...f(b, t)); P(...f(a, 0)); P(...f(b, t)); P(...f(a, t)); }
    p.needsUpdate = true; this.markT = 1;
  }
  setMode(m) { this.mode = m; if (m === 'pano') { this.look.yaw = this.cam.yaw; this.look.pitch = -0.14; } else this.cam.yaw = this.look.yaw; this.vel.yaw = 0; }
  eye() { const g = toGrid(this.cur.x, this.cur.z); return new THREE.Vector3(this.cur.x, Math.max(0, this.topAt(...g)) + this.lookCur.h, this.cur.z); }
  topAt(gx, gy) { const w = this.g.world, i = Math.floor(gx), j = Math.floor(gy); if (!w.in(i, j)) return 0; return w.nf(i, j) ? w.base(i, j) + w.nf(i, j) * FH + 2 : w.surface(gx, gy); }
  update(dt) {
    const c = this.cam, u = this.cur, k = 1 - Math.exp(-dt * 13), L = this.look, l = this.lookCur;
    if (!this.pts.size && Math.abs(this.vel.yaw) > 1e-4) { if (this.mode === 'orbit') c.yaw += this.vel.yaw; else L.yaw += this.vel.yaw; this.vel.yaw *= Math.exp(-dt * 4.5); }
    for (const q of ['x', 'z', 'yaw', 'pitch', 'dist']) u[q] += (c[q] - u[q]) * k; for (const q of ['yaw', 'pitch', 'h']) l[q] += (L[q] - l[q]) * k;
    const g = toGrid(u.x, u.z), w = this.g.world, ty = Math.max(0.5, w.surface(g[0], g[1])) + 1.5; u.y += (ty - u.y) * k * 0.5;
    this.blend += ((this.mode === 'pano' ? 1 : 0) - this.blend) * (1 - Math.exp(-dt * 5)); const b = this.blend, cam = this.sc.camera;
    const cp = Math.cos(u.pitch), pos = new THREE.Vector3(u.x + Math.sin(u.yaw) * cp * u.dist, u.y + Math.sin(u.pitch) * u.dist, u.z + Math.cos(u.yaw) * cp * u.dist);
    const pg = toGrid(pos.x, pos.z); pos.y = Math.max(pos.y, this.topAt(...pg) + 2.5);
    // Sigt lidt over målet, så horisonten og bjergene altid er med i billedet
    const tgt = new THREE.Vector3(u.x, u.y + u.dist * 0.1 * Math.max(0, 1 - u.pitch), u.z), q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, tgt, new THREE.Vector3(0, 1, 0)));
    if (b > 0.002) { const ey = this.eye(); this.eyeY = this.eyeY === undefined ? ey.y : this.eyeY + (ey.y - this.eyeY) * k * 0.4; ey.y = this.eyeY; pos.lerp(ey, b); q1.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(l.pitch, l.yaw, 0, 'YXZ')), b); } else this.eyeY = undefined;
    cam.position.copy(pos); cam.quaternion.copy(q1); this.sc.setFov(44 + b * 26, 62 + b * 14);
    if (this.painting) this.markT = 1; else if (!this.pts.size) this.markT = Math.max(0, this.markT - dt * 3.5); this.mark.material.opacity = this.markT * 0.85; this.mark.visible = this.markT > 0.01;
  }
}

// Udfører et værktøj på ét felt. Returnerer null hvis intet skete.
export function applyTool(w, tool, color, i, j) {
  const k = w.id(i, j), f = w.floors[k], kd = w.kind[k];
  switch (tool) {
    case 'house':
      if (f.length >= MAXF) return null;
      if (!f.length) { if (kd === K.ROAD) { w.floors[k] = [color, color]; return 'new'; } w.kind[k] = 0; w.variant[k] = 0; w.floors[k] = [color]; return 'new'; }
      f.push(color); return 'add';
    case 'road': case 'plaza': { const v = tool === 'road' ? K.ROAD : K.PLAZA; if (f.length || kd === v) return null; w.kind[k] = v; w.variant[k] = 0; return 'new'; }
    case 'tree': case 'field': { const v = tool === 'tree' ? K.TREE : K.FIELD; if (f.length) return null; if (kd === v) w.variant[k] = (w.variant[k] + 1) % 4; else { w.kind[k] = v; w.variant[k] = 0; } return 'new'; }
    case 'raise': if (w.level[k] >= MAXL) return null; w.level[k]++; return 'land';
    case 'lower': if (!w.level[k]) return null; w.level[k]--; return 'dig';
    case 'erase':
      if (f.length) { f.pop(); if (kd === K.ROAD && f.length < 2) w.floors[k] = []; return 'del'; }
      if (kd) { w.kind[k] = 0; w.variant[k] = 0; return 'del'; } return null;
  }
  return null;
}
export { LH };
