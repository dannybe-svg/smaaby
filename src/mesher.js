// Bygger geometri for én chunk af verden. Al autotiling af huse, tage, veje og natur ligger her.
import * as THREE from 'three';
import { N, FH, INSET as I, RW, DECK, LH, K, D4, DIAG, D8, hash, noise, toWorld } from './world.js';

export const CH = 4, NC = N / CH;
export const WALLS = [
  ['#f2b33d', 'Skagengul'], ['#d9583b', 'Teglrød'], ['#f4ecdc', 'Kalkhvid'], ['#5fa8a0', 'Havgrøn'], ['#e88f7a', 'Koral'],
  ['#5b86b8', 'Fjordblå'], ['#ec9a3c', 'Rav'], ['#8aa35c', 'Mos'], ['#a86f86', 'Lyng'], ['#4b5563', 'Tjæresort'],
];
const ROOFS = ['#c4553a', '#4d5a68', '#b84a34', '#c96a44', '#465463', '#a9503c', '#56616b', '#8c4a3a', '#4a505e', '#b5563f'];
// Materiale-id'er som shaderen bruger til mønstre.
export const M = { PLAIN: 0, PLASTER: 1, ROOF: 2, COBBLE: 3, GRASS: 4, GLASS: 5, LEAF: 6, PLANK: 7, STONE: 8, CROP: 9 };

const cache = new Map();
function col(h) {
  let c = cache.get(h);
  if (!c) { const t = new THREE.Color(h); c = [t.r, t.g, t.b]; cache.set(h, c); }
  return c;
}
const mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.k = []; this.kx = 9999; this.kz = 9999; }
  tri(a, b, c, co, m = 0, sa = 1, sb = 1, sc = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-7) return;
    nx /= l; ny /= l; nz /= l;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(co[0] * sa, co[1] * sa, co[2] * sa, co[0] * sb, co[1] * sb, co[2] * sb, co[0] * sc, co[1] * sc, co[2] * sc);
    this.m.push(m, m, m);
    this.k.push(this.kx, this.kz, this.kx, this.kz, this.kx, this.kz);
  }
  // Vendt opad (til tage og jord), uanset rækkefølge.
  up(a, b, c, co, m, sa, sb, sc) {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) this.tri(a, b, c, co, m, sa, sb, sc); else this.tri(a, c, b, co, m, sa, sc, sb);
  }
  // a,b nederst - c,d øverst. Bunden mørknes let for blød jordkontakt.
  quad(a, b, c, d, co, m = 0, lo = 1, hi = 1) { this.tri(a, b, c, co, m, lo, lo, hi); this.tri(a, c, d, co, m, lo, hi, hi); }
  flat(a, b, c, d, co, m = 0) { this.up(a, b, c, co, m); this.up(a, c, d, co, m); }
  // Udadvendt flade omkring et centrum
  out(a, b, c, d, cx, cz, co, m = 0, lo = 1, hi = 1) {
    const nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]);
    const nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const mx = (a[0] + b[0]) / 2 - cx, mz = (a[2] + b[2]) / 2 - cz;
    if (nx * mx + nz * mz >= 0) this.quad(a, b, c, d, co, m, lo, hi); else this.quad(b, a, d, c, co, m, lo, hi);
  }
  // Kasse drejet om y
  box(x, y, z, w, h, d, co, m = 0, rot = 0) {
    const s = Math.sin(rot), c = Math.cos(rot), P = (a, b, e) => [x + a * w / 2 * c + b * d / 2 * s, y + e * h, z - a * w / 2 * s + b * d / 2 * c];
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4]; this.out(P(...a, 0), P(...b, 0), P(...b, 1), P(...a, 1), x, z, co, m, 0.88, 1); }
    this.flat(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), co, m);
  }
  cyl(x, z, y0, y1, r0, r1, seg, co, m = 0, cap = false, lo = 1) {
    for (let k = 0; k < seg; k++) {
      const a = k / seg * 6.2832, b = (k + 1) / seg * 6.2832;
      const p = (t, r, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      this.out(p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1), x, z, co, m, lo, 1);
      if (cap) this.up(p(a, r1, y1), p(b, r1, y1), [x, y1, z], co, m);
    }
  }
  blob(x, y, z, r, ry, co, m = 0, seed = 0, seg = 7) {
    const rows = [[-0.85, 0.5], [-0.25, 0.97], [0.4, 0.9], [0.85, 0.5]];
    const pt = (q, k) => {
      k = ((k % seg) + seg) % seg;
      const j = 0.88 + hash(q, k, seed) * 0.24, t = (k + (q & 1) * 0.5) / seg * 6.2832;
      return [x + Math.cos(t) * r * rows[q][1] * j, y + rows[q][0] * ry, z + Math.sin(t) * r * rows[q][1] * j];
    };
    const sh = [0.68, 0.84, 1, 1.08];
    const T = (a, b, c, s0, s1, s2) => {
      const mx = (a[0] + b[0] + c[0]) / 3 - x, my = (a[1] + b[1] + c[1]) / 3 - y, mz = (a[2] + b[2] + c[2]) / 3 - z;
      const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (nx * mx + ny * my + nz * mz >= 0) this.tri(a, b, c, co, m, s0, s1, s2); else this.tri(a, c, b, co, m, s0, s2, s1);
    };
    for (let k = 0; k < seg; k++) {
      for (let q = 0; q < 3; q++) {
        const o = q & 1, a = pt(q, k), b = pt(q, k + 1), c = pt(q + 1, k + o), d = pt(q + 1, k + o + (o ? 0 : 0) + 1);
        if (o) { T(a, b, pt(q + 1, k + 1), sh[q], sh[q], sh[q + 1]); T(a, pt(q + 1, k), pt(q + 1, k + 1), sh[q], sh[q + 1], sh[q + 1]); }
        else { T(a, b, c, sh[q], sh[q], sh[q + 1]); T(b, c, d, sh[q], sh[q + 1], sh[q + 1]); }
      }
      T(pt(3, k), pt(3, k + 1), [x, y + ry, z], sh[3], sh[3], 1.12);
      T(pt(0, k), pt(0, k + 1), [x, y - ry, z], sh[0], sh[0], 0.62);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(this.m), 1));
    g.setAttribute('aCell', new THREE.BufferAttribute(new Float32Array(this.k), 2));
    g.computeBoundingSphere();
    return g;
  }
}

// En mur mellem to verdenspunkter med udadrettet normal; bruges til at hænge detaljer på.
class Wall {
  constructor(g, A, B, inside) {
    this.g = g; this.A = A;
    const dx = B[0] - A[0], dz = B[2] - A[2];
    this.len = Math.hypot(dx, dz); this.dx = dx / this.len; this.dz = dz / this.len;
    this.nx = this.dz; this.nz = -this.dx;
    if ((A[0] - inside[0]) * this.nx + (A[2] - inside[2]) * this.nz < 0) { this.nx *= -1; this.nz *= -1; }
  }
  p(s, y, d) { return [this.A[0] + this.dx * s + this.nx * d, y, this.A[2] + this.dz * s + this.nz * d]; }
  face(s0, s1, y0, y1, d, co, m, lo = 1, hi = 1) {
    const a = this.p(s0, y0, d), c = this.p((s0 + s1) / 2, 0, d - 1);
    this.g.out(a, this.p(s1, y0, d), this.p(s1, y1, d), this.p(s0, y1, d), c[0], c[2], co, m, lo, hi);
  }
  box(s0, s1, y0, y1, d, co, m = 0) {
    const g = this.g, P = (s, y, e) => this.p(s, y, e);
    this.face(s0, s1, y0, y1, d, co, m);
    g.quad(P(s0, y0, 0), P(s0, y0, d), P(s0, y1, d), P(s0, y1, 0), mul(co, 0.9), m);
    g.quad(P(s1, y0, d), P(s1, y0, 0), P(s1, y1, 0), P(s1, y1, d), mul(co, 0.9), m);
    g.flat(P(s0, y1, 0), P(s1, y1, 0), P(s1, y1, d), P(s0, y1, d), co, m);
  }
  window(s, y, w, h, lit, frame, o = {}) {
    this.box(s - w / 2 - 0.09, s + w / 2 + 0.09, y - 0.09, y + h + 0.09, 0.05, frame);
    this.face(s - w / 2, s + w / 2, y, y + h, 0.06, col('#6f93a6'), M.GLASS + lit * 0.9);
    this.face(s - 0.03, s + 0.03, y, y + h, 0.07, frame, 0);
    this.face(s - w / 2, s + w / 2, y + h * 0.6, y + h * 0.6 + 0.06, 0.07, frame, 0);
    if (o.shutter) for (const q of [-1, 1]) { const c = s + q * (w / 2 + 0.28); this.box(c - 0.16, c + 0.16, y - 0.05, y + h + 0.05, 0.06, o.shutter); }
    if (o.flowers) {
      this.box(s - w / 2 - 0.05, s + w / 2 + 0.05, y - 0.32, y - 0.1, 0.26, col('#7b5338'));
      for (let k = 0; k < 4; k++) { const p = this.p(s - w / 2 + 0.1 + k * (w - 0.2) / 3, y - 0.03, 0.16); this.g.box(p[0], p[1] - 0.09, p[2], 0.2, 0.2, 0.2, col(k & 1 ? '#5c8a4a' : o.flowers)); }
    }
  }
}

const litOf = (a, b, c) => (hash(a, b, c) < 0.62 ? 0.45 + hash(a, b, c + 1) * 0.55 : 0);

export function buildChunk(w, cx, cy) {
  const g = new Geo(), fx = [];
  for (let j = cy * CH; j < (cy + 1) * CH; j++) for (let i = cx * CH; i < (cx + 1) * CH; i++) {
    const c = toWorld(i + 0.5, j + 0.5);
    g.kx = 9999; g.kz = 9999;
    ground(g, w, i, j, fx);
    g.kx = c[0]; g.kz = c[1];
    const n = w.nf(i, j), kd = w.kd(i, j), sp = w.special[w.id(i, j)];
    if (n) {
      if (sp === 'lighthouse') lighthouse(g, w, i, j, fx);
      else if (sp === 'mill') mill(g, w, i, j, fx);
      else house(g, w, i, j, fx, sp);
    } else if (kd === K.TREE) nature(g, w, i, j, fx, sp);
    else if (kd === K.FIELD) field(g, w, i, j, fx);
    else if (kd === K.PLAZA) plaza(g, w, i, j, fx, sp);
    else if (kd === 0) wild(g, w, i, j, fx, sp);
    if (kd === K.ROAD) roadProps(g, w, i, j, fx);
  }
  return { geometry: g.build(), fx };
}

const GR = [['#8fb25a', '#a4bf62'], ['#86aa58', '#9dba62'], ['#7fa35a', '#95b266'], ['#7d9a62', '#94a56b'], ['#8a9a72', '#9aa07c'], ['#98a08a', '#a7aa95']];
function groundColor(w, i, j, u, v, y) {
  const n = noise((i + u) * 0.55, (j + v) * 0.55, 4);
  const p = GR[Math.max(0, Math.min(5, w.lv(i, j) - 1))];
  let c = mix(col(p[0]), col(p[1]), n);
  if (y < 0.62) c = mix(col('#ecd9a4'), c, Math.max(0, (y - 0.42) / 0.2));
  if (y < -0.2) c = col('#cdbd8c');
  return c;
}
function ground(g, w, i, j, fx) {
  const deck = w.isDeck(i, j), wet = w.water(i, j), kd = w.kd(i, j);
  const P = (u, v, dk) => { const q = toWorld(i + u, j + v); return [q[0], w.height(i + u, j + v, dk), q[1]]; };
  const steepCol = col('#a39a8a');
  if (!deck || wet) {
    const field = kd === K.FIELD && !wet, court = w.special[w.id(i, j)] === 'court';
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const q = [P(a / 2, b / 2), P(a / 2 + 0.5, b / 2), P(a / 2 + 0.5, b / 2 + 0.5), P(a / 2, b / 2 + 0.5)];
      const y = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4, span = Math.max(...q.map((p) => p[1])) - Math.min(...q.map((p) => p[1]));
      const tint = (k) => {
        const uu = [a, a + 1, a + 1, a][k] / 2, vv = [b, b, b + 1, b + 1][k] / 2;
        let c = groundColor(w, i, j, uu, vv, q[k][1]);
        if (field) c = mix(c, col('#8a6b48'), 0.35);
        if (court) c = col('#c9b79b');
        return y > 0.3 ? mix(c, steepCol, Math.max(0, Math.min(0.9, (span - 1.5) / 1.6))) : c;
      };
      const m = court ? M.COBBLE : y < 0.45 || span > 2.2 ? M.PLAIN : M.GRASS;
      const t = [0, 1, 2, 3].map(tint);
      const tr = (A, B, C) => { const s = g.c.length; g.up(q[A], q[B], q[C], [1, 1, 1], m); if (g.c.length === s) return; paint(g, s, [q[A], q[B], q[C]], [t[A], t[B], t[C]]); };
      tr(0, 1, 2); tr(0, 2, 3);
    }
  }
  if (!deck) return;
  const plaza = kd === K.PLAZA, open = [0, 1, 2, 3].map((s) => w.roadOpen(i, j, s));
  const lines = [0, RW, 0.5, 1 - RW, 1], wood = wet && plaza;
  const pave = (a, b) => {
    if (plaza) return true;
    const sx = a === 0 ? 3 : a === 3 ? 1 : -1, sy = b === 0 ? 0 : b === 3 ? 2 : -1;
    if (sx < 0 && sy < 0) return true;
    if (sx >= 0 && sy >= 0) return open[sx] && open[sy] && w.isDeck(i + D4[sx][0], j + D4[sy][1]);
    return open[sx >= 0 ? sx : sy];
  };
  const stone = col('#b9ab97'), road = col(plaza ? '#d6c3a5' : '#c2b09a');
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
    const on = pave(a, b);
    if (!on && wet) continue;
    const q = [P(lines[a], lines[b], 1), P(lines[a + 1], lines[b], 1), P(lines[a + 1], lines[b + 1], 1), P(lines[a], lines[b + 1], 1)];
    if (on) g.flat(...q, wood ? col('#a9825a') : road, wood ? M.PLANK : M.COBBLE);
    else g.flat(...q, groundColor(w, i, j, 0.5, 0.5, 1), M.GRASS);
    if (on && wet) { // bro og kaj har tykkelse
      const c = P(0.5, 0.5, 1), E = [[a, b, a + 1, b, 0, -1], [a + 1, b, a + 1, b + 1, 1, 0], [a, b + 1, a + 1, b + 1, 0, 1], [a, b, a, b + 1, -1, 0]];
      for (const [x0, y0, x1, y1, ox, oy] of E) {
        const na = a + ox, nb = b + oy;
        if (na >= 0 && nb >= 0 && na < 4 && nb < 4 ? pave(na, nb) : open[ox > 0 ? 1 : ox < 0 ? 3 : oy < 0 ? 0 : 2]) continue;
        const A = P(lines[x0], lines[y0], 1), B = P(lines[x1], lines[y1], 1);
        g.out([A[0], A[1] - 0.38, A[2]], [B[0], B[1] - 0.38, B[2]], B, A, c[0], c[2], wood ? col('#7e5c3e') : stone, wood ? M.PLAIN : M.STONE);
      }
    }
  }
  const sd = (s, a, d) => (s === 0 ? [a, d] : s === 1 ? [1 - d, a] : s === 2 ? [1 - a, 1 - d] : [d, 1 - a]);
  const c = P(0.5, 0.5, 1);
  for (let s = 0; s < 4; s++) {
    if (open[s]) continue;
    if (!wet) { // støttemur ned til naboens terræn
      for (const [a0, a1] of [[0, 0.5], [0.5, 1]]) {
        const A = P(...sd(s, a0, 0), 1), B = P(...sd(s, a1, 0), 1), a = P(...sd(s, a0, 0)), b = P(...sd(s, a1, 0));
        if (A[1] - a[1] < 0.02 && B[1] - b[1] < 0.02) continue;
        g.out([a[0], a[1] - 0.2, a[2]], [b[0], b[1] - 0.2, b[2]], B, A, c[0], c[2], stone, M.STONE);
      }
    } else if (!plaza) { // rækværk på broer
      const e0 = open[(s + 3) % 4] ? 0 : RW, e1 = open[(s + 1) % 4] ? 1 : 1 - RW;
      for (const [a0, a1] of [[e0, 0.5], [0.5, e1]]) {
        const A = P(...sd(s, a0, RW + 0.02), 1), B = P(...sd(s, a1, RW + 0.02), 1), W = new Wall(g, A, B, c), y = Math.min(A[1], B[1]);
        W.box(0, W.len, y - 0.3, y + 0.75, 0.24, col('#c9bba6'), M.STONE);
        W.g.flat(W.p(0, y + 0.75, -0.08), W.p(W.len, y + 0.75, -0.08), W.p(W.len, y + 0.75, 0.3), W.p(0, y + 0.75, 0.3), col('#ddd0ba'));
        W.face(0, W.len, y - 0.1, y + 0.75, -0.02, col('#b7a993'), M.STONE);
      }
    }
  }
  if (wet) for (const [u, v] of [[0.22, 0.22], [0.78, 0.22], [0.78, 0.78], [0.22, 0.78]]) {
    const p = P(u, v, 1); g.cyl(p[0], p[2], -2.2, p[1] - 0.05, plaza ? 0.16 : 0.42, plaza ? 0.16 : 0.34, 6, plaza ? col('#6e5138') : stone, plaza ? 0 : M.STONE);
  }
}
// Sætter farve pr. hjørne på den trekant, der lige er tilføjet (up() kan have byttet to hjørner).
function paint(g, s, pts, cs) {
  const ps = s;
  for (let k = 0; k < 3; k++) {
    const x = g.p[ps + k * 3], z = g.p[ps + k * 3 + 2];
    let b = 0; for (let q = 1; q < 3; q++) if (Math.abs(pts[q][0] - x) + Math.abs(pts[q][2] - z) < Math.abs(pts[b][0] - x) + Math.abs(pts[b][2] - z)) b = q;
    g.c[s + k * 3] = cs[b][0]; g.c[s + k * 3 + 1] = cs[b][1]; g.c[s + k * 3 + 2] = cs[b][2];
  }
}

function sideFrame(i, j) {
  const uv = (s, a, d) => (s === 0 ? [a, d] : s === 1 ? [1 - d, a] : s === 2 ? [1 - a, 1 - d] : [d, 1 - a]);
  return (s, a, d, y) => { const [u, v] = uv(s, a, d), q = toWorld(i + u, j + v); return [q[0], y, q[1]]; };
}

function house(g, w, i, j, fx, sp) {
  const S = sideFrame(i, j), L = w.lv(i, j), fl = w.floors[w.id(i, j)], n = fl.length, base = w.base(i, j);
  const C = S(0, 0.5, 0.5, 0), portal = w.isPortal(i, j), wet = L === 0;
  const R = (k) => hash(i, j, k + 50), cream = col('#fbf4e6'), dark = col('#39414b'), stone = col('#a89c8b');
  const nb = (s, f) => w.hasFloor(i + D4[s][0], j + D4[s][1], f, L), dg = (s, f) => w.hasFloor(i + DIAG[s][0], j + DIAG[s][1], f, L);
  let front = -1;
  for (let s = 0; s < 4; s++) if (w.roadOpen(i, j, s) && !nb(s, 0)) { front = s; if (w.kd(i + D4[s][0], j + D4[s][1]) === K.ROAD) break; }
  if (front < 0) for (let k = 0; k < 4 && front < 0; k++) { const s = (k + Math.floor(R(1) * 4)) % 4; if (!nb(s, 0) && !w.nf(i + D4[s][0], j + D4[s][1])) front = s; }
  const timber = !wet && n <= 3 && R(2) < 0.34 && fl[0] !== 9;
  const frame = fl[0] === 2 ? col('#4f7d8c') : cream;

  // Sokkel ned til terræn / havbund
  if (!portal) {
    const lo = wet ? -2 : Math.min(w.height(i + I, j + I), w.height(i + 1 - I, j + I), w.height(i + I, j + 1 - I), w.height(i + 1 - I, j + 1 - I), LH[L]) - 0.4;
    for (let s = 0; s < 4; s++) {
      const l = (s + 3) % 4, r = (s + 1) % 4, e = I - 0.02;
      if (!nb(s, 0)) {
        const A = S(s, nb(l, 0) ? 0 : e, e, lo), B = S(s, nb(r, 0) ? 1 : 1 - e, e, lo);
        g.out(A, B, [B[0], base, B[2]], [A[0], base, A[2]], C[0], C[2], stone, M.STONE, 0.8, 1);
        const a2 = S(s, nb(l, 0) ? 0 : I, I, base), b2 = S(s, nb(r, 0) ? 1 : 1 - I, I, base);
        g.flat([A[0], base, A[2]], [B[0], base, B[2]], b2, a2, stone);
      } else if (nb(r, 0) && !dg(s, 0)) {
        const q = [S(s, 1 - I, I, lo), S(s, 1, I, lo), S(s, 1 - I, 0, lo)];
        g.quad(q[0], q[1], [q[1][0], base, q[1][2]], [q[0][0], base, q[0][2]], stone, M.STONE);
        g.quad(q[2], q[0], [q[0][0], base, q[0][2]], [q[2][0], base, q[2][2]], stone, M.STONE);
      }
    }
  }

  for (let f = 0; f < n; f++) {
    const y0 = base + f * FH, y1 = y0 + FH, cw = col(WALLS[fl[f]][0]);
    if (f === 0 && portal) { gateFloor(g, w, i, j, S, C, y0, y1, cw, fx); continue; }
    for (let s = 0; s < 4; s++) {
      const l = (s + 3) % 4, r = (s + 1) % 4;
      if (nb(s, f)) {
        if (nb(r, f) && !dg(s, f)) for (const [A, B] of [[S(s, 1 - I, I, 0), S(s, 1, I, 0)], [S(s, 1 - I, 0, 0), S(s, 1 - I, I, 0)]]) {
          const W = new Wall(g, A, B, C); W.face(0, W.len, y0, y1, 0, cw, M.PLASTER, f ? 1 : 0.86, 1);
          W.box(0, W.len, y1 - 0.14, y1, 0.06, cream);
        }
        continue;
      }
      const a0 = nb(l, f) ? 0 : I, a1 = nb(r, f) ? 1 : 1 - I;
      const W = new Wall(g, S(s, a0, I, 0), S(s, a1, I, 0), C), len = W.len;
      W.face(0, len, y0, y1, 0, cw, M.PLASTER, f ? 0.97 : 0.84, 1);
      W.box(0, len, y1 - 0.14, y1, 0.06, f === n - 1 || fl[f + 1] !== fl[f] ? cream : mul(cw, 0.86));
      if (!nb(l, f)) W.box(0, 0.16, y0, y1 - 0.14, 0.035, timber ? col('#6a4a35') : mix(cw, cream, 0.5));
      if (!nb(r, f)) W.box(len - 0.16, len, y0, y1 - 0.14, 0.035, timber ? col('#6a4a35') : mix(cw, cream, 0.5));
      // Mur, der gemmer sig bag en anden bygning, får ingen detaljer
      const oi = i + D4[s][0], oj = j + D4[s][1], hidden = w.nf(oi, oj) && !w.isPortal(oi, oj) && w.base(oi, oj) <= y0 + 0.3 && w.base(oi, oj) + w.nf(oi, oj) * FH >= y1 && !w.round(oi, oj);
      if (hidden) continue;
      const h = (k) => hash(i * 4 + s, j, f * 11 + k);
      if (timber) {
        const tb = col('#6a4a35');
        W.box(0, len, y0 + 0.02, y0 + 0.18, 0.04, tb); W.box(0, len, y0 + FH * 0.5 - 0.07, y0 + FH * 0.5 + 0.07, 0.03, tb);
        W.box(len / 2 - 0.08, len / 2 + 0.08, y0, y1 - 0.14, 0.04, tb);
      }
      const xs = [len * 0.27, len * 0.73];
      const opt = (q) => ({ shutter: !timber && R(5) < 0.3 ? mul(col(WALLS[(fl[f] + 3) % 10][0]), 0.75) : null, flowers: h(q) < 0.3 ? (h(q + 1) < 0.5 ? '#e4645c' : '#f3c1d0') : null });
      if (f === 0 && s === front) {
        const shop = n >= 2 && w.roadOpen(i, j, s) && R(6) < 0.6, dx = xs[R(7) < 0.5 ? 0 : 1], ox = dx === xs[0] ? xs[1] : xs[0];
        const dc = col(['#2f6b62', '#b8432f', '#35557a', '#8a5a34', '#d9a13a'][Math.floor(R(8) * 5)]);
        W.box(dx - 0.62, dx + 0.62, y0 - 0.02, y0 + 2.18, 0.07, cream); W.box(dx - 0.48, dx + 0.48, y0, y0 + 2.05, 0.1, dc);
        W.face(dx - 0.3, dx + 0.3, y0 + 1.3, y0 + 1.85, 0.11, col('#6f93a6'), M.GLASS + 0.8);
        W.face(dx + 0.3, dx + 0.38, y0 + 0.95, y0 + 1.05, 0.115, col('#f3cf6a'));
        W.box(dx - 0.75, dx + 0.75, y0 - 0.5, y0 - 0.02, 0.5, stone, M.STONE); W.box(dx - 0.75, dx + 0.75, y0 - 0.7, y0 - 0.2, 0.85, stone, M.STONE);
        const lp = W.p(dx + 0.85, y0 + 1.9, 0.18); g.box(lp[0], lp[1], lp[2], 0.16, 0.26, 0.16, col('#ffe2a0'), M.GLASS + 0.9); fx.push({ t: 'lamp', x: lp[0], y: lp[1] + 0.1, z: lp[2], s: 0.6 });
        if (shop) {
          W.box(ox - 0.92, ox + 0.92, y0 + 0.45, y0 + 2.1, 0.07, dc); W.face(ox - 0.8, ox + 0.8, y0 + 0.65, y0 + 1.95, 0.08, col('#7fa0ae'), M.GLASS + 0.9);
          W.face(ox - 0.03, ox + 0.03, y0 + 0.65, y0 + 1.95, 0.09, dc);
          for (let k = 0; k < 6; k++) { // stribet markise
            const s0 = ox - 1.05 + k * 0.35, cc = k & 1 ? cream : dc;
            g.flat(W.p(s0, y0 + 2.55, 0.02), W.p(s0 + 0.35, y0 + 2.55, 0.02), W.p(s0 + 0.35, y0 + 2.15, 0.85), W.p(s0, y0 + 2.15, 0.85), cc);
            W.face(s0, s0 + 0.35, y0 + 1.98, y0 + 2.15, 0.85, cc);
          }
          fx.push({ t: 'pool', x: W.p(ox, 0, 1.4)[0], z: W.p(ox, 0, 1.4)[2], s: 1.4 });
        } else W.window(ox, y0 + 0.95, 0.85, 1.2, litOf(i * 4 + s, j, f), frame, opt(3));
      } else if (f === 0 && wet && w.water(oi, oj) && h(9) < 0.5) { // lille bådehusport
        W.box(len / 2 - 0.8, len / 2 + 0.8, y0, y0 + 2, 0.06, col('#7a5a40'), M.PLANK);
        W.box(len / 2 - 1.1, len / 2 + 1.1, y0 - 0.2, y0, 1, col('#8d6b4a'), M.PLANK);
      } else {
        const count = h(1) < 0.13 && f > 0 ? 1 : 2;
        for (let k = 0; k < count; k++) W.window(count === 1 ? len / 2 : xs[k], y0 + 0.85, count === 1 ? 1.25 : 0.8, 1.25, litOf(i * 9 + s, j * 3 + k, f), frame, opt(k * 3 + 3));
        if (f > 0 && count === 1) { // altan
          const m = len / 2; W.box(m - 1, m + 1, y0 + 0.02, y0 + 0.16, 0.8, cream);
          for (let k = 0; k <= 6; k++) { const p = W.p(m - 0.95 + k * 0.316, y0 + 0.16, 0.74); g.box(p[0], p[1], p[2], 0.06, 0.6, 0.06, dark); }
          const a = W.p(m, y0 + 0.76, 0.74); g.box(a[0], a[1], a[2], 2.05, 0.07, 0.1, dark, 0, Math.atan2(-W.dz, W.dx));
        }
      }
    }
  }
  roof(g, w, i, j, S, C, base, n, fl, fx, sp, L, R);
}

function gateFloor(g, w, i, j, S, C, y0, y1, cw, fx) {
  const k = I + 0.1, lo = y0 - 0.9, hd = y0 + 2.35, cream = col('#fbf4e6');
  for (let s = 0; s < 4; s++) { // fire hjørnepiller, i lokale koordinater så de følger gitteret
    const q = [S(s, I, I, 0), S(s, k, I, 0), S(s, k, k, 0), S(s, I, k, 0)], m = S(s, (I + k) / 2, (I + k) / 2, 0);
    for (let e = 0; e < 4; e++) { const A = q[e], B = q[(e + 1) % 4]; g.out([A[0], lo, A[2]], [B[0], lo, B[2]], [B[0], y1, B[2]], [A[0], y1, A[2]], m[0], m[2], cw, M.PLASTER, 0.8, 1); }
    const open = w.roadOpen(i, j, s), W = new Wall(g, S(s, k, I, 0), S(s, 1 - k, I, 0), C), n = 8;
    if (open) {
      const arch = (t) => hd - 0.75 + 0.75 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
      for (let e = 0; e < n; e++) {
        const t0 = e / n, t1 = (e + 1) / n, a = W.p(t0 * W.len, arch(t0), 0), b = W.p(t1 * W.len, arch(t1), 0);
        g.out(a, b, [b[0], y1, b[2]], [a[0], y1, a[2]], C[0], C[2], cw, M.PLASTER);
        const a2 = W.p(t0 * W.len, arch(t0) + 0.22, 0.05), b2 = W.p(t1 * W.len, arch(t1) + 0.22, 0.05), a3 = W.p(t0 * W.len, arch(t0), 0.05), b3 = W.p(t1 * W.len, arch(t1), 0.05);
        g.out(a3, b3, b2, a2, C[0], C[2], cream);
        const ai = W.p(t0 * W.len, arch(t0), -0.5), bi = W.p(t1 * W.len, arch(t1), -0.5); g.quad(a, b, bi, ai, mul(cw, 0.7));
      }
    } else { W.face(0, W.len, lo, y1, 0, cw, M.PLASTER, 0.82, 1); W.face(0, W.len, lo, y1, -0.3, mul(cw, 0.8), M.PLASTER); W.window(W.len / 2, y0 + 0.9, 0.8, 1.1, 0.8, cream); }
    W.box(-0.5, W.len + 0.5, y1 - 0.14, y1, 0.07, cream);
  }
  const q = [0, 1, 2, 3].map((s) => S(s, 0, 0, y1 - 0.02)); g.flat(...q, col('#8a6b50'), M.PLANK);
  g.box(C[0], y1 - 0.75, C[2], 0.24, 0.4, 0.24, col('#ffe2a0'), M.GLASS + 0.9);
  fx.push({ t: 'lamp', x: C[0], y: y1 - 0.5, z: C[2], s: 1 }, { t: 'pool', x: C[0], z: C[2], s: 2.2 });
}

function roof(g, w, i, j, S, C, base, n, fl, fx, sp, L, R) {
  const top = base + n * FH, rc = col(ROOFS[fl[n - 1]]), cw = col(WALLS[fl[n - 1]][0]), cream = col('#fbf4e6');
  const type = (di, dj) => { const a = i + di, b = j + dj; if (!w.hasFloor(a, b, n - 1, L)) return 0; return w.nf(a, b) > n ? 2 : 1; };
  const t = D4.map((d) => type(...d)), td = DIAG.map((d) => type(...d)), cnt = t.filter(Boolean).length;
  const gable = [0, 0, 0, 0], spire = cnt === 0 && (n >= 4 || sp === 'clock') || sp === 'clock' || (sp === 'gate' && cnt === 0 && n >= 3);
  if (!spire) {
    if (cnt === 0) { let ax = R(20) < 0.5 ? 0 : 1; for (let s = 0; s < 4; s++) if (w.roadOpen(i, j, s) && R(21) < 0.5) ax = s % 2; gable[ax] = gable[ax + 2] = 1; }
    else if (cnt === 1) gable[(t.findIndex(Boolean) + 2) % 4] = 1;
    else if (cnt === 3 && R(22) < 0.55) gable[t.findIndex((x) => !x)] = 1;
  }
  const H = spire ? (sp === 'clock' ? 5.2 : 3.9) : 2.15, e = I - 0.055, ey = top - 0.1, tu = sp === 'clock' ? col('#6fa596') : rc;
  const dep = (s) => (t[s] === 1 ? 0 : t[s] === 2 ? -I : e), hy = (h) => (h ? top + H : ey);
  if (spire && cnt) { // tårn midt i en husrække får fuldt tag på egen mur
    for (let s = 0; s < 4; s++) { const A = S(s, 0.06, 0.06, top - 0.1), B = S(s, 0.94, 0.06, top - 0.1); g.up(A, B, [C[0], top + H, C[2]], tu, M.ROOF); }
  } else for (let s = 0; s < 4; s++) {
    const r = (s + 1) % 4, ds = dep(s), dr = dep(r), Ms = S(s, 0.5, ds, hy(t[s] || gable[s])), Mr = S(r, 0.5, dr, hy(t[r] || gable[r]));
    const Ce = [C[0], top + H, C[2]], full = t[s] && t[r] && (td[s] || (t[s] === 2 && t[r] === 2));
    const T = (a, b) => g.up(Ce, a, b, tu, M.ROOF);
    if (t[s] && t[r] && !full) {
      const Ps = S(s, 1 - e, ds, ey), Nt = S(s, 1 - e, e, ey), Pr = S(r, e, dr, ey);
      T(Ms, Ps); T(Ps, Nt); T(Nt, Pr); T(Pr, Mr);
    } else { const Kc = S(s, 1 - dr, ds, full ? top + H : ey); T(Ms, Kc); T(Kc, Mr); }
    if (!t[s]) { // sternbrædt og gavl
      const l = (s + 3) % 4, a0 = t[l] ? (t[l] === 1 ? 0 : -I) : e, a1 = 1 - (t[r] ? dep(r) : e);
      const A = S(s, a0, ds, ey), B = S(s, a1, ds, ey);
      for (const [p, q] of [[A, Ms], [Ms, B]]) g.out([p[0], p[1] - 0.2, p[2]], [q[0], q[1] - 0.2, q[2]], q, p, C[0], C[2], gable[s] ? cream : mul(rc, 0.72));
      if (gable[s]) {
        const W = new Wall(g, S(s, t[l] ? 0 : I, I, 0), S(s, t[r] ? 1 : 1 - I, I, 0), C), m = W.len / 2;
        const a = W.p(0, top - 0.02, 0), b = W.p(W.len, top - 0.02, 0), c = S(s, 0.5, I, top + H - 0.03);
        g.out(a, b, c, c, C[0], C[2], cw, M.PLASTER);
        W.window(m, top + 0.35, 0.62, 0.8, litOf(i * 5 + s, j, 77), cream);
      } else if (cnt && !spire && R(30 + s) < 0.5) { // kvist
        const W = new Wall(g, S(s, 0.5, I, 0), S(s, 0.75, I, 0), C), y = top + 0.2, bk = -1.5;
        const Q = (a, yy, d) => W.p(a, yy, d);
        W.face(-0.62, 0.62, y - 0.15, y + 1.15, -0.05, cw, M.PLASTER);
        g.quad(Q(-0.62, y - 0.15, -0.05), Q(-0.62, y - 0.15, bk), Q(-0.62, y + 1.15, bk), Q(-0.62, y + 1.15, -0.05), cw); g.quad(Q(0.62, y - 0.15, -0.05), Q(0.62, y - 0.15, bk), Q(0.62, y + 1.15, bk), Q(0.62, y + 1.15, -0.05), cw);
        g.out(Q(-0.62, y + 1.15, -0.05), Q(0.62, y + 1.15, -0.05), Q(0, y + 1.7, -0.05), Q(0, y + 1.7, -0.05), C[0], C[2], cw, M.PLASTER);
        g.flat(Q(-0.78, y + 1.05, 0.12), Q(0, y + 1.75, 0.12), Q(0, y + 1.75, bk - 0.4), Q(-0.78, y + 1.05, bk), tu, M.ROOF); g.flat(Q(0.78, y + 1.05, 0.12), Q(0, y + 1.75, 0.12), Q(0, y + 1.75, bk - 0.4), Q(0.78, y + 1.05, bk), tu, M.ROOF);
        const V = new Wall(g, Q(-0.62, 0, -0.05), Q(0.62, 0, -0.05), C); V.window(0.62, y + 0.1, 0.62, 0.85, litOf(i, j * 5 + s, 78), cream);
      }
    }
  }
  // Dæk under taget, så der aldrig ses ind i huset
  g.flat(...[0, 1, 2, 3].map((s) => S(s, t[(s + 3) % 4] ? 0 : I, t[s] ? 0 : I, top - 0.12)), mul(cw, 0.6));
  if (t.every((x) => x === 1) && td.every((x) => x === 1)) { // indre felt: taghave
    const y = top + H; g.box(C[0], y, C[2], 2.4, 0.35, 2.4, col('#8d6b4a'), M.PLANK, R(24) * 3); g.blob(C[0] + 0.4, y + 0.7, C[2], 0.7, 0.6, col('#6f9a4e'), M.LEAF, i); g.blob(C[0] - 0.5, y + 0.6, C[2] + 0.4, 0.5, 0.45, col('#88ab58'), M.LEAF, j);
  }
  if (spire) {
    const y = top + H; g.cyl(C[0], C[2], y - 0.2, y + 1.1, 0.05, 0.03, 4, col('#e8c25a')); g.blob(C[0], y + 0.25, C[2], 0.2, 0.2, col('#e8c25a'), 0, 1, 6);
    if (sp === 'clock') for (let s = 0; s < 4; s++) {
      const W = new Wall(g, S(s, I, I, 0), S(s, 1 - I, I, 0), C), m = W.len / 2, yc = top - 1.35, seg = 14;
      if (t[s]) continue;
      for (const [rr, d, co, mt] of [[1.05, 0.1, col('#e8c25a'), 0], [0.9, 0.12, col('#fff6df'), M.GLASS + 0.85]]) for (let k = 0; k < seg; k++) {
        const a = k / seg * 6.2832, b = (k + 1) / seg * 6.2832, p = W.p(m + Math.cos(a) * rr, yc + Math.sin(a) * rr, d), q = W.p(m + Math.cos(b) * rr, yc + Math.sin(b) * rr, d), c = W.p(m, yc, d);
        g.out(p, q, c, c, C[0], C[2], co, mt); }
      W.face(m - 0.05, m + 0.05, yc, yc + 0.65, 0.14, col('#39414b')); W.face(m, m + 0.45, yc - 0.05, yc + 0.05, 0.14, col('#39414b'));
    }
  } else if (R(25) < 0.72) {
    const p = S(0, 0.5 + (R(26) < 0.5 ? 0.17 : -0.17), 0.5 + (R(27) < 0.5 ? 0.15 : -0.15), 0);
    g.box(p[0], top + 0.5, p[2], 0.55, H + 0.25, 0.55, col('#b06a50'), M.STONE); g.box(p[0], top + H + 0.7, p[2], 0.7, 0.14, 0.7, col('#8a5443'));
    fx.push({ t: 'smoke', x: p[0], y: top + H + 0.95, z: p[2] });
  }
  if (sp === 'summit') {
    const y = top + H - 0.3; g.cyl(C[0], C[2], y, y + 4, 0.07, 0.05, 5, col('#fbf4e6')); fx.push({ t: 'flag', x: C[0], y: y + 3.9, z: C[2] });
  }
}

function lighthouse(g, w, i, j, fx) {
  const [x, z] = toWorld(i + 0.5, j + 0.5), fl = w.floors[w.id(i, j)], b = w.base(i, j), n = fl.length, top = b + n * FH;
  g.cyl(x, z, b - 3, b, 2.3, 2.15, 10, col('#a89c8b'), M.STONE, true, 0.8);
  for (let f = 0; f < n; f++) {
    const r0 = 1.8 - 0.75 * f / n, r1 = 1.8 - 0.75 * (f + 1) / n, c = col(f & 1 ? '#fbf4e6' : WALLS[fl[f]][0]);
    g.cyl(x, z, b + f * FH, b + (f + 1) * FH, r0, r1, 12, c, M.PLASTER, false, f ? 1 : 0.85);
    const a = f * 1.9, rr = (r0 + r1) / 2; g.box(x + Math.cos(a) * rr, b + f * FH + 1, z + Math.sin(a) * rr, 0.3, 0.9, 0.6, col('#6f93a6'), M.GLASS + 0.8, -a);
  }
  g.cyl(x, z, top, top + 0.25, 1.6, 1.6, 12, col('#39414b'), 0, true); g.cyl(x, z, top + 0.25, top + 1.9, 0.85, 0.85, 8, col('#ffe9b0'), M.GLASS + 0.9);
  for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; g.box(x + Math.cos(a) * 1.5, top + 0.25, z + Math.sin(a) * 1.5, 0.06, 0.7, 0.06, col('#39414b')); }
  g.cyl(x, z, top + 1.9, top + 3.1, 1.2, 0.08, 10, col('#c4553a'), M.ROOF); g.blob(x, top + 3.2, z, 0.2, 0.2, col('#e8c25a'), 0, 1, 6);
  const d = toWorld(i + 0.5, j + 1), a = Math.atan2(d[1] - z, d[0] - x); g.box(x + Math.cos(a) * 1.72, b, z + Math.sin(a) * 1.72, 0.3, 2, 0.95, col('#2f6b62'), 0, -a);
  fx.push({ t: 'beam', x, y: top + 1.1, z }, { t: 'lamp', x, y: top + 1.1, z, s: 3 });
}
function mill(g, w, i, j, fx) {
  const [x, z] = toWorld(i + 0.5, j + 0.5), fl = w.floors[w.id(i, j)], b = w.base(i, j), n = fl.length, top = b + n * FH;
  g.cyl(x, z, b - 2, b + 0.3, 2.2, 2.1, 8, col('#a89c8b'), M.STONE, true, 0.8);
  for (let f = 0; f < n; f++) g.cyl(x, z, b + f * FH, b + (f + 1) * FH, 2 - 0.7 * f / n, 2 - 0.7 * (f + 1) / n, 8, col(WALLS[fl[f]][0]), M.PLASTER, false, f ? 1 : 0.85);
  g.cyl(x, z, top, top + 0.2, 1.5, 1.55, 8, col('#fbf4e6')); g.cyl(x, z, top + 0.2, top + 1.7, 1.55, 0.15, 8, col('#5b4a3e'), M.ROOF);
  let s = 2; for (let k = 0; k < 4; k++) if (w.roadOpen(i, j, k)) s = k;
  const d = toWorld(i + 0.5 + D4[s][0] * 0.5, j + 0.5 + D4[s][1] * 0.5), a = Math.atan2(d[1] - z, d[0] - x);
  g.box(x + Math.cos(a) * 1.75, b, z + Math.sin(a) * 1.75, 0.5, 2, 1, col('#8a5a34'), M.PLANK, -a);
  for (let f = 1; f < n; f++) g.box(x + Math.cos(a) * (1.95 - 0.7 * f / n), b + f * FH + 0.8, z + Math.sin(a) * (1.95 - 0.7 * f / n), 0.2, 1, 0.75, col('#6f93a6'), M.GLASS + 0.8, -a);
  fx.push({ t: 'sails', x: x + Math.cos(a) * 1.75, y: top + 0.35, z: z + Math.sin(a) * 1.75, a, s: Math.min(1, 0.55 + n * 0.14) });
}

export function tree(g, t) {
  const { x, z, y, s } = t, tr = col('#7a5a42');
  if (t.type === 'pine') {
    g.cyl(x, z, y - 0.2, y + 0.9 * s, 0.17 * s, 0.14 * s, 5, tr);
    const c = mix(col('#3f6f56'), col('#5b8a5e'), t.r);
    for (let k = 0; k < 3; k++) g.cyl(x, z, y + (0.7 + k * 1.05) * s, y + (2.4 + k * 1.1) * s, (1.25 - k * 0.32) * s, 0.04, 7, mul(c, 0.9 + k * 0.08), 0, false, 0.72);
    return;
  }
  const birch = t.type === 'birch', bl = t.type === 'blossom', h = (birch ? 2.5 : 1.7) * s;
  g.cyl(x, z, y - 0.2, y + h, (birch ? 0.11 : 0.17) * s, 0.09 * s, 5, birch ? col('#efe9dc') : tr);
  const c = bl ? mix(col('#f3b3c4'), col('#fbdbe0'), t.r) : birch ? mix(col('#a9bf5a'), col('#bccb6c'), t.r) : mix(col('#5f9150'), col('#86aa50'), t.r), sd = Math.floor(t.r * 99), m = bl ? M.PLAIN : M.LEAF;
  const r = (birch ? 0.85 : 1.15) * s;
  g.blob(x, y + h + r * 0.55, z, r, r * (birch ? 1.35 : 0.95), c, m, sd);
  if (!birch) { g.blob(x + r * 0.65, y + h + r * 0.25, z + r * 0.2, r * 0.62, r * 0.55, c, m, sd + 1, 6); g.blob(x - r * 0.5, y + h + r * 0.3, z - r * 0.45, r * 0.6, r * 0.55, mul(c, 1.06), m, sd + 2, 6); }
}
const FL = ['#f6d256', '#f4f0e6', '#e9788a', '#9b86c9', '#f2935c'];
function flowers(g, w, i, j, n, seed) {
  for (let k = 0; k < n; k++) {
    const u = 0.06 + hash(i, j * 3 + k, seed) * 0.88, v = 0.06 + hash(i * 3 + k, j, seed + 1) * 0.88, y = w.height(i + u, j + v);
    if (y < 0.65) continue;
    const [x, z] = toWorld(i + u, j + v), h = 0.2 + hash(k, i, j) * 0.18;
    g.cyl(x, z, y - 0.05, y + h, 0.02, 0.02, 3, col('#6d9447')); g.box(x, y + h, z, 0.16, 0.12, 0.16, col(FL[Math.floor(hash(k >> 2, i, j + seed) * 5)]), 0, k);
  }
}
function lilies(g, w, i, j) {
  for (let k = 0; k < 6; k++) {
    const [x, z] = toWorld(i + 0.15 + hash(i, j, k) * 0.7, j + 0.15 + hash(j, i, k + 9) * 0.7), r = 0.28 + hash(k, i, j) * 0.25;
    for (let q = 0; q < 6; q++) { const a = q, b = q + 1; g.up([x, 0.09, z], [x + Math.cos(a) * r, 0.09, z + Math.sin(a) * r], [x + Math.cos(b) * r, 0.09, z + Math.sin(b) * r], col('#6d9c55')); }
    if (k % 2) g.blob(x, 0.2, z, 0.14, 0.13, col(k % 4 === 1 ? '#f7c6d4' : '#fdf6e3'), 0, k, 6);
  }
}
function reeds(g, w, i, j, n) {
  for (let k = 0; k < n; k++) { const [x, z] = toWorld(i + 0.1 + hash(i, k, 3) * 0.8, j + 0.1 + hash(k, j, 4) * 0.8), h = 0.7 + hash(k, i, j) * 0.7; g.cyl(x, z, -0.6, h, 0.035, 0.02, 3, col('#8a9a4e')); g.cyl(x, z, h - 0.3, h, 0.06, 0.06, 4, col('#7a5234')); }
}
function nature(g, w, i, j, fx, sp) {
  if (w.water(i, j)) { lilies(g, w, i, j); reeds(g, w, i, j, 8); return; }
  for (const t of w.trees(i, j)) tree(g, t);
  const v = w.variant[w.id(i, j)] % 4;
  if (v === 3) { flowers(g, w, i, j, 46, 11); return; }
  flowers(g, w, i, j, 5, 13);
  if (hash(i, j, 8) < 0.45) { const [x, z] = toWorld(i + 0.5, j + 0.85); g.blob(x, w.height(i + 0.5, j + 0.85) + 0.2, z, 0.5, 0.4, col('#6d9850'), M.LEAF, i + j, 6); }
  if (sp === 'grove') { // rådyr
    const [x, z] = toWorld(i + 0.5, j + 0.5), y = w.height(i + 0.5, j + 0.5), c = col('#b47a4c'), a = hash(i, j, 3) * 6;
    const at = (f, h, s, W, H, D, co) => g.box(x + Math.cos(a) * f - Math.sin(a) * s, y + h, z + Math.sin(a) * f + Math.cos(a) * s, W, H, D, co, 0, -a);
    at(0, 0.6, 0, 1, 0.45, 0.4, c); for (const f of [-0.4, 0.4]) for (const s of [-0.13, 0.13]) at(f, 0, s, 0.09, 0.65, 0.09, mul(c, 0.8));
    at(0.52, 0.9, 0, 0.18, 0.55, 0.18, c); at(0.66, 1.35, 0, 0.42, 0.24, 0.24, c); at(0.52, 1.55, 0.14, 0.06, 0.3, 0.06, col('#8a5a34')); at(0.52, 1.55, -0.14, 0.06, 0.3, 0.06, col('#8a5a34')); at(-0.52, 0.8, 0, 0.1, 0.2, 0.2, col('#fbf4e6'));
  }
}
const CROPS = [['#e4bf58', 0.75], ['#9a80c4', 0.5], ['#e2574f', 0.42], ['#7fae52', 0.4]];
function field(g, w, i, j) {
  if (w.water(i, j)) { reeds(g, w, i, j, 22); return; }
  const [c, h] = CROPS[w.variant[w.id(i, j)] % 4], S = sideFrame(i, j), P = (u, v, e) => { const q = toWorld(i + u, j + v); return [q[0], w.height(i + u, j + v) + e, q[1]]; };
  for (let r = 0; r < 6; r++) for (const [v0, v1] of [[0.08, 0.5], [0.5, 0.92]]) {
    const u = 0.13 + r * 0.148, d = 0.045, k = mul(col(c), 0.93 + hash(r, i, j) * 0.14);
    if (w.height(i + u, j + (v0 + v1) / 2) < 0.4) continue;
    const a = P(u - d, v0, h), b = P(u + d, v0, h), e = P(u + d, v1, h), f = P(u - d, v1, h), A = P(u - d * 1.4, v0, -0.1), B = P(u + d * 1.4, v0, -0.1), E = P(u + d * 1.4, v1, -0.1), F = P(u - d * 1.4, v1, -0.1);
    const m = P(u, (v0 + v1) / 2, 0), lo = mix(col('#6f8f46'), k, 0.25);
    g.flat(a, b, e, f, k, M.CROP); for (const [p, q, x, y] of [[A, B, b, a], [B, E, e, b], [E, F, f, e], [F, A, a, f]]) g.out(p, q, x, y, m[0], m[2], lo, M.CROP, 0.8, 1.15);
  }
  for (let s = 0; s < 4; s++) { // hegn mod omverdenen
    if (w.kd(i + D4[s][0], j + D4[s][1]) === K.FIELD) continue;
    let prev = null;
    for (let k = 0; k <= 3; k++) {
      const p = S(s, 0.02 + k * 0.32, 0.03, 0), [gx, gz] = [p[0], p[2]], uv = s === 0 ? [0.02 + k * 0.32, 0.03] : s === 1 ? [0.97, 0.02 + k * 0.32] : s === 2 ? [0.98 - k * 0.32, 0.97] : [0.03, 0.98 - k * 0.32];
      const y = w.height(i + uv[0], j + uv[1]);
      if (y < 0.3) { prev = null; continue; }
      g.box(gx, y - 0.2, gz, 0.12, 0.95, 0.12, col('#9b7a56'));
      if (prev) for (const h2 of [0.32, 0.6]) g.quad([prev[0], prev[1] + h2, prev[2]], [gx, y + h2, gz], [gx, y + h2 + 0.1, gz], [prev[0], prev[1] + h2 + 0.1, prev[2]], col('#a98862'));
      prev = [gx, y, gz];
    }
  }
}
function lampPost(g, x, y, z, fx) {
  g.cyl(x, z, y - 0.2, y + 2.7, 0.07, 0.05, 5, col('#39414b')); g.cyl(x, z, y - 0.1, y + 0.25, 0.16, 0.12, 6, col('#39414b'));
  g.box(x, y + 2.7, z, 0.3, 0.4, 0.3, col('#ffe7b3'), M.GLASS + 0.9); g.cyl(x, z, y + 3.1, y + 3.35, 0.28, 0.03, 6, col('#39414b'));
  fx.push({ t: 'lamp', x, y: y + 2.9, z, s: 1.1 }, { t: 'pool', x, z, s: 2.6 });
}
function roadProps(g, w, i, j, fx) {
  if (w.nf(i, j) || w.water(i, j)) return;
  if ((i + j * 2) % 3 !== 0) return;
  const S = sideFrame(i, j);
  for (let q = 0; q < 4; q++) { const s = (q + (i & 1) * 2) % 4; if (w.roadOpen(i, j, s)) continue; const p = S(s, 0.5, 0.08, 0); lampPost(g, p[0], w.height(i + 0.5 + D4[s][0] * 0.42, j + 0.5 + D4[s][1] * 0.42, true), p[2], fx); return; }
}
function plaza(g, w, i, j, fx, sp) {
  const [x, z] = toWorld(i + 0.5, j + 0.5), y = w.height(i + 0.5, j + 0.5, true), r = hash(i, j, 31);
  const at = (u, v) => { const q = toWorld(i + u, j + v); return [q[0], w.height(i + u, j + v, true), q[1]]; };
  if (sp === 'fountain') { fx.push({ t: 'fountain', x, y, z }); return; }
  if (sp === 'jetty') {
    for (let s = 0; s < 4; s++) { const a = i + D4[s][0], b = j + D4[s][1]; if (!w.water(a, b) || w.isDeck(a, b) || w.nf(a, b)) continue; const q = toWorld(i + 0.5 + D4[s][0] * 0.78, j + 0.5 + D4[s][1] * 0.78); fx.push({ t: 'boat', x: q[0], z: q[1], a: Math.atan2(D4[s][0], D4[s][1]) + Math.PI / 2, c: Math.floor(r * 10) }); break; }
    for (const [u, v] of [[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94]]) { const p = at(u, v); g.cyl(p[0], p[2], -2, p[1] + 0.55, 0.13, 0.13, 6, col('#6e5138'), 0, true); }
    if (r < 0.5) { const p = at(0.8, 0.2); lampPost(g, p[0], p[1], p[2], fx); }
    return;
  }
  if (r < 0.34) { // markedsbod
    const a = hash(i, j, 32) * 6, c = col(['#d9583b', '#2f6b62', '#35557a', '#e0a33c'][Math.floor(hash(i, j, 33) * 4)]), cr = col('#fbf4e6'), s = Math.sin(a), k = Math.cos(a);
    const P = (f, h, d) => [x + f * k + d * s, y + h, z - f * s + d * k];
    g.box(x, y, z, 2, 0.85, 0.9, col('#a57c52'), M.PLANK, a);
    for (const f of [-0.95, 0.95]) for (const d of [-0.6, 0.6]) { const p = P(f, 0, d); g.box(p[0], p[1], p[2], 0.08, d < 0 ? 2.3 : 1.95, 0.08, col('#7a5a42'), 0, a); }
    for (let q = 0; q < 6; q++) { const f = -1.1 + q * 0.367, cc = q & 1 ? cr : c; g.flat(P(f, 2.4, -0.75), P(f + 0.367, 2.4, -0.75), P(f + 0.367, 1.95, 0.85), P(f, 1.95, 0.85), cc); }
    for (let q = 0; q < 5; q++) { const p = P(-0.75 + q * 0.37, 0.95, 0.1); g.blob(p[0], p[1], p[2], 0.17, 0.14, col(['#e2574f', '#f2b33d', '#7fae52', '#ec9a3c', '#a86f86'][q]), 0, q, 6); }
  } else if (r < 0.6) { // bænk og træ i kumme
    const p = at(0.5, 0.5); g.cyl(p[0], p[2], p[1], p[1] + 0.4, 0.75, 0.75, 8, col('#b9ab97'), M.STONE, true); tree(g, { x: p[0], z: p[2], y: p[1] + 0.35, s: 0.85, type: r < 0.45 ? 'oak' : 'birch', r });
    for (const [u, v] of [[0.5, 0.2], [0.5, 0.8]]) { const b = at(u, v); g.box(b[0], b[1] + 0.35, b[2], 1.4, 0.1, 0.45, col('#a57c52')); for (const q of [-0.5, 0.5]) g.box(b[0] + q, b[1], b[2], 0.1, 0.36, 0.4, col('#39414b')); }
  } else if (r < 0.8) { const p = at(0.5, 0.5); lampPost(g, p[0], p[1], p[2], fx); }
  else for (const [u, v] of [[0.3, 0.35], [0.7, 0.65]]) { // cafébord med parasol
    const p = at(u, v), c = col(r < 0.9 ? '#e88f7a' : '#f2b33d'); g.cyl(p[0], p[2], p[1], p[1] + 0.72, 0.05, 0.05, 5, col('#39414b')); g.cyl(p[0], p[2], p[1] + 0.7, p[1] + 0.78, 0.45, 0.45, 8, col('#fbf4e6'), 0, true);
    g.cyl(p[0], p[2], p[1] + 0.78, p[1] + 2.1, 0.03, 0.03, 4, col('#fbf4e6')); g.cyl(p[0], p[2], p[1] + 1.95, p[1] + 2.45, 1.15, 0.05, 8, c, 0, false, 1);
    for (const q of [0.4, 2.5, 4.6]) g.box(p[0] + Math.cos(q) * 0.75, p[1], p[2] + Math.sin(q) * 0.75, 0.32, 0.45, 0.32, col('#a57c52'), 0, q);
  }
}
function wild(g, w, i, j, fx, sp) {
  const r = hash(i, j, 41);
  if (sp === 'pond') { lilies(g, w, i, j); reeds(g, w, i, j, 5); fx.push({ t: 'ducks', i, j }); return; }
  if (sp === 'court') {
    const [x, z] = toWorld(i + 0.5, j + 0.5), y = w.height(i + 0.5, j + 0.5); tree(g, { x, z, y, s: 1.1, type: 'blossom', r });
    const cs = [0, 1, 2, 3].map((k) => toWorld(i + [0.06, 0.94, 0.94, 0.06][k], j + [0.06, 0.06, 0.94, 0.94][k]));
    for (let k = 0; k < 2; k++) for (let q = 0; q <= 8; q++) { // lyskæder
      const t = q / 8, a = cs[k], b = cs[k + 2], px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t, py = y + 3.6 - Math.sin(t * Math.PI) * 0.7;
      if (Math.abs(t - 0.5) < 0.1) continue;
      g.box(px, py, pz, 0.13, 0.16, 0.13, col('#ffe2a0'), M.GLASS + 0.9); if (q % 2) fx.push({ t: 'lamp', x: px, y: py, z: pz, s: 0.5 });
    }
    return;
  }
  if (w.water(i, j)) { // enkelte skær
    if (r < 0.035) { const [x, z] = toWorld(i + 0.4, j + 0.6); g.blob(x, -0.1, z, 0.9, 0.65, col('#8d8a82'), 0, i, 6); g.blob(x + 0.8, -0.2, z + 0.4, 0.6, 0.45, col('#9b978d'), 0, j, 6); }
    return;
  }
  let near = false; for (const [a, b] of D8) if (w.nf(i + a, j + b)) near = true;
  if (r < 0.3) flowers(g, w, i, j, near ? 12 : 5, 17);
  if (near && r > 0.5 && r < 0.75) { const u = 0.3 + r * 0.4, [x, z] = toWorld(i + u, j + 0.5), y = w.height(i + u, j + 0.5); if (y > 0.6) { g.blob(x, y + 0.25, z, 0.55, 0.45, col('#6d9850'), M.LEAF, i, 6); g.blob(x + 0.7, y + 0.2, z + 0.3, 0.4, 0.35, col('#83a857'), M.LEAF, j, 6); } }
  if (r > 0.93) { const [x, z] = toWorld(i + 0.5, j + 0.4), y = w.height(i + 0.5, j + 0.4); if (y > 0.4) { g.blob(x, y + 0.1, z, 0.55, 0.42, col('#9d978b'), 0, i * j, 6); g.blob(x + 0.55, y + 0.05, z + 0.35, 0.3, 0.25, col('#aaa498'), 0, i, 6); } }
}
export { Geo, col };
