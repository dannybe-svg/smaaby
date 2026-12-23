// Verdensdata: gitter, "vredet" grid, højder, landskaber, serialisering.
export const N = 36;          // celler pr. side
export const CS = 5;          // cellestørrelse i meter
export const FH = 3;          // etagehøjde
export const MAXL = 6;
export const MAXF = 10;
export const INSET = 0.12;    // afstand fra cellekant til husmur
export const RW = 0.14;       // afstand fra cellekant til vejkant
export const DECK = 0.75;     // mindste højde for vej/bro/kaj
export const LH = [-1.7, 1, 2.6, 4.2, 5.8, 7.4, 9];
export const K = { NONE: 0, ROAD: 1, PLAZA: 2, TREE: 3, FIELD: 4 };
export const D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const DIAG = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
export const D8 = [...D4, ...DIAG];

export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y, s = 0) {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, y, s) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.15;

// Hjørnernes forskydning gør gitteret organisk, så veje og husrækker svinger.
const DX = new Float32Array((N + 1) ** 2), DY = new Float32Array((N + 1) ** 2);
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
  const k = j * (N + 1) + i;
  DX[k] = 0.95 * Math.sin(j * 0.3 + 0.6) + 0.4 * Math.sin(i * 0.37 + j * 0.21) + (hash(i, j, 1) - 0.5) * 0.2;
  DY[k] = 0.95 * Math.sin(i * 0.28 + 2.1) + 0.4 * Math.sin(j * 0.33 - i * 0.18 + 1) + (hash(i, j, 2) - 0.5) * 0.2;
}
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
function disp(gx, gy) {
  const x = cl(gx, 0, N), y = cl(gy, 0, N);
  const i = Math.min(N - 1, Math.floor(x)), j = Math.min(N - 1, Math.floor(y)), u = x - i, v = y - j;
  const k = j * (N + 1) + i, a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v, q = k + N + 1;
  return [DX[k] * a + DX[k + 1] * b + DX[q] * c + DX[q + 1] * d, DY[k] * a + DY[k + 1] * b + DY[q] * c + DY[q + 1] * d];
}
export function toWorld(gx, gy) {
  const d = disp(gx, gy);
  return [(gx + d[0] - N / 2) * CS, (gy + d[1] - N / 2) * CS];
}
export function toGrid(x, z) {
  const px = x / CS + N / 2, py = z / CS + N / 2;
  let gx = px, gy = py;
  for (let k = 0; k < 12; k++) {
    const d = disp(gx, gy), nx = px - d[0], ny = py - d[1];
    const e = Math.abs(nx - gx) + Math.abs(ny - gy);
    gx = nx; gy = ny;
    if (e < 0.0008) break;
  }
  return [gx, gy];
}

const HN = 2 * N + 1;
export class World {
  constructor() {
    this.level = new Uint8Array(N * N);
    this.kind = new Uint8Array(N * N);
    this.variant = new Uint8Array(N * N);
    this.floors = Array.from({ length: N * N }, () => []);
    this.hp = new Float32Array(HN * HN);
    this.special = new Array(N * N).fill(null);
    this.refreshHeights();
  }
  in(i, j) { return i >= 0 && j >= 0 && i < N && j < N; }
  id(i, j) { return j * N + i; }
  lv(i, j) { return this.in(i, j) ? this.level[j * N + i] : 0; }
  kd(i, j) { return this.in(i, j) ? this.kind[j * N + i] : 0; }
  nf(i, j) { return this.in(i, j) ? this.floors[j * N + i].length : 0; }
  water(i, j) { return this.lv(i, j) === 0; }
  isDeck(i, j) { const k = this.kd(i, j); return k === K.ROAD || k === K.PLAZA; }
  isPortal(i, j) { return this.kd(i, j) === K.ROAD && this.nf(i, j) > 0; }
  base(i, j) { const l = this.lv(i, j); return l === 0 ? DECK + 0.15 : LH[l] + 0.22; }
  // Er der en etage her, som kan vokse sammen med en nabo på samme niveau?
  hasFloor(i, j, f, lvl) {
    if (!this.in(i, j) || this.level[j * N + i] !== lvl) return false;
    if (this.round(i, j)) return false;
    return this.floors[j * N + i].length > f && !(f === 0 && this.isPortal(i, j));
  }
  round(i, j) { const s = this.special[j * N + i]; return s === 'lighthouse' || s === 'mill'; }
  refreshHeights(i0 = 0, j0 = 0, i1 = N - 1, j1 = N - 1) {
    const h = (i, j) => LH[this.lv(i, j)];
    for (let y = Math.max(0, 2 * j0 - 1); y <= Math.min(HN - 1, 2 * j1 + 3); y++)
      for (let x = Math.max(0, 2 * i0 - 1); x <= Math.min(HN - 1, 2 * i1 + 3); x++) {
        const i = x >> 1, j = y >> 1;
        let v;
        if (x & 1 && y & 1) v = h(i, j);
        else if (x & 1) v = (h(i, j) + h(i, j - 1)) / 2;
        else if (y & 1) v = (h(i, j) + h(i - 1, j)) / 2;
        else v = (h(i, j) + h(i - 1, j) + h(i, j - 1) + h(i - 1, j - 1)) / 4;
        this.hp[y * HN + x] = v;
      }
  }
  // Terrænhøjde; deck=true løfter til vej-/kajhøjde.
  height(gx, gy, deck = false) {
    const x = cl(gx * 2, 0, HN - 1.0001), y = cl(gy * 2, 0, HN - 1.0001);
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * HN + i, H = this.hp;
    let a = H[k], b = H[k + 1], c = H[k + HN], d = H[k + HN + 1];
    if (deck) { a = Math.max(a, DECK); b = Math.max(b, DECK); c = Math.max(c, DECK); d = Math.max(d, DECK); }
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  }
  surface(gx, gy) {
    if (gx < 0 || gy < 0 || gx >= N || gy >= N) return LH[0];
    return this.height(gx, gy, this.isDeck(Math.floor(gx), Math.floor(gy)));
  }
  roadOpen(i, j, s) { return this.isDeck(i + D4[s][0], j + D4[s][1]); }
  // Ligger punktet inde i husets fodaftryk?
  inHouse(i, j, u, v, m = INSET) {
    const L = this.lv(i, j), nb = (a, b) => this.hasFloor(i + a, j + b, 0, L);
    const sx = u < m ? -1 : u > 1 - m ? 1 : 0, sy = v < m ? -1 : v > 1 - m ? 1 : 0;
    if (!sx && !sy) return true;
    if (this.round(i, j)) return false;
    if (sx && !nb(sx, 0)) return false;
    if (sy && !nb(0, sy)) return false;
    return !(sx && sy) || nb(sx, sy);
  }
  trees(i, j) {
    const id = this.id(i, j);
    if (this.kind[id] !== K.TREE || this.level[id] === 0) return [];
    const v = this.variant[id] % 4;
    if (v === 3) return [];
    let around = 0, house = 0;
    for (const [a, b] of D8) { if (this.kd(i + a, j + b) === K.TREE) around++; if (this.nf(i + a, j + b)) house++; }
    const n = this.special[id] === 'grove' ? 2 : around > 3 ? 4 : around > 0 ? 3 : 1 + (hash(i, j, 5) > 0.5 ? 1 : 0);
    const spots = [[0.27, 0.3], [0.72, 0.7], [0.7, 0.24], [0.26, 0.74]], out = [];
    for (let k = 0; k < n; k++) {
      const r = (q) => hash(i * 7 + k, j * 5, q + 20);
      const c = n === 1 ? [0.5, 0.5] : spots[k];
      const [x, z] = toWorld(i + c[0] + (r(1) - 0.5) * 0.2, j + c[1] + (r(2) - 0.5) * 0.2);
      let type = v === 1 ? 'pine' : v === 2 ? 'blossom' : this.level[id] >= 4 ? 'pine' : r(3) < 0.22 && !house ? 'pine' : r(3) < 0.42 ? 'birch' : 'oak';
      const gg = toGrid(x, z);
      out.push({ x, z, y: this.height(gg[0], gg[1]), s: 0.8 + r(4) * 0.55, type, r: r(5) });
    }
    return out;
  }
  encode() {
    const b = [2, N];
    for (let k = 0; k < N * N; k++) {
      const f = this.floors[k];
      b.push(this.level[k] | (this.kind[k] << 4), this.variant[k] | (f.length << 4), ...f);
    }
    return Uint8Array.from(b);
  }
  // Returnerer ændrede celler. Kaster fejl ved ugyldige data uden at røre verdenen.
  decode(b) {
    if (!b || b[0] !== 2 || b[1] !== N) throw new Error('Ukendt verdensformat');
    const cells = [];
    let p = 2;
    for (let k = 0; k < N * N; k++) {
      if (p + 2 > b.length) throw new Error('Ufuldstændig verden');
      const a = b[p++], c = b[p++], n = c >> 4, lv = a & 15, kd = a >> 4;
      if (lv > MAXL || kd > 4 || n > MAXF || p + n > b.length) throw new Error('Ugyldig verden');
      const f = Array.from(b.subarray(p, p + n), (x) => x % 10);
      p += n;
      cells.push([lv, kd, c & 15, f]);
    }
    const changed = [];
    cells.forEach(([lv, kd, va, f], k) => {
      if (this.level[k] !== lv || this.kind[k] !== kd || this.variant[k] !== va || this.floors[k].join() !== f.join()) {
        this.level[k] = lv; this.kind[k] = kd; this.variant[k] = va; this.floors[k] = f; changed.push(k);
      }
    });
    this.refreshHeights();
    return changed;
  }
  stats() {
    let houses = 0, floors = 0, roads = 0;
    for (let k = 0; k < N * N; k++) { const n = this.floors[k].length; if (n) houses++; floors += n; if (this.kind[k] === K.ROAD) roads++; }
    return { houses, floors, roads, people: floors * 2 };
  }
}

export const LANDS = {
  island: 'Øen', fjord: 'Fjorden', hills: 'Bakkerne', skerries: 'Skærgården',
};
export function generate(type, seed) {
  const w = new World();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N * 2 - 1, y = (j + 0.5) / N * 2 - 1;
    const n = fbm(i * 0.13 + 40, j * 0.13 + 40, seed), r = Math.hypot(x, y);
    const rim = Math.max(0, Math.max(Math.abs(x), Math.abs(y)) - 0.78) * 6;
    let h;
    if (type === 'fjord') {
      const bend = Math.sin(y * 2.6 + seed % 6) * 0.26;
      h = Math.abs(x - bend) * 3.6 - 0.75 + (n - 0.5) * 2.4 - rim * 3;
    } else if (type === 'hills') h = 1.2 + (n - 0.36) * 9 - r * r * 1.6 - rim * 3;
    else if (type === 'skerries') h = (fbm(i * 0.24 + 9, j * 0.24 + 9, seed) - 0.5) * 8 + 0.35 - r * 0.7 - rim * 3;
    else h = 2.1 - r * 2.7 + (n - 0.5) * 3.4 + Math.max(0, 0.5 - Math.hypot(x + 0.3, y + 0.35)) * 6;
    const k = w.id(i, j);
    w.level[k] = Math.max(0, Math.min(MAXL, Math.floor(h + 0.4)));
    if (w.level[k] > 0 && fbm(i * 0.3, j * 0.3, seed + 99) > 0.57 && hash(i, j, seed + 3) > 0.25) {
      w.kind[k] = K.TREE; w.variant[k] = w.level[k] > 2 ? 1 : 0;
    }
  }
  w.refreshHeights();
  return w;
}
// En lille landsby, så første møde med spillet ikke er en tom ø.
export function hamlet(w) {
  let best = null, bs = -1e9;
  for (let j = 7; j < N - 8; j++) for (let i = 8; i < N - 9; i++) {
    let s = -Math.hypot(i - N / 2, j - N / 2) * 0.25;
    for (let b = -3; b <= 3; b++) for (let a = -5; a <= 5; a++) s += w.lv(i + a, j + b) === 1 ? 1 : w.lv(i + a, j + b) === 2 ? 0.3 : -0.4;
    if (s > bs) { bs = s; best = [i, j]; }
  }
  const [ci, cj] = best;
  const set = (a, b, kind, floors = [], v = 0) => {
    const k = w.id(ci + a, cj + b);
    if (w.level[k] === 0 && kind !== K.ROAD && kind !== K.PLAZA) return;
    w.kind[k] = kind; w.floors[k] = floors; w.variant[k] = v;
  };
  for (let a = -5; a <= 5; a++) set(a, 0, K.ROAD);
  for (let b = 1; b <= 3; b++) set(-1, b, K.ROAD);
  set(-4, -1, 0, [0, 0]); set(-3, -1, 0, [1]); set(-1, -1, 0, [2, 2]); set(0, -1, 0, [3, 3, 3]); set(1, -1, 0, [4, 4]);
  set(3, -1, K.TREE, [], 2); set(-3, 1, 0, [0]); set(-2, 2, 0, [5, 5]); set(-3, 2, K.TREE);
  set(0, 1, K.PLAZA); set(1, 1, K.PLAZA); set(0, 2, K.PLAZA); set(1, 2, K.PLAZA);
  set(2, 1, 0, [6, 6]); set(2, 2, 0, [6]); set(4, 1, K.FIELD); set(4, 2, K.FIELD); set(5, 1, K.FIELD, [], 1); set(5, 2, K.FIELD, [], 1);
  w.refreshHeights();
  return [ci, cj];
}

// Særlige steder opstår af måden man bygger på.
export const FINDS = [
  ['gate', 'Byporten', 'Byg et hus oven på en vej'],
  ['bridge', 'Broen', 'Før en vej ud over vandet'],
  ['jetty', 'Bådebroen', 'Læg et torv på vandet'],
  ['fountain', 'Springvandet', 'Lav et torv på 3 × 3'],
  ['court', 'Gårdhaven', 'Lad fire huse omkranse et tomt felt'],
  ['lighthouse', 'Fyrtårnet', 'Et tårn på 5 etager, alene ved vandet'],
  ['mill', 'Møllen', 'Et enligt hus på 2–4 etager med 3 marker omkring'],
  ['clock', 'Rådhustårnet', 'Et hus på 5 etager ved et torv'],
  ['pond', 'Gadekæret', 'Et enkelt felt vand omgivet af land'],
  ['grove', 'Rådyrets lysning', 'Plant en skov på 3 × 3'],
  ['summit', 'Udsigten', 'Byg et hus på det højeste niveau'],
  ['xmas', 'Juletræet', 'Se springvandet om vinteren'],
];
export function analyze(w) {
  const sp = new Array(N * N).fill(null), found = new Set();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = w.id(i, j), n = w.floors[k].length, kd = w.kind[k], wet = w.level[k] === 0;
    const cnt = (list, fn) => list.reduce((s, [a, b]) => s + (fn(i + a, j + b) ? 1 : 0), 0);
    const plaza = (a, b) => w.kd(a, b) === K.PLAZA;
    if (n && kd === K.ROAD) { sp[k] = 'gate'; found.add('gate'); continue; }
    if (n) {
      const alone = cnt(D4, (a, b) => w.nf(a, b) > 0) === 0;
      if (alone && n >= 2 && n <= 4 && cnt(D8, (a, b) => w.kd(a, b) === K.FIELD && !w.water(a, b)) >= 3) sp[k] = 'mill';
      else if (n >= 5 && cnt(D8, plaza) > 0) sp[k] = 'clock';
      else if (alone && n >= 5 && cnt(D8, (a, b) => w.water(a, b)) > 0) sp[k] = 'lighthouse';
      else if (w.level[k] === MAXL) sp[k] = 'summit';
    } else if (kd === K.PLAZA) {
      if (cnt(D8, plaza) === 8) sp[k] = 'fountain';
      else if (wet && cnt(D4, (a, b) => w.water(a, b) && !w.isDeck(a, b) && !w.nf(a, b)) > 0) sp[k] = 'jetty';
    } else if (kd === K.ROAD) {
      if (wet && cnt(D4, (a, b) => w.isDeck(a, b)) > 0) found.add('bridge');
    } else if (wet && kd === 0) {
      if (cnt(D8, (a, b) => !w.water(a, b)) === 8) sp[k] = 'pond';
    } else if (kd === 0) {
      if (cnt(D4, (a, b) => w.nf(a, b) > 0 && !w.isPortal(a, b)) === 4) sp[k] = 'court';
    } else if (kd === K.TREE && !wet && cnt(D8, (a, b) => w.kd(a, b) === K.TREE) === 8) sp[k] = 'grove';
    if (sp[k]) found.add(sp[k]);
  }
  return { sp, found };
}
