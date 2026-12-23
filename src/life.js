// Alt det der bevæger sig: beboere, røg, møllevinger, ænder, både, måger, sne.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { N, K, D4, hash, toWorld } from './world.js';
import { Geo, col, WALLS } from './mesher.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); return q; };
const tmp = new THREE.Object3D(), tc = new THREE.Color();
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Life {
  constructor(sc, getWorld) {
    this.sc = sc; this.world = getWorld; this.root = new THREE.Group(); sc.scene.add(this.root); this.dyn = new THREE.Group(); this.root.add(this.dyn);
    this.moving = []; this.smokes = []; this.puffs = [];
    const tex = this.tex = glowTex();
    // Lygteskær
    this.glowMat = new THREE.PointsMaterial({ map: tex, color: '#ffc46b', size: 3.4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexColors: true });
    this.glow = new THREE.Points(new THREE.BufferGeometry(), this.glowMat); this.glow.frustumCulled = false; this.root.add(this.glow);
    this.poolMat = new THREE.MeshBasicMaterial({ map: tex, color: '#ff9f45', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.poolMat, 260); this.pools.frustumCulled = false; this.pools.renderOrder = 2; this.root.add(this.pools);
    // Beboere
    const M = 26; this.maxP = M; this.people = [];
    const bg = new THREE.CapsuleGeometry(0.2, 0.55, 3, 8).translate(0, 0.62, 0), hg = new THREE.SphereGeometry(0.19, 10, 8).translate(0, 1.32, 0), kg = new THREE.ConeGeometry(0.21, 0.32, 8).translate(0, 1.57, 0);
    this.pb = new THREE.InstancedMesh(bg, lam('#fff'), M); this.ph = new THREE.InstancedMesh(hg, lam('#f0c6a2'), M); this.pk = new THREE.InstancedMesh(kg, lam('#fff'), M);
    for (const m of [this.pb, this.ph, this.pk]) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
    // Røg
    this.sm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#fff', emissive: '#8a8f96', transparent: true, opacity: 0.3, depthWrite: false }), 90); this.sm.frustumCulled = false; this.sm.count = 0; this.root.add(this.sm);
    // Støvpuf når man bygger
    this.pf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), lam('#fff'), 72); this.pf.frustumCulled = false; this.pf.count = 0; this.root.add(this.pf);
    // Måger
    this.gulls = []; const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.22, 0, 0, 0.22, 1.3, 0.12, 0.05], 3)); wg.computeVertexNormals();
    for (let k = 0; k < 7; k++) { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide }), a = new THREE.Mesh(wg, m), b = new THREE.Mesh(wg, m); b.scale.x = -1; g.add(a, b); this.root.add(g); this.gulls.push({ g, a, b, r: 22 + hash(k, 1) * 60, h: 20 + hash(k, 2) * 18, s: 0.08 + hash(k, 3) * 0.08, p: hash(k, 4) * 6.28 }); }
    // Luftballon
    const bl = this.balloon = new THREE.Group(), eg = new THREE.SphereGeometry(5, 16, 12), cs = []; const A = new THREE.Color('#d9583b'), B = new THREE.Color('#fbf4e6');
    for (let k = 0; k < eg.attributes.position.count; k++) { const a = Math.atan2(eg.attributes.position.getZ(k), eg.attributes.position.getX(k)), c = Math.round((a + Math.PI) / (Math.PI / 4)) % 2 ? A : B; cs.push(c.r, c.g, c.b); }
    eg.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); bl.add(mesh(eg, new THREE.MeshLambertMaterial({ vertexColors: true })), mesh(new THREE.ConeGeometry(3.6, 3.6, 16, 1, true).rotateX(Math.PI), lam('#d9583b', { side: 2 }), 0, -4.9, 0), mesh(new THREE.BoxGeometry(1.7, 1.2, 1.7), lam('#8d6b4a'), 0, -7.8, 0)); this.root.add(bl);
    // Sne / blade / kronblade
    const n = 700, sp = new Float32Array(n * 3); for (let k = 0; k < n; k++) { sp[k * 3] = Math.random() * 80 - 40; sp[k * 3 + 1] = Math.random() * 45; sp[k * 3 + 2] = Math.random() * 80 - 40; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); this.snowMat = new THREE.PointsMaterial({ map: tex, color: '#fff', size: 0.55, transparent: true, opacity: 0, depthWrite: false, fog: false }); this.snow = new THREE.Points(sg, this.snowMat); this.snow.frustumCulled = false; this.root.add(this.snow);
  }

  refresh() {
    const w = this.world(), fx = this.sc.allFx();
    this.dyn.traverse((o) => { if (o.geometry) { o.geometry.dispose(); if (o.material !== this.sc.material) o.material.dispose(); } }); this.dyn.clear(); this.moving = [];
    this.smokes = fx.filter((f) => f.t === 'smoke').map((f, k) => ({ ...f, p: hash(k, 3) }));
    const L = fx.filter((f) => f.t === 'lamp'), pos = [], cs = []; for (const l of L) { pos.push(l.x, l.y, l.z); const b = Math.min(1, 0.35 + l.s * 0.4); cs.push(b, b, b); }
    this.glow.geometry.dispose(); this.glow.geometry = new THREE.BufferGeometry(); this.glow.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.glow.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
    const pl = fx.filter((f) => f.t === 'pool').slice(0, 260); pl.forEach((p, k) => { tmp.position.set(p.x, this.groundY(p.x, p.z) + 0.12, p.z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(p.s * 1.25); tmp.updateMatrix(); this.pools.setMatrixAt(k, tmp.matrix); }); this.pools.count = pl.length; this.pools.instanceMatrix.needsUpdate = true;
    for (const f of fx) this['add_' + f.t]?.(f, w);
    this.syncPeople(w);
  }
  groundY(x, z) { return this.ground(x, z); }
  own(geo) { return new THREE.Mesh(geo.build(), this.sc.material); }
  add_sails(f) {
    const g = new THREE.Group(), q = new Geo();
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), P = (u, v) => [0, u * s + v * c, u * c - v * s]; q.quad(P(0, -0.07), P(4.4, -0.07), P(4.4, 0.07), P(0, 0.07), col('#6a4a35')); q.quad(P(0.9, 0.07), P(4.3, 0.07), P(4.3, 0.95), P(0.9, 0.95), col('#fbf4e6')); for (let e = 0; e < 5; e++) { const u = 0.9 + e * 0.85; q.quad(P(u - 0.03, 0.07), P(u + 0.03, 0.07), P(u + 0.03, 0.98), P(u - 0.03, 0.98), col('#a98862')); } }
    const m = this.own(q); g.add(m); g.position.set(f.x, f.y, f.z); g.rotation.y = -f.a; g.scale.setScalar(f.s); this.dyn.add(g); this.moving.push((t) => { m.rotation.x = t * 0.7; });
  }
  add_beam(f) {
    const g = new THREE.Group(), geo = new THREE.ConeGeometry(5, 60, 16, 1, true).translate(0, -30, 0).rotateZ(Math.PI / 2), cs = [], p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const v = 1 - Math.min(1, Math.abs(p.getX(k)) / 60); cs.push(v, v * 0.85, v * 0.55); } geo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), a = new THREE.Mesh(geo, m); g.add(a); g.position.set(f.x, f.y, f.z); this.dyn.add(g);
    this.moving.push((t) => { g.rotation.y = t * 0.6; const n = this.sc.u.uNight.value; m.opacity = n * 0.17; a.visible = n > 0.05; });
  }
  add_flag(f) {
    const geo = new THREE.PlaneGeometry(2, 1.3, 10, 4).translate(1, -0.65, 0).toNonIndexed(), p = geo.attributes.position, cs = [], b = p.array.slice();
    for (let k = 0; k < p.count; k += 3) { const x = (p.getX(k) + p.getX(k + 1) + p.getX(k + 2)) / 3, y = (p.getY(k) + p.getY(k + 1) + p.getY(k + 2)) / 3, w = (x > 0.6 && x < 0.8) || (y < -0.5 && y > -0.8); tc.set(w ? '#fff' : '#c8282f'); for (let q = 0; q < 3; q++) cs.push(tc.r, tc.g, tc.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: 2 })); m.position.set(f.x, f.y, f.z); this.dyn.add(m);
    this.moving.push((t) => { for (let k = 0; k < p.count; k++) p.array[k * 3 + 2] = Math.sin(b[k * 3] * 3 - t * 5) * 0.14 * b[k * 3]; p.needsUpdate = true; });
  }
  add_fountain(f) {
    const q = new Geo(), st = col('#cbbfab'); q.cyl(f.x, f.z, f.y - 0.1, f.y + 0.55, 1.75, 1.8, 14, st, 8); q.cyl(f.x, f.z, f.y + 0.55, f.y + 0.56, 1.8, 1.5, 14, st); q.cyl(f.x, f.z, f.y + 0.42, f.y + 0.43, 1.5, 1.5, 14, col('#7cc3cc'), 0, true); q.cyl(f.x, f.z, f.y, f.y + 1.35, 0.25, 0.2, 8, st, 8); q.cyl(f.x, f.z, f.y + 1.2, f.y + 1.5, 0.25, 0.75, 10, st, 8); q.cyl(f.x, f.z, f.y + 1.46, f.y + 1.47, 0.68, 0.68, 10, col('#8fd0d6'), 0, true);
    const m = this.own(q); this.dyn.add(m);
    const D = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: '#dff5f7' }), 48); D.frustumCulled = false; this.dyn.add(D);
    // Om vinteren rejses byens juletræ i stedet.
    const x = new Geo(), lights = []; x.cyl(f.x, f.z, f.y, f.y + 0.9, 0.3, 0.3, 6, col('#7a5a42')); for (let k = 0; k < 5; k++) x.cyl(f.x, f.z, f.y + 0.7 + k * 1.25, f.y + 2.8 + k * 1.3, 2.2 - k * 0.42, 0.05, 9, col(k & 1 ? '#3f7458' : '#386a50'), 0, false, 0.7);
    for (let k = 0; k < 46; k++) { const h = k / 46, a = k * 2.4, r = 2.1 * (1 - h) + 0.12; x.blob(f.x + Math.cos(a) * r, f.y + 1 + h * 6.2, f.z + Math.sin(a) * r, 0.13, 0.13, col(['#ffe2a0', '#e2574f', '#ffe2a0', '#f2b33d'][k % 4]), k % 2 ? 0 : 5.9, k, 5); if (!(k % 6)) lights.push([f.x + Math.cos(a) * r, f.y + 1 + h * 6.2, f.z + Math.sin(a) * r]); }
    x.blob(f.x, f.y + 8, f.z, 0.38, 0.45, col('#ffd860'), 5.9, 3, 5);
    const tr = this.own(x); this.dyn.add(tr); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([...lights.flat(), f.x, f.y + 8, f.z], 3)); const pm = new THREE.PointsMaterial({ map: this.tex, color: '#ffc46b', size: 2.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), pt = new THREE.Points(pg, pm); this.dyn.add(pt);
    this.moving.push((t) => {
      const wi = this.sc.season === 3; m.visible = D.visible = !wi; tr.visible = wi; pt.visible = wi; pm.opacity = 0.15 + this.sc.u.uNight.value * 0.6;
      if (!wi) { for (let k = 0; k < 48; k++) { const a = (k % 12) / 12 * 6.283, q = (t * 0.9 + k * 0.137) % 1, r = 0.12 + q * 1.2; tmp.position.set(f.x + Math.cos(a) * r, f.y + 1.55 + q * 1.5 - q * q * 2.6, f.z + Math.sin(a) * r); tmp.scale.setScalar(1); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); D.setMatrixAt(k, tmp.matrix); } D.instanceMatrix.needsUpdate = true; }
    });
  }
  add_boat(f) {
    const q = new Geo(), c = col(WALLS[f.c][0]), cr = col('#fbf4e6'), wd = col('#8d6b4a'), rows = [[-1.7, 0.55], [-0.9, 0.78], [0.3, 0.8], [1.2, 0.5], [1.95, 0.03]];
    for (let k = 0; k < 4; k++) { const [a, r] = rows[k], [b, s] = rows[k + 1]; for (const d of [-1, 1]) { q.quad([a, -0.25, d * r * 0.55], [b, -0.25, d * s * 0.55], [b, 0.42 + k * 0.03, d * s], [a, 0.4 + k * 0.02, d * r], c); q.quad([a, 0.36, d * r], [b, 0.38, d * s], [b, 0.5, d * s * 1.04], [a, 0.48, d * r * 1.04], cr); } q.flat([a, 0.1, -r * 0.8], [b, 0.1, -s * 0.8], [b, 0.1, s * 0.8], [a, 0.1, r * 0.8], wd, 7); }
    q.quad([-1.7, -0.25, -0.3], [-1.7, -0.25, 0.3], [-1.7, 0.45, 0.55], [-1.7, 0.45, -0.55], c); q.box(-0.5, 0.25, 0, 0.35, 0.12, 1.4, wd); q.cyl(0.5, 0, 0.1, 4.2, 0.05, 0.03, 5, wd); q.tri([0.42, 0.7, 0], [-1.5, 0.75, 0], [0.45, 4, 0], cr); q.tri([0.56, 0.7, 0], [1.75, 0.7, 0], [0.5, 3.7, 0], c);
    const m = this.own(q); m.position.set(f.x, 0, f.z); m.rotation.y = f.a; this.dyn.add(m); this.moving.push((t) => { m.position.y = Math.sin(t * 1.3 + f.x) * 0.06; m.rotation.x = Math.sin(t * 0.9 + f.z) * 0.05; });
  }
  add_ducks(f) {
    for (let k = 0; k < 3; k++) {
      const q = new Geo(), c = col(k ? '#fbf4e6' : '#a98862'); q.blob(0, 0.14, 0, 0.32, 0.2, c, 0, k, 7); q.blob(0.27, 0.42, 0, 0.15, 0.15, k ? c : col('#3f7458'), 0, k, 6); q.box(0.45, 0.36, 0, 0.16, 0.06, 0.1, col('#ec9a3c')); const m = this.own(q); this.dyn.add(m);
      this.moving.push((t) => { const a = t * (0.16 + k * 0.03) + k * 2.1, r = 0.17 + k * 0.05, [x, z] = toWorld(f.i + 0.5 + Math.cos(a) * r, f.j + 0.5 + Math.sin(a) * r); m.position.set(x, 0.02 + Math.sin(t * 2 + k) * 0.02, z); m.rotation.y = -a - Math.PI / 2; });
    }
  }

  syncPeople(w) {
    const cells = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (w.isDeck(i, j)) cells.push([i, j]);
    this.deckCells = cells; const want = cells.length < 3 ? 0 : Math.min(this.maxP, Math.ceil(w.stats().floors * 0.7), Math.ceil(cells.length * 0.8));
    this.people = this.people.filter((p) => w.isDeck(p.i, p.j) && w.isDeck(p.ni, p.nj)).slice(0, want);
    while (this.people.length < want) { const [i, j] = cells[Math.floor(Math.random() * cells.length)], k = Math.floor(Math.random() * 1e6); this.people.push({ i, j, ni: i, nj: j, t: 1, sp: 0.16 + Math.random() * 0.12, off: (Math.random() - 0.5) * 0.4, k, x: null, wait: Math.random() * 3 }); }
    this.pb.count = this.ph.count = this.pk.count = want;
    this.people.forEach((p, k) => { this.pb.setColorAt(k, tc.set(WALLS[p.k % 10][0])); this.pk.setColorAt(k, tc.set(['#c4553a', '#35557a', '#fbf4e6', '#2f6b62', '#e0a33c'][p.k % 5])); });
    if (want) { this.pb.instanceColor.needsUpdate = true; this.pk.instanceColor.needsUpdate = true; }
  }
  puff(x, y, z, r = 2, tint = '#fff6e4') { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28 + Math.random(); this.puffs.push({ x: x + Math.cos(a) * r * 0.6, y: y + 0.2, z: z + Math.sin(a) * r * 0.6, vx: Math.cos(a) * 2.6, vz: Math.sin(a) * 2.6, vy: 1 + Math.random() * 1.3, t: 0, s: 0.28 + Math.random() * 0.26, c: tint }); } if (this.puffs.length > 72) this.puffs.splice(0, this.puffs.length - 72); }

  update(dt, t, focus) {
    const w = this.world(), n = this.sc.u.uNight.value, inst = (m, k) => { tmp.updateMatrix(); m.setMatrixAt(k, tmp.matrix); };
    if (this.sc.fxDirty) { this.sc.fxDirty = false; this.refresh(); }
    for (const f of this.moving) f(t);
    this.glowMat.opacity = n * 0.85; this.glow.visible = n > 0.02; this.poolMat.opacity = n * 0.42; this.pools.visible = n > 0.02;
    this.people.forEach((p, k) => {
      if (p.wait > 0) p.wait -= dt; else p.t += dt * p.sp;
      if (p.t >= 1) {
        const pi = p.i, pj = p.j; p.i = p.ni; p.j = p.nj; p.t = 0;
        let o = D4.map(([a, b]) => [p.i + a, p.j + b]).filter(([a, b]) => w.isDeck(a, b)); if (o.length > 1) o = o.filter(([a, b]) => a !== pi || b !== pj);
        if (o.length) [p.ni, p.nj] = o[Math.floor(Math.random() * o.length)]; if (w.kd(p.i, p.j) === K.PLAZA && Math.random() < 0.3) p.wait = 1 + Math.random() * 4;
      }
      const gx = p.i + 0.5 + (p.ni - p.i) * p.t + p.off * 0.8, gy = p.j + 0.5 + (p.nj - p.j) * p.t + p.off * 0.8, [x, z] = toWorld(gx, gy), y = w.surface(gx, gy);
      if (p.x === null) { p.x = x; p.z = z; p.a = 0; }
      if (Math.hypot(x - p.x, z - p.z) > 0.002) p.a = Math.atan2(x - p.x, z - p.z); p.x = x; p.z = z;
      const go = p.wait > 0 ? 0 : 1; tmp.position.set(x, y + Math.abs(Math.sin(t * 7 + p.k)) * 0.07 * go, z); tmp.rotation.set(0, p.a, Math.sin(t * 7 + p.k) * 0.07 * go); tmp.scale.setScalar(0.88 + (p.k % 7) * 0.035);
      inst(this.pb, k); inst(this.ph, k); inst(this.pk, k);
    });
    if (this.people.length) this.pb.instanceMatrix.needsUpdate = this.ph.instanceMatrix.needsUpdate = this.pk.instanceMatrix.needsUpdate = true;
    // Røg fra de nærmeste skorstene
    const S = this.smokes; if (S.length > 18 && (!this.sortT || t - this.sortT > 1)) { this.sortT = t; S.sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z)); }
    let q = 0; for (const s of S.slice(0, 18)) for (let k = 0; k < 5; k++) { const a = (t * 0.17 + k / 5 + s.p) % 1; tmp.position.set(s.x + a * a * 2.6 + Math.sin(a * 7 + s.p * 9) * 0.14, s.y + a * 3.8, s.z + a * a * 0.9); tmp.scale.setScalar(Math.sin(Math.min(1, a * 1.25) * Math.PI) * 0.42 * (0.5 + a) + 0.001); tmp.rotation.set(a, a * 2, 0); inst(this.sm, q++); } this.sm.count = q; this.sm.instanceMatrix.needsUpdate = true;
    this.puffs = this.puffs.filter((p) => (p.t += dt) < 0.6); this.puffs.forEach((p, k) => { const e = p.t / 0.6; tmp.position.set(p.x + p.vx * p.t * (1 - e * 0.5), p.y + p.vy * p.t, p.z + p.vz * p.t * (1 - e * 0.5)); tmp.scale.setScalar(p.s * (1 - e)); tmp.rotation.set(k, k, 0); inst(this.pf, k); this.pf.setColorAt(k, tc.set(p.c)); });
    this.pf.count = this.puffs.length; if (this.puffs.length) { this.pf.instanceMatrix.needsUpdate = true; this.pf.instanceColor.needsUpdate = true; }
    for (const g of this.gulls) { const a = t * g.s + g.p; g.g.position.set(Math.cos(a) * g.r, g.h + Math.sin(t * 0.4 + g.p) * 2, Math.sin(a) * g.r * 0.8); g.g.rotation.y = -a; const f = Math.sin(t * 5 + g.p) * 0.45 * Math.max(0, Math.sin(t * 0.5 + g.p)) + 0.12; g.a.rotation.z = f; g.b.rotation.z = -f; g.g.visible = n < 0.8; }
    const ba = t * 0.012 + 1; this.balloon.position.set(Math.cos(ba) * 150, 62 + Math.sin(t * 0.2) * 3, Math.sin(ba) * 150); this.balloon.visible = n < 0.8;
    const sn = this.sc.u.uSnow.value; this.snow.visible = sn > 0.02; if (this.snow.visible) { this.snowMat.opacity = sn * 0.85; const p = this.snow.geometry.attributes.position, a = p.array; for (let k = 0; k < a.length; k += 3) { a[k + 1] -= dt * (1.6 + (k % 5) * 0.25); a[k] += Math.sin(t + k) * dt * 0.5; if (a[k + 1] < 0) a[k + 1] += 45; } p.needsUpdate = true; this.snow.position.set(focus.x, Math.max(0, focus.y - 12), focus.z); }
  }
}

export function makeWalker() {
  const g = new THREE.Group(), coat = lam('#e0a33c'), dark = lam('#35455a'), skin = lam('#f0c6a2'), red = lam('#c4553a');
  const body = mesh(new THREE.CapsuleGeometry(0.27, 0.42, 4, 12), coat, 0, 0.88, 0), head = mesh(new THREE.SphereGeometry(0.25, 14, 12), skin, 0, 1.5, 0), scarf = mesh(new THREE.TorusGeometry(0.19, 0.075, 8, 14).rotateX(Math.PI / 2), red, 0, 1.29, 0), tail = mesh(new RoundedBoxGeometry(0.13, 0.42, 0.06, 2, 0.02), red, 0.12, 1.1, -0.27);
  const hat = mesh(new THREE.SphereGeometry(0.265, 14, 8, 0, 6.29, 0, 1.5), red, 0, 1.55, 0), pom = mesh(new THREE.SphereGeometry(0.08, 8, 6), lam('#fbf4e6'), 0, 1.86, 0), pack = mesh(new RoundedBoxGeometry(0.36, 0.42, 0.2, 2, 0.06), lam('#2f6b62'), 0, 0.95, -0.3);
  const leg = (x) => { const p = new THREE.Group(); p.position.set(x, 0.56, 0); p.add(mesh(new THREE.CapsuleGeometry(0.09, 0.32, 3, 8), dark, 0, -0.26, 0), mesh(new RoundedBoxGeometry(0.17, 0.12, 0.3, 2, 0.04), lam('#6a4a35'), 0, -0.5, 0.05)); return p; };
  const arm = (x) => { const p = new THREE.Group(); p.position.set(x, 1.13, 0); p.rotation.z = x * 0.6; p.add(mesh(new THREE.CapsuleGeometry(0.075, 0.34, 3, 8), coat, 0, -0.22, 0), mesh(new THREE.SphereGeometry(0.08, 8, 6), skin, 0, -0.45, 0)); return p; };
  const parts = { l: leg(-0.13), r: leg(0.13), a: arm(-0.31), b: arm(0.31) }; g.add(body, head, scarf, tail, hat, pom, pack, ...Object.values(parts)); g.userData.parts = parts; return g;
}
export function makeCar(color) {
  const g = new THREE.Group(), paint = lam(color), cr = lam('#fbf4e6'), glass = lam('#8fb7c4'), dk = lam('#2f3640'), chrome = lam('#d9dde0');
  const B = (w, h, d, r, m, x, y, z) => { const q = mesh(new RoundedBoxGeometry(w, h, d, 4, r), m, x, y, z); g.add(q); return q; };
  B(1.5, 0.55, 2.75, 0.22, paint, 0, 0.62, 0); B(1.3, 0.62, 1.45, 0.24, cr, 0, 1.12, -0.18); B(1.33, 0.36, 1.05, 0.08, glass, 0, 1.14, -0.18); B(1.05, 0.36, 1.48, 0.08, glass, 0, 1.14, -0.18);
  B(1.56, 0.12, 0.16, 0.05, chrome, 0, 0.42, 1.38); B(1.56, 0.12, 0.16, 0.05, chrome, 0, 0.42, -1.38); B(0.5, 0.14, 0.06, 0.02, dk, 0, 0.6, 1.375);
  B(0.95, 0.24, 0.65, 0.06, lam('#8d5a3a'), 0, 1.58, -0.2); B(0.5, 0.18, 0.5, 0.05, lam('#2f6b62'), 0.08, 1.78, -0.2); // bagage på taget
  const lm = new THREE.MeshLambertMaterial({ color: '#fff3cf', emissive: '#ffd98a', emissiveIntensity: 0.3 }); for (const x of [-0.5, 0.5]) { const l = mesh(new THREE.SphereGeometry(0.15, 12, 8), lm, x, 0.72, 1.32); l.scale.z = 0.5; g.add(l); B(0.2, 0.13, 0.05, 0.02, lam('#d63b30'), x, 0.68, -1.37); }
  const wheels = []; for (const z of [0.86, -0.86]) for (const x of [-0.7, 0.7]) { const p = new THREE.Group(), s = new THREE.Group(); p.position.set(x, 0.33, z); s.add(mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 16).rotateZ(Math.PI / 2), dk), mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.24, 8).rotateZ(Math.PI / 2), cr)); p.add(s); g.add(p); wheels.push({ p, s, front: z > 0 }); }
  g.userData = { wheels, lm }; return g;
}
export function makeShadow(tex, w, d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: '#1c2436', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = 2; return m; }
