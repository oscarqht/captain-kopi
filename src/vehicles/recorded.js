/**
 * The vehicles that have a recording, with the same controls as the synthesised voices.js. Works with a live or an offline AudioContext.
 * takes(id) gives the pieces of a recording, [{ buffer, from, to }] in seconds, or nothing while there is none.
 */
export function createRecorded(ctx, dest, takes) {
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const F = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const go = (p, v, k = 0.12) => p.setTargetAtTime(v, ctx.currentTime, k);
  const spin = (piece, to, rate = 1, at = 0) => { const s = ctx.createBufferSource(); s.buffer = piece.buffer; s.loop = true; s.loopStart = piece.from; s.loopEnd = piece.to; s.playbackRate.value = rate; s.connect(to); s.start(0, piece.from + at * (piece.to - piece.from)); return s; };
  const hit = (piece, to, v = 1, rate = 1, t = 0) => { const s = ctx.createBufferSource(); s.buffer = piece.buffer; s.playbackRate.value = rate; s.connect(G(v, to)); s.start(t, piece.from, piece.to - piece.from + 0.05); return s; }; // a little longer, because browsers shift MP3s a few hundredths of a second late
  // long, dark city echo behind the hover car
  const hall = (to) => { const c = ctx.createConvolver(), n = ctx.sampleRate * 3.6 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((Math.random() * 2 - 1) - l) * (0.5 - 0.42 * t); d[i] = l * (1 - t) ** 2.6; } } c.buffer = b; c.connect(to); return c; };

  const make = {
    // one deep hum and its own octave below, both gliding: nothing about it may be sudden
    roadster: (o, [p]) => { const send = G(0.42, hall(G(0.8, o))), mix = G(1, o); mix.connect(send); const lp = F('lowpass', 700, 1.1, mix), hum = G(0.8, lp), low = G(0.35, lp), a = spin(p, hum), b = spin(p, low, 0.5, 0.37), beat = ctx.createOscillator(), depth = G(0.1, hum.gain); beat.frequency.value = 3; beat.connect(depth); beat.start();
      return (thr, steer) => { const r = 0.82 + 0.46 * thr + 0.03 * Math.abs(steer); go(a.playbackRate, r, 0.45); go(b.playbackRate, r / 2, 0.45); go(lp.frequency, 480 + 2600 * thr ** 1.4, 0.4); go(hum.gain, 0.66 + 0.34 * thr, 0.35); go(low.gain, 0.42 - 0.12 * thr, 0.35); go(beat.frequency, 2.6 + 4 * thr, 0.5); go(depth.gain, 0.13 - 0.06 * thr, 0.5); }; },
    // one flap of cloth for every ripple, over a little moving air
    carpet: (o, flaps) => { const lp = F('lowpass', 5000, 0.4, o), air = G(0, F('bandpass', 420, 0.6, o)); let breeze, n = -1, last = -1;
      return (thr, steer, beat = 0) => { if (!breeze && takes('wind')) breeze = spin(takes('wind')[0], air); go(air.gain, 0.15 + 0.5 * thr); const k = Math.floor(beat / Math.PI); if (k === n) return; n = k; let i = Math.random() * flaps.length | 0; if (i === last) i = (i + 1) % flaps.length; last = i; hit(flaps[i], lp, (k % 2 ? 0.6 : 1) * (0.6 + 0.4 * thr) * (0.85 + 0.3 * Math.random()), 0.88 + 0.22 * thr + 0.12 * Math.random()); }; },
    // wobbles faster and higher the harder it is pushed, and leans with the turn
    banana: (o, [p]) => { const lp = F('lowpass', 2200, 0.7, o), g = G(0.8, lp), s = spin(p, g); return (thr, steer) => { go(s.playbackRate, 0.82 + 0.5 * thr + 0.07 * steer, 0.2); go(lp.frequency, 1800 + 4200 * thr); go(g.gain, 0.7 + 0.3 * thr); }; },
  };
  const all = {}, ids = Object.keys(make);
  return { spin, hit, /** Whether this vehicle can be heard from its recording. */ has: (id) => ids.includes(id) && !!takes(id)?.length,
    /** Call once per frame. id picks the vehicle, the others fade out. */
    set(id, { thr = 0, steer = 0, beat = 0, level = 1 } = {}) { if (!all[id] && this.has(id)) { const o = G(0, dest); all[id] = { o, run: make[id](o, takes(id)) }; } for (const k in all) go(all[k].o.gain, k === id ? level : 0, 0.18); all[id]?.run(thr, steer, beat); } };
}
