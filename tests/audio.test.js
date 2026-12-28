import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

// A stand-in for the browser's audio: it plays nothing and remembers what it was asked to play.
class Param { constructor(v) { this.value = v; } setTargetAtTime(v) { this.value = v; } setValueAtTime(v) { this.value = v; } linearRampToValueAtTime(v) { this.value = v; } exponentialRampToValueAtTime(v) { this.value = v; } cancelScheduledValues() {} }
class FakeContext {
  constructor() { FakeContext.last = this; this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.sources = []; this.oscillators = []; this.destination = { inputs: [] }; }
  node(kind, params = {}) { const n = { kind, inputs: [], connect(to) { (to.inputs ||= []).push(n); n.to = to; return to; }, disconnect() {} }; for (const k in params) n[k] = new Param(params[k]); return n; }
  createGain() { return this.node('gain', { gain: 1 }); }
  createBiquadFilter() { return this.node('filter', { frequency: 350, Q: 1 }); }
  createDynamicsCompressor() { return this.node('compressor'); }
  createConvolver() { return this.node('convolver'); }
  createOscillator() { const n = this.node('oscillator', { frequency: 440, detune: 0 }); n.start = () => {}; n.stop = () => {}; this.oscillators.push(n); return n; }
  createBufferSource() { const n = this.node('source', { playbackRate: 1 }); n.start = (...a) => { n.started = a; this.sources.push(n); }; n.stop = (t) => { n.stopped = t; }; return n; }
  createBuffer(channels, length) { const d = new Float32Array(length); return { noise: true, getChannelData: () => d }; }
  async decodeAudioData(bytes) { const id = Buffer.from(bytes).toString(); if (id.startsWith('broken')) throw new Error('cannot decode'); if (id.startsWith('never')) return new Promise(() => {}); return { id }; }
  suspend() { this.state = 'suspended'; } resume() { this.state = 'running'; }
  /** Ids of the recordings started so far, those under way as loops with a star. */
  get heard() { return this.sources.filter((s) => s.buffer.id).map((s) => s.buffer.id + (s.loop ? '*' : '')); }
}
globalThis.window = { AudioContext: FakeContext }; const ticks = []; globalThis.setInterval = (f) => { ticks.push(f); return 0; };
const { createAudio } = await import('../src/audio.js');
const index = JSON.parse(readFileSync(new URL('../src/data/audio/index.json', import.meta.url)));
const KEPT = ['plane', 'car', 'chime', 'bell'], PEOPLE = ['captain', 'pirate', 'sailor-girl', 'sailor-boy', 'ravi', 'mei', 'nurul', 'uncle-lim', 'zuri'];
const recordings = (content = (id) => id) => Object.fromEntries(Object.entries(index).map(([id, pieces]) => [id, { url: `data:audio/mpeg;base64,${Buffer.from(content(id)).toString('base64')}`, pieces }]));
const begin = async (sounds) => { const audio = createAudio(sounds); await audio.start(); return { audio, ctx: FakeContext.last }; };
const flying = { ride: 'plane', beat: 0, steer: 0, throttle: 0.5, speed: 50, engine: 1, water: 0, paused: false, rain: 0, snow: 0, storm: 0 };
/** Loudness on the way from a node to the speakers. */
const reach = (n) => { let v = 1; for (; n; n = n.to) if (n.kind === 'gain') v *= n.gain.value; return v; };
const loop = (ctx, id) => ctx.sources.find((s) => s.buffer.id === id && s.loop);

test('every recording of the game is there, in order, and small enough', () => {
  let size = 0;
  for (const [id, pieces] of Object.entries(index)) {
    const f = new URL(`../src/data/audio/${id}.mp3`, import.meta.url); assert.ok(existsSync(f), id); size += statSync(f).size; let last = 0;
    for (const [from, to] of pieces) { assert.ok(from >= last && to > from, `${id} ${from}-${to}`); last = to; }
  }
  assert.ok(size * 4 / 3 < 3e6, `${size} bytes`);
  for (const id of PEOPLE) assert.ok(index[`voice-${id}`]?.length >= 3, id);
  for (const id of KEPT) assert.equal(index[id], undefined, id);
});

test('each event plays its own recording, and the ones that were kept stay synthesised', async () => {
  const { audio, ctx } = await begin(recordings()); const before = ctx.oscillators.length; ctx.sources.length = 0;
  audio.stamp(); audio.crash(); audio.splash(); audio.touchdown(); audio.step(0.5); audio.door(); audio.honk(); audio.thunder(900);
  assert.deepEqual(ctx.heard, ['stamp', 'crash', 'splash', 'touchdown', 'step', 'door', 'horn', 'thunder']); assert.equal(ctx.oscillators.length, before);
  for (const s of ctx.sources) { const [, from, length] = s.started; assert.ok(index[s.buffer.id].some(([a, b]) => a === from && Math.abs(b - a + 0.05 - length) < 1e-9)); }
  audio.chime(1); audio.bell(); assert.equal(ctx.heard.length, 8); assert.ok(ctx.oscillators.length > before);
});

test('without recordings, or with broken ones, everything is synthesised', async () => {
  const warn = console.warn; console.warn = () => {};
  for (const sounds of [undefined, recordings((id) => `broken ${id}`)]) {
    const { audio, ctx } = await begin(sounds); const noise = ctx.sources.filter((s) => s.buffer.noise).length; let before = ctx.oscillators.length; assert.ok(noise >= 4, 'wind, water and rain');
    ticks.at(-1)(); assert.ok(ctx.oscillators.length > before, 'music');
    for (const f of [() => audio.stamp(), () => audio.honk(), () => audio.speak(6, 1, 'captain')]) { before = ctx.oscillators.length; f(); assert.ok(ctx.oscillators.length > before); }
    for (const f of [() => audio.crash(), () => audio.splash(), () => audio.touchdown(), () => audio.step(), () => audio.door(), () => audio.thunder(900)]) { before = ctx.sources.length; f(); assert.ok(ctx.sources.length > before); }
    audio.update({ ...flying, ride: 'roadster' }); audio.street({ speed: 5, top: 20, gas: 1, slip: 5 }); assert.deepEqual(ctx.heard, []);
  }
  console.warn = warn;
});

test('one broken recording leaves the others alone', async () => {
  const warn = console.warn; let said = 0; console.warn = () => said++; const { audio, ctx } = await begin(recordings((id) => (id === 'stamp' ? 'broken' : id))); console.warn = warn;
  const before = ctx.oscillators.length; audio.stamp(); assert.ok(ctx.oscillators.length > before); audio.door(); assert.equal(ctx.heard.at(-1), 'door'); assert.equal(said, 1);
});

test('a recording that never finishes loading is given up on, once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const audio = createAudio(recordings((id) => (id === 'roadster' ? 'never' : id))); audio.start(); const ctx = FakeContext.last; for (let i = 0; i < 200; i++) await Promise.resolve();
  audio.update({ ...flying, ride: 'roadster' }); assert.ok(!loop(ctx, 'roadster')); ctx.sources.length = 0; t.mock.timers.tick(6000); audio.door(); assert.equal(ctx.sources[0].buffer.noise, true);
});

test('each character has a voice of their own and never talks over themselves', async () => {
  const { audio, ctx } = await begin(recordings());
  for (const id of PEOPLE) for (const words of [1, 6, 20]) { ctx.sources.length = 0; ctx.currentTime += 5; audio.speak(words, 1, id); assert.ok(ctx.heard.length >= 1 && ctx.heard.length <= 3); assert.ok(ctx.heard.every((h) => h === `voice-${id}`)); }
  const first = ctx.sources.slice(); ctx.currentTime += 0.5; audio.speak(3, 1, 'mei'); assert.ok(first.every((s) => s.stopped <= ctx.currentTime + 0.25));
  const count = ctx.sources.length, before = ctx.oscillators.length; audio.speak(5, 1, 'a stranger'); assert.equal(ctx.sources.length, count); assert.ok(ctx.oscillators.length > before);
});

test('the first words wait for the voice instead of starting in the old one', async () => {
  const audio = createAudio(recordings()), loaded = audio.start(), ctx = FakeContext.last, before = ctx.oscillators.length; audio.speak(9, 1, 'ravi'); audio.speak(4, 1, 'captain'); assert.equal(ctx.oscillators.length, before); assert.deepEqual(ctx.heard, []);
  for (let i = 0; i < 12 && !ctx.heard.some((h) => h.startsWith('voice-')); i++) await Promise.resolve(); assert.ok(ctx.heard.some((h) => h.startsWith('voice-')) && !loop(ctx, 'rain'), 'the voice is loaded ahead of the rest');
  await loaded; const voices = ctx.heard.filter((h) => h.startsWith('voice-')); assert.ok(voices.length >= 1 && voices.every((h) => h === 'voice-captain')); assert.equal(ctx.oscillators.length, before);
});

test('long lines are mumbled for longer than short ones', async () => {
  const { audio, ctx } = await begin(recordings()); const seconds = (words) => { let sum = 0; for (let i = 0; i < 40; i++) { ctx.sources.length = 0; ctx.currentTime += 5; audio.speak(words, 1, 'pirate'); sum += ctx.sources.reduce((a, s) => a + s.started[2], 0); } return sum / 40; };
  assert.ok(seconds(14) > seconds(2) * 1.4); assert.ok(seconds(40) < 5);
});

test('the hover car hums higher and louder with the throttle, and alone', async () => {
  const { audio, ctx } = await begin(recordings()); audio.update({ ...flying, ride: 'roadster', throttle: 0 }); const car = loop(ctx, 'roadster'), idle = [car.playbackRate.value, reach(car)]; assert.ok(idle[1] > 0);
  let last = idle[0]; for (const throttle of [0.25, 0.5, 0.75, 1]) { audio.update({ ...flying, ride: 'roadster', throttle }); assert.ok(car.playbackRate.value > last); last = car.playbackRate.value; } assert.ok(reach(car) > idle[1]);
  audio.update({ ...flying, ride: 'banana' }); assert.equal(reach(car), 0); assert.ok(reach(loop(ctx, 'banana')) > 0); audio.update(flying); assert.equal(reach(loop(ctx, 'banana')), 0);
});

test('the carpet flaps once for every ripple', async () => {
  const { audio, ctx } = await begin(recordings()); for (let beat = 0; beat < Math.PI * 6; beat += 0.1) audio.update({ ...flying, ride: 'carpet', beat }); assert.equal(ctx.heard.filter((h) => h === 'carpet').length, 6);
});

test('wind, water, rain and tyres follow the speed and the weather', async () => {
  const { audio, ctx } = await begin(recordings()); const level = (id) => reach(loop(ctx, id));
  audio.update({ ...flying, speed: 20 }); const slow = level('wind'); assert.equal(level('rain'), 0); assert.equal(level('water'), 0);
  audio.update({ ...flying, speed: 100, water: 1, rain: 0.8 }); assert.ok(level('wind') > slow * 5); assert.ok(level('rain') > 0 && level('water') > 0);
  audio.street({ speed: 10, top: 20, gas: 1, slip: 0 }); assert.equal(level('squeal'), 0); audio.street({ speed: 10, top: 20, gas: 1, slip: 6 }); assert.ok(level('squeal') > 0); audio.street(null); assert.equal(level('squeal'), 0);
});

test('the waterfall in Jewel grows louder and clearer on the way in, and is silent elsewhere and on pause', async () => {
  const { audio, ctx } = await begin(recordings()); const fall = loop(ctx, 'waterfall'), at = (s) => { audio.update({ ...flying, ...s }); return [reach(fall), fall.to.to.frequency.value]; };
  const none = at({}), far = at({ falls: 0.1 }), near = at({ falls: 1 }); assert.equal(none[0], 0); assert.ok(far[0] > 0 && near[0] > far[0] * 5 && near[1] > far[1]); assert.equal(at({ falls: 1, paused: true })[0], 0);
});

test('pausing hushes everything but the band, which plays on quietly, as it does in a storm', async () => {
  const { audio, ctx } = await begin(recordings()); const now = (s) => { audio.update({ ...flying, ride: 'roadster', water: 1, rain: 1, ...s }); return reach(loop(ctx, 'music')); };
  const usual = now({}), storm = now({ storm: 1 }), paused = now({ paused: true }); assert.ok(paused < storm && storm < usual && paused > 0); assert.ok(Math.abs(paused / usual - 0.18 / 0.55) < 1e-9);
  for (const id of ['roadster', 'wind', 'water', 'rain']) assert.equal(reach(loop(ctx, id)), 0, id);
});

test('music stays off through storms and master mute without silencing effects or voices', async () => {
  const audio = createAudio(recordings()); audio.setMusic(false); await audio.start();
  const ctx = FakeContext.last, band = loop(ctx, 'music'); assert.equal(reach(band), 0);
  audio.update({ ...flying, storm: 1 }); audio.toggle(); audio.toggle(); assert.equal(reach(band), 0);
  audio.honk(); audio.speak(5, 1, 'captain');
  for (const id of ['wind', 'horn', 'voice-captain']) assert.ok(ctx.sources.some((s) => s.buffer.id === id && reach(s) > 0), id);
  audio.update({ ...flying, paused: true }); audio.setMusic(true); const quiet = reach(band); assert.ok(quiet > 0);
  audio.update(flying); assert.ok(reach(band) > quiet); audio.setMusic(false); assert.equal(reach(band), 0);
});

test('music off also silences the fallback tune but leaves the bell audible', async () => {
  const { audio, ctx } = await begin(); ticks.at(-1)(); const note = ctx.oscillators.at(-1);
  assert.ok(reach(note) > 0); audio.setMusic(false); assert.equal(reach(note), 0);
  audio.bell(); assert.ok(reach(ctx.oscillators.at(-1)) > 0);
});

test('sound off silences recordings, stops new mumbling and comes back', async () => {
  const { audio, ctx } = await begin(recordings()); audio.update(flying); const band = loop(ctx, 'music'), usual = reach(band); assert.ok(usual > 0);
  assert.equal(audio.toggle(), false); assert.equal(reach(band), 0); const n = ctx.sources.length; audio.speak(5, 1, 'captain'); assert.equal(ctx.sources.length, n);
  assert.equal(audio.toggle(), true); assert.equal(reach(band), usual); audio.speak(5, 1, 'captain'); assert.ok(ctx.sources.length > n);
});

test('the trailer stops the whole game sound and gives it back', async () => {
  const { audio, ctx } = await begin(recordings()); audio.rest(true); assert.equal(ctx.state, 'suspended'); audio.rest(false); assert.equal(ctx.state, 'running');
});

test('scraping along a wall does not pile up crashes', async () => {
  const { audio, ctx } = await begin(recordings()); for (let i = 0; i < 60; i++) { audio.crash(0.3); ctx.currentTime += 1 / 60; } assert.equal(ctx.heard.filter((h) => h === 'crash').length, 2);
});

test('the tune is let through in full twice, then from further and further away', async () => {
  const { audio, ctx } = await begin(recordings()); audio.update(flying); const band = loop(ctx, 'music'), tick = ticks.at(-1), length = index.music[0][1] - index.music[0][0], levels = [];
  for (let i = 0; i < 8; i++) { ctx.currentTime = i * length + 1; tick(); levels.push(+reach(band).toFixed(4)); }
  assert.equal(levels[0], levels[1]); assert.ok(levels[2] < levels[1] && levels[3] < levels[2] && levels[3] > 0); assert.deepEqual(levels.slice(4), levels.slice(0, 4));
});
