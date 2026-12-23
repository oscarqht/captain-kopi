/** Synthesised voices, one per vehicle. Works with a live or an offline AudioContext. */
export function createVoices(ctx, dest) {
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const F = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const O = (type, f, to, cents = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(); return o; };
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); { const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const N = (to, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(0, Math.random() * 2.5); return s; };
  const go = (p, v, k = 0.12) => p.setTargetAtTime(v, ctx.currentTime, k);
  const pulse = (p, t, peak, a, d) => { p.cancelScheduledValues(t); p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(peak, t + a); p.setTargetAtTime(0, t + a, d); };
  // long, dark city reverb shared by the hover car
  const hall = ctx.createConvolver(); { const n = ctx.sampleRate * 3.6 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((Math.random() * 2 - 1) - l) * (0.5 - 0.42 * t); d[i] = l * (1 - t) ** 2.6; } } hall.buffer = b; }
  const bus = {}, out = (id) => (bus[id] = G(0, dest));

  // floatplane: the same radial engine the game already uses
  const plane = (() => { const o = out('plane'), eg = G(0.05, o), lp = F('lowpass', 420, 0.8, eg), am = G(0.55, lp), a = O('sawtooth', 60, am), b = O('square', 30, G(0.5, am)), l = O('sine', 15, G(0.45, am.gain)), wg = G(0, o), wf = F('bandpass', 700, 0.5, wg); N(wf);
    return (thr) => { const sp = 30 + thr * 80, f = 27 + thr * 38 + sp * 0.12; go(a.frequency, f * 2, 0.09); go(b.frequency, f * 1.005, 0.09); go(l.frequency, f / 2, 0.09); go(lp.frequency, 230 + thr * 620); go(eg.gain, 0.09 + 0.12 * thr); go(wg.gain, (sp / 120) ** 2 * 0.17); go(wf.frequency, 380 + sp * 9); }; })();

  // roadster: detuned low saws breathing through a slow filter, a gliding turbine and a wet, distant tail
  const roadster = (() => {
    const o = out('roadster'), wet = G(0.75, o), dry = G(0.62, o); hall.connect(wet); const send = G(0.5, hall), mix = ctx.createGain(); mix.connect(dry); mix.connect(send);
    const lp = F('lowpass', 380, 3.2, G(0.2, mix)), saws = [[1, -9], [1, 8], [1.5, 4], [2.003, -5], [0.5, 0]].map(([k, c]) => ({ k, o: O('sawtooth', 52 * k, G(k === 0.5 ? 0.5 : 0.36 / Math.sqrt(k), lp), c) })); const breathe = O('sine', 0.19, G(110, lp.frequency));
    const beat = G(0.13, mix), ring = G(0, beat), hum = O('triangle', 104, ring), rm = O('sine', 6.3, G(0.8, ring.gain)); // throbbing repulsor
    const tg = G(0.028, mix), whine = [[1, -6], [1.007, 6], [1.5, 0]].map(([k, c]) => ({ k, o: O('sine', 320 * k, tg, c) })), vib = G(5, whine[0].o.frequency); O('sine', 4.7, vib);
    const jg = G(0.05, mix), jf = F('bandpass', 500, 0.8, jg), hiss = G(0.01, mix); N(jf); N(F('highpass', 3200, 0.5, hiss), 0.8);
    const sg = G(0, send), sf = F('bandpass', 900, 5, sg), sw = [O('sawtooth', 220, sf, -12), O('sawtooth', 220, sf, 12)]; let last = 0, ready = 0;
    return (thr, steer) => { const f = 49 + thr * 34 + Math.abs(steer) * 5; for (const s of saws) go(s.o.frequency, f * s.k, 0.45); go(hum.frequency, f * 2, 0.45); go(rm.frequency, 5.2 + thr * 9, 0.4); go(lp.frequency, 300 + thr * 1050, 0.35); go(vib.gain, 4 + thr * 9);
      for (const w of whine) go(w.o.frequency, (290 + thr * 760 - Math.abs(steer) * 60) * w.k, 0.75); go(tg.gain, 0.012 + 0.03 * thr, 0.4); go(jf.frequency, 320 + thr * 1300, 0.3); go(jg.gain, 0.05 + 0.24 * thr, 0.25); go(hiss.gain, 0.006 + 0.03 * thr * thr, 0.3);
      const t = ctx.currentTime; if (Math.abs(thr - last) > 0.22 && t > ready) { const up = thr > last, a = up ? 175 : 520, b = up ? 520 : 150; for (const s of sw) { s.frequency.cancelScheduledValues(t); s.frequency.setValueAtTime(a, t); s.frequency.exponentialRampToValueAtTime(b, t + 1.7); } sf.frequency.cancelScheduledValues(t); sf.frequency.setValueAtTime(up ? 500 : 1900, t); sf.frequency.exponentialRampToValueAtTime(up ? 2100 : 380, t + 1.7); pulse(sg.gain, t, 0.3, 0.5, 0.5); ready = t + 1.6; last = thr; } else last += (thr - last) * 0.03; };
  })();

  // carpet: heavy cloth. Every ripple is a low whup plus a crisp snap of the hem, over soft air
  const carpet = (() => {
    const o = out('carpet'), whup = G(0, o), wf = F('lowpass', 210, 1.1, whup), rust = G(0, o), rf = F('bandpass', 1500, 0.7, rust), snap = G(0, o), sf = F('bandpass', 2900, 1.1, F('highpass', 1200, 0.5, snap)), air = G(0.03, o), af = F('bandpass', 420, 0.6, air); N(wf, 0.7); N(rf, 0.9); N(sf, 1.2); N(af, 0.6);
    const th = G(0, o), thump = O('sine', 78, th); let n = -1;
    return (thr, steer, beat = 0) => { go(air.gain, 0.05 + 0.2 * thr); go(af.frequency, 330 + 620 * thr); const k = Math.floor(beat / Math.PI); if (k === n) return; n = k; const t = ctx.currentTime + 0.005, v = 0.75 + Math.random() * 0.5, big = k % 2 ? 0.55 : 1, L = 0.55 + 0.45 * thr;
      pulse(whup.gain, t, 1.15 * v * big * L, 0.035, 0.075 - 0.02 * thr); wf.frequency.setValueAtTime(330 + 130 * thr, t); wf.frequency.setTargetAtTime(110, t + 0.03, 0.07); pulse(rust.gain, t + 0.02, 0.2 * v * L, 0.05, 0.09 - 0.03 * thr); go(rf.frequency, 1100 + 900 * Math.random() + 500 * thr, 0.03);
      pulse(snap.gain, t + 0.045, (0.1 + 0.34 * thr) * v * big, 0.006, 0.022); sf.frequency.setValueAtTime(2300 + Math.random() * 1500, t); thump.frequency.setValueAtTime(96, t); thump.frequency.setTargetAtTime(52, t, 0.05); pulse(th.gain, t, 0.24 * big * L, 0.012, 0.05); };
  })();

  // banana: a rubbery wobble, a pop per petal flap and a lazy slide-whistle glide
  const banana = (() => {
    const o = out('banana'), rg = G(0.16, o), rl = F('lowpass', 620, 4, rg), a = O('triangle', 98, rl), b = O('square', 49, G(0.16, rl)), wob = O('sine', 6, G(9, a.frequency)), wah = O('sine', 6, G(210, rl.frequency)), sl = G(0.012, o), w = O('sine', 520, sl); O('sine', 5.4, G(9, w.frequency)); const air = G(0.02, o), af = F('bandpass', 640, 0.7, air); N(af); const pg = G(0, o), pop = O('sine', 300, pg), fg = G(0, o); N(F('lowpass', 700, 0.8, fg), 0.8); let n = -1;
    return (thr, steer, beat = 0) => { const f = 92 + thr * 62 + steer * 10; go(a.frequency, f, 0.2); go(b.frequency, f / 2, 0.2); go(wob.frequency, 5 + thr * 5); go(wah.frequency, 5 + thr * 5); go(rl.frequency, 480 + thr * 620); go(rg.gain, 0.15 + 0.08 * thr); go(w.frequency, 430 + thr * 640, 0.5); go(sl.gain, 0.008 + 0.02 * thr, 0.4); go(air.gain, 0.02 + 0.16 * thr);
      const k = Math.floor(beat / (Math.PI * 2)); if (k === n) return; n = k; const t = ctx.currentTime + 0.005; pop.frequency.setValueAtTime(190 + 60 * (k % 3), t); pop.frequency.exponentialRampToValueAtTime(560 + 90 * (k % 3), t + 0.07); pulse(pg.gain, t, 0.15, 0.012, 0.024); pulse(fg.gain, t, 0.3 + 0.3 * thr, 0.03, 0.05); };
  })();

  const all = { plane, roadster, carpet, banana };
  return { ids: Object.keys(all), /** Call once per frame. id picks the voice; the others fade out. */ set(id, { thr = 0, steer = 0, beat = 0, level = 1 } = {}) { for (const k in bus) go(bus[k].gain, k === id ? level : 0, 0.18); all[id](thr, steer, beat); } };
}
