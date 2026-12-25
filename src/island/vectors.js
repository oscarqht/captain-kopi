/** vectors() of tools/island/pack.py, read back. */
export function parse(buf, cx, cz) {
  const d = new DataView(buf), [ns, ng, nl, nd, nt] = [0, 4, 8, 12, 16].map((o) => d.getUint32(o, true)); let o = 20;
  const bytes = (n) => { const a = new Uint8Array(buf, o, n); o += n; return a; }, words = (T, n) => { const a = new T(buf, o, n); o += n * 2; return a; };
  const rings = (len) => { let sum = 0; for (const l of len) sum += l; const X = words(Int16Array, sum), Z = words(Int16Array, sum), out = []; let k = 0; for (const l of len) { const p = new Array(l); let x = 0, z = 0; for (let i = 0; i < l; i++, k++) { x += X[k]; z += Z[k]; p[i] = [cx + x / 2, cz + z / 2]; } out.push(p); } return out; };
  const solids = (n) => { const len = bytes(n), kind = bytes(n), h = words(Uint16Array, n * 2); return rings(len).map((pts, i) => ({ pts, type: kind[i], h: h[i * 2] / 10, mh: h[i * 2 + 1] / 10 })); };
  const near = solids(ns), ghosts = solids(ng), lw = bytes(nl), lv = bytes(nl), ll = words(Uint16Array, nl), lines = rings(ll).map((pts, i) => ({ pts, w: lw[i] / 4, v: lv[i] }));
  const dw = bytes(nd); o += nd & 1; const dh = words(Uint16Array, nd * 4), dl = []; for (let i = 0; i < nd; i++) dl.push(dh[i * 4]); const decks = rings(dl).map((pts, i) => ({ pts, w: dw[i] / 4, rise: [dh[i * 4 + 1] / 10, dh[i * 4 + 2] / 10, dh[i * 4 + 3] / 10] }));
  const col = () => bytes(nt), kind = col(), speed = col(), lanes = col(), sig = [col(), col()], stop = [col(), col()], deep = col(), count = words(Uint16Array, nt); let m = 0; for (const c of count) m += c; const X = words(Int16Array, m), Z = words(Int16Array, m);
  return { near, ghosts, lines, decks, streets: { n: nt, kind, speed, lanes, sig, stop, deep, count, X, Z, H: bytes(m) } };
}
