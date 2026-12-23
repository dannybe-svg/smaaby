import { WALLS } from './mesher.js';
import { TIMES, SEASONS } from './scene.js';
import { FINDS, LANDS } from './world.js';
import { store } from './store.js';

const P = {
  house: '<path d="M4 20V10l8-6 8 6v10z"/><path d="M10 20v-6h4v6"/>', road: '<path d="M8 3c0 5-4 6-4 18M16 3c0 5 4 6 4 18M12 5v2M12 11v3M12 18v3"/>', plaza: '<path d="M4 20h16M6 20v-3h12v3M12 17v-6M8 11h8M12 3c-3 2-3 5 0 5s3-3 0-5z"/>', tree: '<circle cx="12" cy="9" r="6"/><path d="M12 21V11M12 15l3-2"/>', field: '<path d="M5 21V9M12 21V7M19 21V9M5 13c-2-1-2-3-2-4M5 13c2-1 2-3 2-4M12 11c-2-1-2-3-2-4M12 11c2-1 2-3 2-4M19 13c-2-1-2-3-2-4M19 13c2-1 2-3 2-4"/>', raise: '<path d="M3 20c4 0 5-7 9-7s5 7 9 7zM12 9V3M9 6l3-3 3 3"/>', lower: '<path d="M3 13c4 0 5 7 9 7s5-7 9-7M12 3v7M9 7l3 3 3-3"/>', erase: '<path d="M9 20l-5-5 10-11 7 7-9 9zM9 9l7 7M7 20h13"/>',
  worlds: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/>', undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5 5 0 010 10h-3"/>', redo: '<path d="M16 5l4 4-4 4"/><path d="M20 9H10a5 5 0 000 10h3"/>', sky: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>', pano: '<path d="M3 6c6 2.500 12 2.500 18 0v12c-6-2.500-12-2.500-18 0z"/><path d="M6 15l4-4 3 3 2-2 3 3"/>', cam: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.500"/>', book: '<path d="M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.500"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  walk: '<circle cx="13" cy="4.500" r="1.800"/><path d="M9 21l3-6 3 2v4M12 15l1-6-4 2v3M13 9l2 3h3"/>', car: '<path d="M4 17v-4l2-1 2-5h8l2 5 2 1v4zM6 12h12"/><circle cx="7.500" cy="17.500" r="1.800"/><circle cx="16.500" cy="17.500" r="1.800"/>', eye: '<path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0z"/><circle cx="12" cy="12" r="3"/>', bell: '<path d="M4 10v4h4l6 4V6L8 10zM17.500 9c1.500 2 1.500 4 0 6M20 7c2.500 3 2.500 7 0 10"/>', back: '<path d="M14 5l-7 7 7 7"/>', share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>', on: '<path d="M4 10v4h4l5 4V6L8 10zM17 9c1.500 2 1.500 4 0 6"/>', off: '<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/>', save: '<path d="M12 3v12M8 11l4 4 4-4M5 20h14"/>',
};
export const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
export const TOOLS = [['house', 'Hus'], ['road', 'Vej'], ['plaza', 'Torv'], ['tree', 'Natur'], ['field', 'Mark'], ['raise', 'Hæv'], ['lower', 'Grav'], ['erase', 'Fjern']];
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor(g) {
    this.g = g; const r = this.root = document.getElementById('ui');
    this.build = [
      el(`<div class="top"><button class="name" data-a="worlds" aria-label="Mine verdener">${ic('worlds')}<span></span></button><div class="sp"></div><button class="btn" data-a="undo" aria-label="Fortryd">${ic('undo')}</button><button class="btn" data-a="redo" aria-label="Gentag">${ic('redo')}</button></div>`),
      el(`<div class="side"><button class="btn" data-a="pano" aria-label="Se dig omkring i 360 grader" aria-pressed="false">${ic('pano')}</button><button class="btn" data-a="sky" aria-label="Lys og årstid">${ic('sky')}</button><button class="btn" data-a="photo" aria-label="Tag billede">${ic('cam')}</button><button class="btn" data-a="finds" aria-label="Opdagelser">${ic('book')}</button></div>`),
      el(`<div class="bottom"><button class="go" data-a="ride">${ic('walk')}Tag en tur</button><div class="row" role="group" aria-label="Husfarve">${WALLS.map(([c, n], k) => `<button class="hs" data-c="${k}" aria-label="${n}" style="--c:${c}"><i></i></button>`).join('')}</div><div class="dock" role="group" aria-label="Værktøjer">${TOOLS.map(([k, n]) => `<button class="tool" data-t="${k}">${ic(k)}${n}</button>`).join('')}</div></div>`),
    ];
    this.rideEl = el(`<div class="ride" hidden><button class="back" data-a="stop">${ic('back')}Byg videre</button><div class="tr"><button class="btn" data-a="sky" aria-label="Lys og årstid">${ic('sky')}</button><button class="btn" data-a="photo" aria-label="Tag billede">${ic('cam')}</button></div><div class="br"><button class="btn" data-a="horn" aria-label="Ding">${ic('bell')}</button><button class="btn" data-a="view" aria-label="Skift synsvinkel">${ic('eye')}</button><button class="btn" data-a="vehicle"></button></div><div class="stick idle"><i></i></div></div>`);
    r.append(...this.build, this.rideEl);
    r.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; g.audio.init(); if (b.dataset.t) g.setTool(b.dataset.t); else if (b.dataset.c && !b.closest('.sheet')) g.setColor(+b.dataset.c); else if (b.dataset.a) this.act(b.dataset.a, b); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (this.modal) this.close(); else if (g.ride.active) g.stopRide(); } });
  }
  act(a, b) {
    const g = this.g; ({ worlds: () => this.worlds(), undo: () => g.undo(), redo: () => g.redo(), pano: () => g.togglePano(), sky: () => this.skySheet(), photo: () => this.photoSheet(), finds: () => this.findSheet(), ride: () => g.startRide(store.pref('vehicle') || 'walk'), stop: () => g.stopRide(), vehicle: () => g.switchRide(), view: () => { g.ride.first = !g.ride.first; b.classList.toggle('on', g.ride.first); }, horn: () => (g.ride.kind === 'car' ? g.audio.horn() : g.audio.bell()) })[a]?.();
  }
  sync() {
    const g = this.g, q = (s) => this.root.querySelector(s); q('.name span').textContent = g.meta?.name || ''; q('[data-a=undo]').disabled = !g.undoS.length; q('[data-a=redo]').disabled = !g.redoS.length;
    for (const b of this.root.querySelectorAll('.dock .tool')) b.setAttribute('aria-pressed', b.dataset.t === g.build.tool); for (const b of this.root.querySelectorAll('.row .hs')) b.setAttribute('aria-pressed', +b.dataset.c === g.build.color);
    q('.row').style.visibility = g.build.tool === 'house' ? '' : 'hidden'; const p = q('[data-a=pano]'), on = g.build.mode === 'pano'; p.classList.toggle('on', on); p.setAttribute('aria-pressed', on);
    const ride = g.ride?.active; this.build.forEach((e) => { e.hidden = !!ride; }); this.rideEl.hidden = !ride; if (ride) { const car = g.ride.kind === 'car', v = q('[data-a=vehicle]'); v.innerHTML = ic(car ? 'walk' : 'car'); v.setAttribute('aria-label', car ? 'Stå ud og gå' : 'Kør i bil'); q('[data-a=view]').classList.toggle('on', g.ride.first); }
  }
  stick(o, dx = 0, dy = 0) { const s = this.rideEl.querySelector('.stick'); if (o) { s.classList.remove('idle'); s.style.left = o.x + 'px'; s.style.top = o.y + 'px'; s.style.bottom = 'auto'; s.firstChild.style.transform = `translate(${dx}px,${dy}px)`; } else { s.classList.add('idle'); s.style.left = 'calc(var(--l) + 88px)'; s.style.top = 'calc(100% - var(--b) - 98px)'; s.firstChild.style.transform = ''; } }
  toast(t, sub, star) { this.t?.remove(); clearTimeout(this.tt); this.t = el(`<div class="toast ${star ? 'star' : ''}" role="status">${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`); this.root.append(this.t); this.tt = setTimeout(() => this.t?.remove(), star ? 3400 : 3000 + (sub ? 1800 : 0)); }
  sheet(title, body) {
    this.close(); const s = this.modal = el(`<div class="scrim"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="x" aria-label="Luk">${ic('x')}</button></header><div class="body">${body}</div></section></div>`);
    s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('.x')) this.close(); }); this.root.append(s); this.g.build.enabled = false; s.querySelector('.x').focus({ preventScroll: true }); return s.querySelector('.body');
  }
  close() { this.modal?.remove(); this.modal = null; if (this.url) { URL.revokeObjectURL(this.url); this.url = null; } this.g.build.enabled = !this.g.ride?.active; }

  worlds() {
    this.g.save(true); const l = store.list(), b = this.sheet('Mine verdener', `<div class="worlds">${l.map((m) => `<div class="w ${m.id === this.g.meta.id ? 'cur' : ''}"><button class="open" data-id="${m.id}">${m.thumb ? `<img src="${m.thumb}" alt="">` : '<div class="ph"></div>'}<div class="m"><b>${esc(m.name)}</b><small>${when(m.updated)}</small></div></button><button class="more" data-id="${m.id}" aria-label="Mere om ${esc(m.name)}">${ic('more')}</button></div>`).join('')}</div><button class="cta new">${ic('plus')}Ny verden</button><button class="cta alt imp">Hent fra fil</button><button class="cta alt snd">${this.g.audio.on ? 'Slå lyd fra' : 'Slå lyd til'}</button>`);
    b.onclick = (e) => { const o = e.target.closest('.open'), m = e.target.closest('.more'); if (o) { this.close(); if (o.dataset.id !== this.g.meta.id) this.g.open(o.dataset.id); } else if (m) this.worldMenu(m.dataset.id); else if (e.target.closest('.new')) this.newSheet(); else if (e.target.closest('.snd')) e.target.closest('.snd').textContent = this.g.audio.toggle() ? 'Slå lyd fra' : 'Slå lyd til'; else if (e.target.closest('.imp')) this.importFile(); };
  }
  importFile() { const i = el('<input type="file" accept=".smaaby,.json,application/json">'); i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const o = JSON.parse(await f.text()); this.g.importWorld(o); this.close(); } catch { this.toast('Filen kunne ikke læses', 'Vælg en .smaaby-fil, du har gemt fra spillet'); } }; i.click(); }
  worldMenu(id) {
    const m = store.get(id), b = this.sheet(m.name, `<label class="lab" for="nm">Navn</label><input type="text" id="nm" maxlength="32" value="${esc(m.name)}"><button class="cta" data-k="open">Åbn og byg videre</button><button class="cta alt" data-k="link">${ic('share')}Del som link</button><button class="cta alt" data-k="file">${ic('save')}Gem som fil</button><button class="cta alt" data-k="copy">Lav en kopi</button><button class="cta alt" data-k="del">Slet verden</button>`);
    const i = b.querySelector('input'); i.onchange = () => { const n = i.value.trim(); if (n) this.g.rename(id, n); };
    b.onclick = async (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
      if (k === 'open') { this.close(); if (id !== this.g.meta.id) this.g.open(id); } else if (k === 'link') this.g.shareLink(id); else if (k === 'file') this.g.exportFile(id); else if (k === 'copy') { this.g.copy(id); this.worlds(); }
      else if (k === 'del') { const c = this.sheet(`Slet ${m.name}?`, '<p>Verdenen forsvinder fra denne enhed og kan ikke hentes tilbage. Gem den som fil først, hvis du er i tvivl.</p><button class="cta bad y">Slet verden</button><button class="cta alt n">Behold den</button>'); c.querySelector('.y').onclick = () => { this.g.remove(id); this.worlds(); }; c.querySelector('.n').onclick = () => this.worlds(); }
    };
  }
  newSheet() {
    let land = 'island'; const b = this.sheet('Ny verden', `<label class="lab" for="nm">Navn</label><input type="text" id="nm" maxlength="32" placeholder="${this.g.suggest()}"><span class="lab">Landskab</span><div class="seg two">${Object.entries(LANDS).map(([k, n]) => `<button data-l="${k}" aria-pressed="${k === land}">${n}</button>`).join('')}</div><button class="cta mk">Begynd at bygge</button>`);
    b.onclick = (e) => { const l = e.target.closest('[data-l]'); if (l) { land = l.dataset.l; b.querySelectorAll('[data-l]').forEach((x) => x.setAttribute('aria-pressed', x === l)); } else if (e.target.closest('.mk')) { const i = b.querySelector('input'); this.close(); this.g.create(i.value.trim() || i.placeholder, land); } };
  }
  skySheet() {
    const g = this.g, seg = (a, c, k) => `<div class="seg">${a.map((n, i) => `<button data-${k}="${i}" aria-pressed="${i === c}">${n}</button>`).join('')}</div>`, b = this.sheet('Lys og årstid', `<span class="lab">Tid på dagen</span>${seg(TIMES, g.meta.time, 'time')}<span class="lab">Årstid</span>${seg(SEASONS, g.meta.season, 'season')}`);
    this.modal.style.background = 'transparent';
    b.onclick = (e) => { const t = e.target.closest('[data-time],[data-season]'); if (!t) return; const k = t.dataset.time !== undefined ? 'time' : 'season'; g.setEnv(k, +t.dataset[k]); t.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === t)); };
  }
  findSheet() { const s = this.g.world.stats(), f = this.g.found, b = this.sheet('Opdagelser', `<div class="stats"><div><b>${s.houses}</b><span>huse</span></div><div><b>${s.people}</b><span>beboere</span></div><div><b>${f.size} af ${FINDS.length}</b><span>opdaget</span></div></div><ul class="finds">${FINDS.map(([k, n, h]) => `<li class="${f.has(k) ? 'got' : ''}"><i class="d"></i><div><b>${n}</b><span>${h}</span></div></li>`).join('')}</ul>`); return b; }
  photoSheet() {
    const b = this.sheet('Tag billede', `<div class="pano" hidden><img alt="Dit billede"></div><div class="seg two" style="margin-top:12px"><button data-p="view" aria-pressed="false">Udsigten her</button><button data-p="pano" aria-pressed="false">Panorama 360°</button></div><button class="cta sh" hidden>${ic('share')}Del eller gem</button>`); let blob = null;
    b.onclick = async (e) => {
      const p = e.target.closest('[data-p]'); if (p) { b.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-pressed', x === p)); const c = this.g.capture(p.dataset.p === 'pano'); blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); if (!b.isConnected) return; if (this.url) URL.revokeObjectURL(this.url); this.url = URL.createObjectURL(blob); const w = b.querySelector('.pano'); w.hidden = false; w.querySelector('img').src = this.url; w.scrollLeft = 0; b.querySelector('.sh').hidden = false; }
      else if (e.target.closest('.sh') && blob) this.g.shareBlob(blob, `${this.g.meta.name}.jpg`);
    };
  }
}
function when(t) { const d = Math.floor((Date.now() - t) / 60000); return d < 1 ? 'Lige nu' : d < 60 ? `${d} min. siden` : d < 1440 ? `${Math.floor(d / 60)} t. siden` : new Date(t).toLocaleDateString('da-DK', { day: 'numeric', month: 'short' }); }
