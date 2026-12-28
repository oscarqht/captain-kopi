import { createVoices } from './vehicles/voices.js';
import { createRecorded } from './vehicles/recorded.js';
import { createTakes } from './takes.js';

// How loud each recording is beside the synthesised sounds it lives with.
const MIX = { music: 0.51, wind: 4.3, water: 1.8, rain: 10, waterfall: 0.6, squeal: 1.4, roadster: 0.72, carpet: 0.9, banana: 1, thunder: 0.82, stamp: 1.25, crash: 0.9, splash: 0.67, touchdown: 0.46, step: 0.45, door: 0.47, horn: 0.56, voice: 0.53 };
// The band's one tune is short, so every third time round it is heard from the next room and every fourth from down the street: [level, highest note let through]
const ROUNDS = [[1, 14000], [1, 14000], [0.55, 1500], [0.3, 800]];

/**
 * Everything you hear. sounds: the recordings (recordings.js). Whatever has none, or does not load, is synthesised here: engine and other vehicles, wind, water, a ukulele and the captain's grumble.
 */
export function createAudio(sounds = {}) {
  const takes = createTakes(sounds);
  let musicOn = true, musicOut;
  let ctx = null, out, eng, voices, recorded, wind, water, rain, falls, music, motor = null, on = true, talk = null, latest = null, said = -1, bump = -9;
  const noise = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; };
  const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, Fl = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const note = (f, t, v, len = 1.2, type = 'triangle', to = music) => { const o = ctx.createOscillator(), g = G(0, to), l = Fl('lowpass', f * 5, 0.6, g); o.type = type; o.frequency.value = f; o.connect(l); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0004, t + len); o.start(t); o.stop(t + len + 0.05); };
  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  const CH = [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [64, 67, 71, 74], [57, 61, 64, 67], [62, 65, 69, 72], [55, 59, 65, 69]], ST = [0, 1.5, 2, 3, 3.5], MEL = [76, 79, 74, 0, 72, 76, 0, 71, 74, 69, 0, 72, 67, 0, 74, 71];
  let next = 0, bar = 0;
  const tune = { at: 0, n: 0, len: 0 }; // the recorded band: when its next round starts
  const band = ([p]) => { tune.g = G(MIX.music, music); tune.lp = Fl('lowpass', ROUNDS[0][1], 0.5, tune.g); tune.len = p.to - p.from; tune.at = ctx.currentTime + tune.len; tune.n = 1; recorded.spin(p, tune.lp); };
  const rounds = () => { while (tune.at < ctx.currentTime + 1) { const [v, f] = ROUNDS[tune.n++ % ROUNDS.length]; tune.g.gain.setTargetAtTime(MIX.music * v, tune.at - 0.1, 0.08); tune.lp.frequency.setTargetAtTime(f, tune.at - 0.1, 0.08); tune.at += tune.len; } };
  /** Plays a recording, any one of its pieces. False while there is none. */
  const play = (id, v = 1, rate = 1, to = out) => { const p = takes.get(id); if (!p) return false; recorded.hit(p[Math.random() * p.length | 0], to, v * MIX[id], rate); return true; };
  const schedule = () => { if (!ctx) return; if (tune.len) { rounds(); return; } if (!on || takes.loading('music')) return; const B = 60 / 92; while (next < ctx.currentTime + 0.6) { const c = CH[bar % 8]; ST.forEach((s, i) => c.forEach((m, k) => note(mtof(m), next + s * B + (i % 2 ? 3 - k : k) * 0.014, 0.034 * (i ? 0.75 : 1), 0.75))); note(mtof(c[0] - 24), next, 0.12, 1.4, 'sine'); note(mtof(c[2] - 24), next + 2 * B, 0.09, 1.2, 'sine'); if (bar % 16 > 3) for (let i = 0; i < 2; i++) { const m = MEL[(bar * 2 + i) % 16]; if (m) note(mtof(m), next + (i * 2 + (bar % 2) * 0.5) * B, 0.05, 1.6, 'sine'); } next += 4 * B; bar++; } };
  return {
    /** Call from a click or a key. Resolves when every recording is in place or given up on. */
    start() {
      if (ctx) { ctx.resume(); return; } ctx = new (window.AudioContext || window.webkitAudioContext)(); const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination); out = G(on ? 0.85 : 0, comp);
      const eg = G(0.0, out), lp = Fl('lowpass', 420, 0.8, eg), o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), am = G(0.55, lp), lfo = ctx.createOscillator(), lg = G(0.45, am.gain); o1.type = 'sawtooth'; o2.type = 'square'; o1.connect(am); o2.connect(G(0.5, am)); lfo.connect(lg); [o1, o2, lfo].forEach((o) => o.start()); eng = { g: eg, lp, o1, o2, lfo }; voices = createVoices(ctx, out); recorded = createRecorded(ctx, out, takes.get);
      const wf = Fl('bandpass', 700, 0.5, (wind = G(0, out))); wind.f = wf; water = G(0, out); rain = { hiss: G(0, out), drum: G(0, out) }; falls = G(0, out); falls.lp = Fl('lowpass', 1400, 0.4, falls);
      musicOut = G(musicOn ? 1 : 0, out); music = G(0.55, musicOut); next = ctx.currentTime + 0.3; setInterval(schedule, 200);
      const bed = (id, to, made) => takes.when(id, (p) => (p ? (to.loop = recorded.spin(p[0], G(MIX[id], to))) : made())); // the loudness of wind, water, rain and the waterfall is set in update() either way
      bed('wind', wind, () => noise().connect(wf)); bed('water', water, () => noise().connect(Fl('lowpass', 520, 0.4, water))); bed('rain', rain.hiss, () => { noise().connect(Fl('highpass', 1500, 0.3, Fl('lowpass', 7500, 0.3, rain.hiss))); noise().connect(Fl('bandpass', 330, 0.7, rain.drum)); }); bed('waterfall', falls.lp, () => noise().connect(Fl('bandpass', 650, 0.4, G(0.3, falls.lp))));
      takes.when('music', (p) => (p ? band(p) : (next = ctx.currentTime + 0.3))); return takes.load(ctx);
    },
    update(s) {
      if (!ctx) return; const t = ctx.currentTime, a = 0.09, f = 27 + s.throttle * 38 + s.speed * 0.12;
      eng.o1.frequency.setTargetAtTime(f * 2, t, a); eng.o2.frequency.setTargetAtTime(f * 1.005, t, a); eng.lfo.frequency.setTargetAtTime(f / 2, t, a); eng.lp.frequency.setTargetAtTime(230 + s.throttle * 620, t, a); eng.g.gain.setTargetAtTime(s.paused || s.ride !== 'plane' ? 0 : s.engine * (0.045 + 0.06 * s.throttle), t, 0.2);
      const ride = { thr: Math.min(1.1, s.throttle), steer: s.steer, beat: s.beat }, level = s.paused ? 0 : s.engine; recorded.set(s.ride, { ...ride, level: level * (MIX[s.ride] || 0) });
      voices.set(s.ride, { ...ride, level: s.ride === 'plane' || recorded.has(s.ride) || takes.loading(s.ride) ? 0 : level * 0.62 }); // the plane keeps its own engine above
      if (wind.loop) wind.loop.playbackRate.setTargetAtTime(0.85 + s.speed * 0.0025, t, 0.3); if (water.loop) water.loop.playbackRate.setTargetAtTime(0.85 + Math.min(0.4, s.speed * 0.006), t, 0.2);
      wind.gain.setTargetAtTime(s.paused ? 0 : Math.min(0.2, (s.speed / 120) ** 2 * 0.17), t, 0.2); wind.f.frequency.setTargetAtTime(380 + s.speed * 9, t, 0.2); water.gain.setTargetAtTime(s.paused ? 0 : s.water * (0.05 + Math.min(0.28, s.speed * 0.006)), t, 0.12); music.gain.setTargetAtTime(s.paused ? 0.18 : 0.55 - 0.2 * (s.storm || 0), t, 0.4);
      const near = s.paused ? 0 : s.falls || 0; falls.gain.setTargetAtTime(near, t, 0.15); falls.lp.frequency.setTargetAtTime(1400 + 11000 * near, t, 0.15); // the waterfall in Jewel, duller from far away
      const r = s.paused ? 0 : s.rain || 0; rain.hiss.gain.setTargetAtTime(0.085 * r ** 1.3, t, 0.4); rain.drum.gain.setTargetAtTime(0.16 * r * r * (0.8 + 0.4 * Math.random()), t, 0.12); if (s.storm && !s.paused) wind.gain.setTargetAtTime(Math.min(0.26, (s.speed / 120) ** 2 * 0.17 + 0.07 * s.storm * (1 + Math.sin(t * 0.9) * 0.6)), t, 0.5);
      if (s.snow && !s.storm && !s.paused) wind.gain.setTargetAtTime(Math.min(0.22, (s.speed / 120) ** 2 * 0.17 + 0.022 * s.snow * (1 + 0.5 * Math.sin(t * 0.7))), t, 0.5);
    },
    chime(i = 0) { if (!ctx) return; const t = ctx.currentTime, b = [72, 74, 76, 79, 81, 84][i % 6]; [0, 4, 7, 12].forEach((k, j) => note(mtof(b + k), t + j * 0.065, 0.12, 0.9, 'triangle', out)); },
    stamp() { if (!ctx || play('stamp')) return; const t = ctx.currentTime; [79, 83, 86].forEach((m, i) => note(mtof(m), t + i * 0.09, 0.11, 1.1, 'sine', out)); },
    bell() { if (!ctx) return; const t = ctx.currentTime; for (const d of [0, 0.32]) [880, 1320, 2217, 2960].forEach((f, i) => note(f, t + d, 0.09 / (i + 1), 1.8, 'sine', out)); },
    thunder(d) { if (!ctx) return; const t = ctx.currentTime, near = Math.max(0.25, 1 - d / 5200); if (play('thunder', near, 0.88 + 0.2 * Math.random(), takes.get('thunder') && Fl('lowpass', 350 + 7000 * near ** 3, 0.5, out))) return; const g = G(0, out), f = Fl('lowpass', 140 + 900 * near * near, 0.5, g), n = noise(); n.connect(f); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.75 * near, t + 0.05 + 0.4 * (1 - near)); for (let i = 1; i < 7; i++) g.gain.linearRampToValueAtTime(0.75 * near * Math.random() * (1 - i / 7.5), t + 0.5 + i * 0.5); g.gain.linearRampToValueAtTime(0, t + 4.6); f.frequency.exponentialRampToValueAtTime(70, t + 3.5); n.stop(t + 4.8); },
    /** Bumps while scraping along a wall come many times a second: one crash at a time is enough. */
    crash(v = 0.4) { if (!ctx) return; if (!takes.get('crash')) { this.puff(v); return; } if (ctx.currentTime < bump + 0.6) return; bump = ctx.currentTime; play('crash', v / 0.4, 0.94 + 0.12 * Math.random()); },
    splash() { if (ctx && !play('splash')) this.puff(0.4); },
    touchdown() { if (ctx && !play('touchdown')) this.puff(0.2); },
    puff(v = 0.4) { if (!ctx) return; const t = ctx.currentTime, g = G(0, out), n = noise(); n.connect(Fl('lowpass', 900, 0.5, g)); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7); n.stop(t + 0.8); },
    /** Mumbles for about as long as the words would take. id: whose voice. pitch: of the synthesised one. */
    speak(words, pitch = 1, id = '') {
      if (!ctx || !on) return; const name = `voice-${id}`, all = takes.get(name), line = (latest = {}), asked = ctx.currentTime;
      if (takes.loading(name)) { takes.when(name, () => { if (line === latest && ctx.currentTime < asked + 1.5) this.speak(words, pitch, id); }, true); return; } // the first words come with the first click, a moment before the recordings
      if (all) {
        const t = ctx.currentTime; if (talk) { talk.gain.setTargetAtTime(0, t, 0.03); for (const s of talk.lines) s.stop(t + 0.2); } talk = G(MIX.voice, out); talk.lines = []; // nobody talks over himself
        for (let left = Math.min(3.4, Math.max(0.5, words * 0.27)), at = t + 0.03, n = 0; left > 0.35 && n < 3; n++) { const i = all.map((p, i) => [Math.abs(p.to - p.from - left) + Math.random() * 0.7 + (i === said ? 1.5 : 0), i]).sort((a, b) => a[0] - b[0])[0][1], len = all[i].to - all[i].from; said = i; talk.lines.push(recorded.hit(all[i], talk, 1, 0.97 + 0.06 * Math.random(), at)); at += len + 0.12; left -= len + 0.12; }
        return;
      }
      const t0 = ctx.currentTime + 0.05, n = Math.min(16, words * 1.4 | 0); for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = G(0, out), f = Fl('bandpass', 480 + Math.random() * 700, 3.5, g), t = t0 + i * 0.105 + Math.random() * 0.02; o.type = 'sawtooth'; o.frequency.setValueAtTime((92 + Math.random() * 34) * pitch, t); o.frequency.linearRampToValueAtTime((84 + Math.random() * 30) * pitch, t + 0.09); o.connect(f); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.15, t + 0.014); g.gain.linearRampToValueAtTime(0, t + 0.092); o.start(t); o.stop(t + 0.12); } },
    /** A small petrol engine and its tyres, for Street Play. Pass null for silence. s: { speed, top, gas, slip } */
    street(s) {
      if (!ctx) return; const t = ctx.currentTime; if (!motor) { if (!s) return; const g = G(0, out), lp = Fl('lowpass', 500, 1.1, g), a = ctx.createOscillator(), b = ctx.createOscillator(), sq = G(0, out), sf = Fl('bandpass', 1650, 7, sq); a.type = 'sawtooth'; b.type = 'triangle'; a.connect(G(0.6, lp)); b.connect(G(0.8, lp)); a.start(); b.start(); takes.when('squeal', (p) => (p ? recorded.spin(p[0], G(MIX.squeal, sq)) : noise().connect(sf))); motor = { g, lp, a, b, sq }; }
      if (!s) { motor.g.gain.setTargetAtTime(0, t, 0.08); motor.sq.gain.setTargetAtTime(0, t, 0.05); return; } const k = s.speed / s.top, gear = Math.min(3, Math.floor(k * 4.2)), rev = 0.28 + 0.72 * (k * 4.2 - gear), f = 44 + rev * 62 + gear * 5;
      motor.a.frequency.setTargetAtTime(f, t, 0.07); motor.b.frequency.setTargetAtTime(f * 0.5, t, 0.07); motor.lp.frequency.setTargetAtTime(240 + rev * 420 + s.gas * 380, t, 0.08); motor.g.gain.setTargetAtTime(0.05 + 0.05 * s.gas + 0.02 * k, t, 0.1); motor.sq.gain.setTargetAtTime(Math.min(0.12, Math.max(0, s.slip - 2.2) * 0.03), t, 0.04);
    },
    step(v = 0.5) { if (!ctx || play('step', v, 0.92 + 0.18 * Math.random())) return; const t = ctx.currentTime, g = G(0, out), n = noise(); n.connect(Fl('lowpass', 620 + Math.random() * 260, 0.7, g)); g.gain.setValueAtTime(0.10 * v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.09); n.stop(t + 0.1); },
    door() { if (!ctx || play('door')) return; const t = ctx.currentTime, g = G(0, out), n = noise(); n.connect(Fl('lowpass', 420, 1.4, g)); g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); n.stop(t + 0.2); note(92, t, 0.16, 0.14, 'sine', out); },
    honk() { if (!ctx || play('horn')) return; const t = ctx.currentTime; for (const f of [392, 494]) { const o = ctx.createOscillator(), g = G(0, out); o.type = 'square'; o.frequency.value = f; o.connect(Fl('lowpass', 1500, 0.8, g)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.setValueAtTime(0.05, t + 0.24); g.gain.linearRampToValueAtTime(0, t + 0.3); o.start(t); o.stop(t + 0.34); } },
    /** Silence while something else has the floor, and on again from the same bar. */
    rest(on) { if (ctx) on ? ctx.suspend() : ctx.resume(); },
    setMusic(enabled) { musicOn = enabled; if (musicOut) musicOut.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, 0.05); },
    get on() { return on; }, toggle() { on = !on; if (ctx) { out.gain.setTargetAtTime(on ? 0.85 : 0, ctx.currentTime, 0.05); next = Math.max(next, ctx.currentTime + 0.1); } return on; },
  };
}
