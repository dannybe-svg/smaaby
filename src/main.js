import '@fontsource-variable/gabarito/wght.css';
import './style.css';
import * as THREE from 'three';
import { World, generate, hamlet, analyze, toWorld, N, LH, FINDS } from './world.js';
import { Scene } from './scene.js';
import { WALLS, CH, NC } from './mesher.js';
import { Life } from './life.js';
import { Build, applyTool } from './build.js';
import { Ride } from './ride.js';
import { Audio2 } from './audio.js';
import { store, b64, unb64, packLink, unpackLink } from './store.js';
import { UI } from './ui.js';

const NAMES = ['Klitby', 'Solvig', 'Mågeø', 'Lyngsund', 'Birkevang', 'Havrebro', 'Stjernevig', 'Hyldenæs', 'Tangby', 'Vibehavn'];
const TIPS = { road: ['Hold fingeren nede og træk', 'så tegner du en hel vej'], raise: ['Hold nede og træk for at forme landet', 'Byg helt op til toppen, hvis du tør'], tree: ['Tryk igen på et træ', 'for at skifte mellem skov, gran, blomstrende og eng'], field: ['Tryk igen på en mark', 'for at skifte afgrøde'], lower: ['Grav ned til vandet', 'og lav søer, kanaler og sund'] };

class Game {
  constructor() {
    this.sc = new Scene(document.getElementById('c')); this.world = new World(); this.undoS = []; this.redoS = []; this.audio = new Audio2(); this.found = new Set(store.pref('found') || []);
    this.life = new Life(this.sc, () => this.world); this.life.ground = (x, z) => this.ride.ground(x, z);
    this.build = new Build(this.sc, this); this.ride = new Ride(this.sc, this, this.life.tex); this.build.color = store.pref('color') ?? 1; this.ui = new UI(this); this.ui.stick(null);
    const rs = () => this.sc.resize(innerWidth, innerHeight); addEventListener('resize', rs); rs();
    addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !this.ride.active && !this.ui.modal) { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); } });
    document.addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); if (document.hidden) this.save(); else this.last = performance.now(); }); addEventListener('pagehide', () => this.save());
    addEventListener('hashchange', () => this.fromLink());
  }
  async start() {
    const l = store.list(), cur = store.pref('current'), m = l.find((x) => x.id === cur) || l[0]; let ok = false;
    for (const c of [m, ...l.filter((x) => x !== m)]) if (c && !ok) { try { this.load(c); ok = true; } catch (e) { console.warn('Kunne ikke åbne', c.name, e); } }
    if (!ok) { this.create('Klitby', 'island', true); setTimeout(() => this.ui.toast('Tryk for at bygge', 'Træk for at dreje. Brug to fingre til at flytte og zoome.'), 900); }
    await this.fromLink(); this.last = performance.now(); requestAnimationFrame((t) => this.frame(t)); requestAnimationFrame(() => document.getElementById('boot')?.classList.add('off')); setTimeout(() => document.getElementById('boot')?.remove(), 900);
  }
  async fromLink() { const h = location.hash; if (!h.startsWith('#v=')) return; history.replaceState(null, '', location.pathname + location.search); try { this.importWorld(await unpackLink(h.slice(3))); } catch (e) { console.warn(e); this.ui.toast('Linket virkede ikke', 'Måske blev det klippet over undervejs'); } }

  // ---- Verdener
  suggest() { const u = new Set(store.list().map((m) => m.name)); return NAMES.find((n) => !u.has(n)) || `Småby ${u.size + 1}`; }
  create(name, land, first) {
    this.save(); const seed = first ? 11 : Math.floor(Math.random() * 1e6), w = generate(land, seed), c = first ? toWorld(...hamlet(w)) : [0, 0];
    this.load({ id: store.id(), name, created: Date.now(), updated: Date.now(), time: 1, season: 1, data: b64(w.encode()), cam: first ? { x: c[0], z: c[1], yaw: 0.55, pitch: 0.3, dist: 58 } : null }); this.save(true);
  }
  load(m) {
    const w = new World(); w.decode(unb64(m.data)); if (this.ride.active) this.stopRide(); this.world = w; this.meta = { ...m }; this.undoS = []; this.redoS = []; this.dirtySave = false;
    const { sp, found } = analyze(w); w.special = sp; this.here = found; this.sc.rebuild(w, Array.from({ length: NC * NC }, (_, k) => k)); this.sc.bakeHeights(w); this.sc.setEnv(m.time ?? 1, m.season ?? 1, true);
    Object.assign(this.build.cam, { x: 0, z: 0, yaw: 0.6, pitch: 0.36, dist: 95 }, m.cam || {}); Object.assign(this.build.cur, this.build.cam); this.build.mode = 'orbit'; store.pref('current', m.id); this.ui.sync();
  }
  open(id) { this.save(true); try { this.load(store.get(id)); } catch { this.ui.toast('Verdenen kunne ikke åbnes', 'Dine andre verdener er uændrede'); } }
  importWorld(o) { new World().decode(unb64(o.data)); this.save(); this.load({ id: store.id(), name: String(o.name || 'Delt verden').slice(0, 32), created: Date.now(), updated: Date.now(), time: [0, 1, 2, 3].includes(o.time) ? o.time : 1, season: [0, 1, 2, 3].includes(o.season) ? o.season : 1, data: o.data }); this.save(true); this.ui.toast(`${this.meta.name} er tilføjet`, 'Du finder den under Mine verdener'); }
  save(thumb) {
    clearTimeout(this.saveT); if (!this.meta) return; const c = this.build.cam, m = this.meta; if (this.dirtySave) m.updated = Date.now(); m.data = b64(this.world.encode()); m.cam = { x: c.x, z: c.z, yaw: c.yaw, pitch: c.pitch, dist: c.dist };
    if ((thumb || this.dirtySave) && !this.ride.active) { this.build.update(0.001); this.build.mark.visible = false; this.sc.stepEnv(0.001); m.thumb = this.sc.thumb(); }
    try { store.put(m); this.dirtySave = false; this.full = false; } catch { if (!this.full) this.ui.toast('Der er ikke plads til at gemme', 'Slet en gammel verden, eller gem denne som fil'); this.full = true; }
  }
  touch() { this.dirtySave = true; clearTimeout(this.saveT); this.saveT = setTimeout(() => this.save(), 1500); if (!this.asked) { this.asked = true; navigator.storage?.persist?.().catch(() => {}); } }
  rename(id, n) { if (id === this.meta.id) { this.meta.name = n; this.save(); this.ui.sync(); } else { const m = store.get(id); m.name = n; store.put(m); } }
  copy(id) { const m = store.get(id); try { store.put({ ...m, id: store.id(), name: `${m.name} kopi`.slice(0, 32), created: Date.now(), updated: Date.now() }); } catch { this.ui.toast('Der er ikke plads til en kopi'); } }
  remove(id) { store.del(id); if (id !== this.meta.id) return; this.meta = null; clearTimeout(this.saveT); const n = store.list()[0]; if (n) this.load(n); else this.create(this.suggest(), 'island'); }
  async shareLink(id) { const u = `${location.origin}${location.pathname}#v=${await packLink(store.get(id))}`, n = store.get(id).name; try { if (navigator.share) await navigator.share({ title: `${n} – Småby`, url: u }); else { await navigator.clipboard.writeText(u); this.ui.toast('Linket er kopieret'); } } catch (e) { if (e.name !== 'AbortError') this.ui.toast('Linket kunne ikke deles', 'Prøv at gemme verdenen som fil i stedet'); } }
  exportFile(id) { const { name, time, season, data } = store.get(id); this.shareBlob(new Blob([JSON.stringify({ app: 'smaaby', name, time, season, data })], { type: 'application/json' }), `${name}.smaaby.json`); }
  async shareBlob(blob, name) {
    const f = new File([blob], name, { type: blob.type }); if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // ---- Byggeri
  setTool(t) { this.build.tool = t; const seen = store.pref('tips') || {}; if (TIPS[t] && !seen[t]) { seen[t] = 1; store.pref('tips', seen); this.ui.toast(...TIPS[t]); } this.ui.sync(); }
  setColor(c) { this.build.color = c; this.build.tool = 'house'; store.pref('color', c); this.ui.sync(); }
  carColor() { return WALLS[this.build.color][0]; }
  beginStroke() { this.stroke = this.world.encode(); this.strokeHit = false; }
  endStroke() { if (this.strokeHit) this.pushUndo(this.stroke); this.stroke = null; }
  pushUndo(s) { this.undoS.push(s); if (this.undoS.length > 80) this.undoS.shift(); this.redoS = []; this.ui.sync(); }
  apply(cells, stroke) {
    const w = this.world, before = stroke ? null : w.encode(), hit = []; for (const [i, j] of cells) { const r = applyTool(w, this.build.tool, this.build.color, i, j); if (r) hit.push([i, j, r]); }
    if (!hit.length) { if (!stroke) { this.audio.nope(); this.ui.toast(this.build.tool === 'house' ? 'Højere går det ikke' : this.build.tool === 'erase' ? 'Her er ikke noget at fjerne' : this.build.tool === 'raise' ? 'Her er det højeste punkt' : this.build.tool === 'lower' ? 'Her er allerede vand' : this.build.tool === 'tree' || this.build.tool === 'field' ? 'Her står et hus' : 'Her er allerede bygget'); } return; }
    this.refresh(hit.map(([i, j]) => w.id(i, j)));
    for (const [i, j, r] of hit.slice(-6)) { const [x, z] = toWorld(i + 0.5, j + 0.5), n = w.nf(i, j), y = Math.max(0, w.surface(i + 0.5, j + 0.5)); this.sc.pop(x, z, n ? w.base(i, j) : y, r !== 'new'); this.life.puff(x, r === 'add' || r === 'del' ? y + n * 3 : y, z, 2, r === 'dig' || r === 'land' ? '#d8c493' : '#fff6e4'); this.lastHit = [i, j]; }
    const [i, j, r] = hit[hit.length - 1]; this.audio.act(r, r === 'land' || r === 'dig' ? w.lv(i, j) : w.nf(i, j)); if (stroke) this.strokeHit = true; else this.pushUndo(before); this.touch();
  }
  refresh(ids) {
    const w = this.world, d = new Set(), add = (i, j) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (w.in(i + a, j + b)) d.add(Math.floor((j + b) / CH) * NC + Math.floor((i + a) / CH)); };
    for (const k of ids) { const i = k % N, j = Math.floor(k / N); w.refreshHeights(i, j, i, j); add(i, j); } const { sp, found } = analyze(w); sp.forEach((s, k) => { if (s !== w.special[k]) add(k % N, Math.floor(k / N)); }); w.special = sp;
    this.sc.rebuild(w, d); this.sc.bakeHeights(w); this.here = found; this.checkFinds();
  }
  checkFinds() { const h = new Set(this.here); if (h.has('fountain') && this.meta?.season === 3) h.add('xmas'); const n = [...h].filter((k) => !this.found.has(k)); if (!n.length) return; n.forEach((k) => this.found.add(k)); store.pref('found', [...this.found]); this.audio.find(); navigator.vibrate?.([15, 40, 15]); const names = FINDS.filter((f) => n.includes(f[0])).map((f) => f[1]); this.ui.toast(names.join(' og '), n.length > 1 ? 'Nye opdagelser i din by' : 'Ny opdagelse i din by', true); }
  time(from, to) { if (!from.length || this.stroke) return; to.push(this.world.encode()); this.refresh(this.world.decode(from.pop())); this.audio.act('del'); this.touch(); this.ui.sync(); }
  undo() { this.time(this.undoS, this.redoS); } redo() { this.time(this.redoS, this.undoS); }
  setEnv(k, v) { this.meta[k] = v; this.sc.setEnv(this.meta.time, this.meta.season); this.checkFinds(); this.touch(); }
  togglePano() { this.build.setMode(this.build.mode === 'pano' ? 'orbit' : 'pano'); this.ui.sync(); if (this.build.mode === 'pano' && !store.pref('panoTip')) { store.pref('panoTip', 1); this.ui.toast('Du står midt i din verden', 'Drej dig rundt, og byg videre herfra'); } }
  capture(pano) { this.build.mark.visible = false; if (!pano) return this.sc.photo(); const p = this.ride.active ? this.sc.camera.position.clone() : this.build.eye(); if (this.ride.active) p.y += 1.5; return this.sc.panorama(p); }

  // ---- Tur
  startRide(kind) { this.save(true); if (!this.ride.start(kind)) { this.ui.toast('Der er ikke plads til at gå', 'Byg lidt land eller en vej først'); return; } this.build.enabled = false; this.build.markT = 0; this.build.mark.visible = false; store.pref('vehicle', kind); this.ui.sync(); if (!store.pref('rideTip')) { store.pref('rideTip', 1); this.ui.toast('Venstre tommel bevæger dig', 'Højre side drejer blikket'); } }
  switchRide() { this.ride.switch(this.ride.kind === 'car' ? 'walk' : 'car'); store.pref('vehicle', this.ride.kind); this.ui.sync(); }
  stopRide() { this.ride.stop(); this.build.enabled = true; this.ui.sync(); }

  tick(dt) { if (this.ride.active) this.ride.update(dt); else this.build.update(dt); this.life.update(dt, this.sc.u.uTime.value, this.ride.active ? { x: this.ride.x, y: this.ride.y, z: this.ride.z } : this.build.cur); this.sc.render(dt); }
  frame(now) {
    requestAnimationFrame((t) => this.frame(t)); if (document.hidden) return; const raw = (now - this.last) / 1000;
    // Spar på batteriet, når der ikke røres ved noget i byggetilstand
    if (this.build.pts.size || this.ride.active || this.ui.modal) this.busy = now; if (now - (this.busy || 0) > 6000 && raw < 0.03) return;
    this.last = now; const dt = Math.min(0.05, Math.max(0.001, raw)); this.tick(dt); this.audio.music(this.sc.u.uNight.value > 0.8);
    // Tilpas opløsningen til telefonens kræfter
    if (now - (this.busy || 0) < 6000 && raw < 0.25) { this.ft = (this.ft ?? 0.016) * 0.96 + raw * 0.04; if (now - (this.prT || 0) > 2500) { this.prT = now; const s = this.sc; if (this.ft > 0.027 && s.pr > 1) { s.pr = Math.max(1, s.pr - 0.25); s.resize(s.w, s.h); } else if (this.ft < 0.0175 && s.pr < s.maxPR && !this.lowered) { s.pr = Math.min(s.maxPR, s.pr + 0.25); s.resize(s.w, s.h); } if (this.ft > 0.027) this.lowered = true; } }
  }
}
const g = new Game(); g.start();
if (import.meta.env.DEV) { window.g = g; window.THREE = THREE; window.LH = LH; }
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Offline er ikke tilgængelig', e)));
