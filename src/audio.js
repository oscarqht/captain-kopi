import { createVoices } from './vehicles/voices.js';

/** Everything you hear is synthesised: engine and other vehicles, wind, water, a ukulele and the captain's grumble. */
export function createAudio() {
  let ctx = null, out, eng, voices, wind, water, rain, music, motor = null, on = true, talk = 0;
  const noise = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; };
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, Fl = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const note = (f, t, v, len = 1.2, type = 'triangle', to = music) => { const o = ctx.createOscillator(), g = G(0, to), l = Fl('lowpass', f * 5, 0.6, g); o.type = type; o.frequency.value = f; o.connect(l); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0004, t + len); o.start(t); o.stop(t + len + 0.05); };
  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  const CH = [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [64, 67, 71, 74], [57, 61, 64, 67], [62, 65, 69, 72], [55, 59, 65, 69]], ST = [0, 1.5, 2, 3, 3.5], MEL = [76, 79, 74, 0, 72, 76, 0, 71, 74, 69, 0, 72, 67, 0, 74, 71];
  let next = 0, bar = 0;
  const schedule = () => { if (!ctx || !on) return; const B = 60 / 92; while (next < ctx.currentTime + 0.6) { const c = CH[bar % 8]; ST.forEach((s, i) => c.forEach((m, k) => note(mtof(m), next + s * B + (i % 2 ? 3 - k : k) * 0.014, 0.034 * (i ? 0.75 : 1), 0.75))); note(mtof(c[0] - 24), next, 0.12, 1.4, 'sine'); note(mtof(c[2] - 24), next + 2 * B, 0.09, 1.2, 'sine'); if (bar % 16 > 3) for (let i = 0; i < 2; i++) { const m = MEL[(bar * 2 + i) % 16]; if (m) note(mtof(m), next + (i * 2 + (bar % 2) * 0.5) * B, 0.05, 1.6, 'sine'); } next += 4 * B; bar++; } };
  return {
    start() {
      if (ctx) { ctx.resume(); return; } ctx = new (window.AudioContext || window.webkitAudioContext)(); const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination); out = G(on ? 0.85 : 0, comp);
      const eg = G(0.0, out), lp = Fl('lowpass', 420, 0.8, eg), o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), am = G(0.55, lp), lfo = ctx.createOscillator(), lg = G(0.45, am.gain); o1.type = 'sawtooth'; o2.type = 'square'; o1.connect(am); o2.connect(G(0.5, am)); lfo.connect(lg); [o1, o2, lfo].forEach((o) => o.start()); eng = { g: eg, lp, o1, o2, lfo }; voices = createVoices(ctx, out);
      const wf = Fl('bandpass', 700, 0.5, (wind = G(0, out))); noise().connect(wf); wind.f = wf; noise().connect(Fl('lowpass', 520, 0.4, (water = G(0, out)))); { const hiss = G(0, out), drum = G(0, out); noise().connect(Fl('highpass', 1500, 0.3, Fl('lowpass', 7500, 0.3, hiss))); noise().connect(Fl('bandpass', 330, 0.7, drum)); rain = { hiss, drum }; } music = G(0.55, out); next = ctx.currentTime + 0.3; setInterval(schedule, 200);
    },
    update(s) {
      if (!ctx) return; const t = ctx.currentTime, a = 0.09, f = 27 + s.throttle * 38 + s.speed * 0.12;
      eng.o1.frequency.setTargetAtTime(f * 2, t, a); eng.o2.frequency.setTargetAtTime(f * 1.005, t, a); eng.lfo.frequency.setTargetAtTime(f / 2, t, a); eng.lp.frequency.setTargetAtTime(230 + s.throttle * 620, t, a); eng.g.gain.setTargetAtTime(s.paused || s.ride !== 'plane' ? 0 : s.engine * (0.045 + 0.06 * s.throttle), t, 0.2);
      voices.set(s.ride, { thr: Math.min(1.1, s.throttle), steer: s.steer, beat: s.beat, level: s.paused || s.ride === 'plane' ? 0 : s.engine * 0.62 }); // the plane keeps its own engine above
      wind.gain.setTargetAtTime(s.paused ? 0 : Math.min(0.2, (s.speed / 120) ** 2 * 0.17), t, 0.2); wind.f.frequency.setTargetAtTime(380 + s.speed * 9, t, 0.2); water.gain.setTargetAtTime(s.paused ? 0 : s.water * (0.05 + Math.min(0.28, s.speed * 0.006)), t, 0.12); music.gain.setTargetAtTime(s.paused ? 0.18 : 0.55 - 0.2 * (s.storm || 0), t, 0.4);
      const r = s.paused ? 0 : s.rain || 0; rain.hiss.gain.setTargetAtTime(0.085 * r ** 1.3, t, 0.4); rain.drum.gain.setTargetAtTime(0.16 * r * r * (0.8 + 0.4 * Math.random()), t, 0.12); if (s.storm && !s.paused) wind.gain.setTargetAtTime(Math.min(0.26, (s.speed / 120) ** 2 * 0.17 + 0.07 * s.storm * (1 + Math.sin(t * 0.9) * 0.6)), t, 0.5);
      if (s.snow && !s.storm && !s.paused) wind.gain.setTargetAtTime(Math.min(0.22, (s.speed / 120) ** 2 * 0.17 + 0.022 * s.snow * (1 + 0.5 * Math.sin(t * 0.7))), t, 0.5);
    },
    chime(i = 0) { if (!ctx) return; const t = ctx.currentTime, b = [72, 74, 76, 79, 81, 84][i % 6]; [0, 4, 7, 12].forEach((k, j) => note(mtof(b + k), t + j * 0.065, 0.12, 0.9, 'triangle', out)); },
    stamp() { if (!ctx) return; const t = ctx.currentTime; [79, 83, 86].forEach((m, i) => note(mtof(m), t + i * 0.09, 0.11, 1.1, 'sine', out)); },
    bell() { if (!ctx) return; const t = ctx.currentTime; for (const d of [0, 0.32]) [880, 1320, 2217, 2960].forEach((f, i) => note(f, t + d, 0.09 / (i + 1), 1.8, 'sine', out)); },
    thunder(d) { if (!ctx) return; const t = ctx.currentTime, near = Math.max(0.25, 1 - d / 5200), g = G(0, out), f = Fl('lowpass', 140 + 900 * near * near, 0.5, g), n = noise(); n.connect(f); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.75 * near, t + 0.05 + 0.4 * (1 - near)); for (let i = 1; i < 7; i++) g.gain.linearRampToValueAtTime(0.75 * near * Math.random() * (1 - i / 7.5), t + 0.5 + i * 0.5); g.gain.linearRampToValueAtTime(0, t + 4.6); f.frequency.exponentialRampToValueAtTime(70, t + 3.5); n.stop(t + 4.8); },
    puff(v = 0.4) { if (!ctx) return; const t = ctx.currentTime, g = G(0, out), n = noise(); n.connect(Fl('lowpass', 900, 0.5, g)); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7); n.stop(t + 0.8); },
    speak(words, pitch = 1) { if (!ctx || !on) return; const t0 = ctx.currentTime + 0.05, n = Math.min(16, words * 1.4 | 0); for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = G(0, out), f = Fl('bandpass', 480 + Math.random() * 700, 3.5, g), t = t0 + i * 0.105 + Math.random() * 0.02; o.type = 'sawtooth'; o.frequency.setValueAtTime((92 + Math.random() * 34) * pitch, t); o.frequency.linearRampToValueAtTime((84 + Math.random() * 30) * pitch, t + 0.09); o.connect(f); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15, t + 0.014); g.gain.linearRampToValueAtTime(0, t + 0.092); o.start(t); o.stop(t + 0.12); } },
    /** A small petrol engine and its tyres, for Street Play. Pass null for silence. s: { speed, top, gas, slip } */
    street(s) {
      if (!ctx) return; const t = ctx.currentTime; if (!motor) { if (!s) return; const g = G(0, out), lp = Fl('lowpass', 500, 1.1, g), a = ctx.createOscillator(), b = ctx.createOscillator(), sq = G(0, out), sf = Fl('bandpass', 1650, 7, sq); a.type = 'sawtooth'; b.type = 'triangle'; a.connect(G(0.6, lp)); b.connect(G(0.8, lp)); a.start(); b.start(); noise().connect(sf); motor = { g, lp, a, b, sq }; }
      if (!s) { motor.g.gain.setTargetAtTime(0, t, 0.08); motor.sq.gain.setTargetAtTime(0, t, 0.05); return; } const k = s.speed / s.top, gear = Math.min(3, Math.floor(k * 4.2)), rev = 0.28 + 0.72 * (k * 4.2 - gear), f = 44 + rev * 62 + gear * 5;
      motor.a.frequency.setTargetAtTime(f, t, 0.07); motor.b.frequency.setTargetAtTime(f * 0.5, t, 0.07); motor.lp.frequency.setTargetAtTime(240 + rev * 420 + s.gas * 380, t, 0.08); motor.g.gain.setTargetAtTime(0.05 + 0.05 * s.gas + 0.02 * k, t, 0.1); motor.sq.gain.setTargetAtTime(Math.min(0.12, Math.max(0, s.slip - 2.2) * 0.03), t, 0.04);
    },
    step(v = 0.5) { if (!ctx) return; const t = ctx.currentTime, g = G(0, out), n = noise(); n.connect(Fl('lowpass', 620 + Math.random() * 260, 0.7, g)); g.gain.setValueAtTime(0.10 * v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.09); n.stop(t + 0.1); },
    door() { if (!ctx) return; const t = ctx.currentTime, g = G(0, out), n = noise(); n.connect(Fl('lowpass', 420, 1.4, g)); g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); n.stop(t + 0.2); note(92, t, 0.16, 0.14, 'sine', out); },
    honk() { if (!ctx) return; const t = ctx.currentTime; for (const f of [392, 494]) { const o = ctx.createOscillator(), g = G(0, out); o.type = 'square'; o.frequency.value = f; o.connect(Fl('lowpass', 1500, 0.8, g)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.05, t + 0.24); g.gain.linearRampToValueAtTime(0, t + 0.3); o.start(t); o.stop(t + 0.34); } },
    /** Silence while something else has the floor, and on again from the same bar. */
    rest(on) { if (ctx) on ? ctx.suspend() : ctx.resume(); },
    get on() { return on; }, toggle() { on = !on; if (ctx) { out.gain.setTargetAtTime(on ? 0.85 : 0, ctx.currentTime, 0.05); next = Math.max(next, ctx.currentTime + 0.1); } return on; },
  };
}
