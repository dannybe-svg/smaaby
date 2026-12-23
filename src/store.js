// Gemte verdener i localStorage: ét indeks og én post pr. verden.
const P = 'smaaby.', IX = P + 'index';
export const b64 = (u) => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
export const store = {
  list() { return read(IX, []).map((id) => read(P + 'w.' + id, null)).filter(Boolean).sort((a, b) => b.updated - a.updated); },
  get(id) { return read(P + 'w.' + id, null); },
  // Kaster hvis lageret er fuldt, så kaldet kan fortælle det til brugeren.
  put(m) { localStorage.setItem(P + 'w.' + m.id, JSON.stringify(m)); const ix = read(IX, []); if (!ix.includes(m.id)) localStorage.setItem(IX, JSON.stringify([...ix, m.id])); },
  del(id) { localStorage.setItem(IX, JSON.stringify(read(IX, []).filter((x) => x !== id))); localStorage.removeItem(P + 'w.' + id); },
  pref(k, v) { if (v === undefined) return read(P + 'p.' + k, null); try { localStorage.setItem(P + 'p.' + k, JSON.stringify(v)); } catch { /* ikke kritisk */ } },
  id: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
};
async function pipe(u, S) { return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer()); }
export async function packLink(m) {
  const head = new TextEncoder().encode(JSON.stringify({ n: m.name, t: m.time, s: m.season })), d = unb64(m.data), all = new Uint8Array(2 + head.length + d.length); all[0] = head.length & 255; all[1] = head.length >> 8; all.set(head, 2); all.set(d, 2 + head.length);
  return b64(await pipe(all, new CompressionStream('deflate-raw'))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
export async function unpackLink(s) {
  const a = await pipe(unb64(s.replaceAll('-', '+').replaceAll('_', '/')), new DecompressionStream('deflate-raw')), n = a[0] | (a[1] << 8), h = JSON.parse(new TextDecoder().decode(a.subarray(2, 2 + n)));
  return { name: String(h.n || 'Delt verden').slice(0, 32), time: [0, 1, 2, 3].includes(h.t) ? h.t : 1, season: [0, 1, 2, 3].includes(h.s) ? h.s : 1, data: b64(a.subarray(2 + n)) };
}
