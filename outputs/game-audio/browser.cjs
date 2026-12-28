// The built game, its own files only, and an ear on what reaches the speakers. Used by check.cjs, record.cjs and startup.cjs.
// NODE_PATH must lead to playwright-core.
const { chromium, webkit } = require('playwright-core');
const { resolve, join } = require('node:path');
const { existsSync, readFileSync } = require('node:fs');
const IDS = Object.keys(require('../../src/data/audio/index.json'));
const mark = (b) => { let h = b.length; for (let i = 0; i < b.length; i++) h = (Math.imul(h, 31) + b[i]) | 0; return h; }, MARKS = Object.fromEntries(IDS.map((id) => [mark(readFileSync(join(__dirname, `../../src/data/audio/${id}.mp3`))), id])); // tells recordings apart by content

/** Runs in the page before the game. Notes every recording that starts, counts synthesised notes, and collects the final mix. */
const ear = ([marks, keep, broken]) => {
  const mark = (b) => { let h = b.length; for (let i = 0; i < b.length; i++) h = (Math.imul(h, 31) + b[i]) | 0; return h; }, names = new WeakMap(), Any = window.BaseAudioContext || window.AudioContext, E = (window.__ear = { heard: [], notes: 0, peak: 0, peaks: [], pcm: [], t0: 0, ctx: null });
  const decode = Any.prototype.decodeAudioData; Any.prototype.decodeAudioData = function (b, ...r) { const id = marks[mark(new Uint8Array(b))]; if (broken) return Promise.reject(new Error('broken on purpose')); return decode.call(this, b, ...r).then((x) => { names.set(x, id); return x; }); };
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { const id = this.buffer && names.get(this.buffer); if (id) E.heard.push({ id, loop: this.loop, at: performance.now() }); return start.apply(this, a); };
  const tone = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { E.notes++; return tone.apply(this, a); };
  const code = `registerProcessor('ear', class extends AudioWorkletProcessor { constructor() { super(); this.a = []; this.p = 0; } process([i]) { const l = i[0], r = i[1] || l; if (l) { const b = new Float32Array(256); for (let k = 0; k < 128; k++) { b[2 * k] = l[k]; b[2 * k + 1] = r[k]; const v = Math.max(Math.abs(l[k]), Math.abs(r[k])); if (v > this.p) this.p = v; } this.a.push(b); } if (this.a.length >= 32) { const o = new Float32Array(32 * 256); this.a.forEach((b, k) => o.set(b, k * 256)); this.port.postMessage({ o, p: this.p, t: currentTime }, [o.buffer]); this.a = []; this.p = 0; } return true; } });`;
  const connect = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...r) {
    if (to instanceof AudioDestinationNode && !E.ctx) { const c = (E.ctx = this.context), from = this; c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))).then(() => { const w = new AudioWorkletNode(c, 'ear', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit' }); w.port.onmessage = ({ data }) => { E.t0 ||= performance.timeOrigin + performance.now() - (32 * 128 / c.sampleRate) * 1000; E.peak = Math.max(E.peak, data.p); E.peaks.push([performance.now(), data.p]); if (keep) E.pcm.push(data.o); }; connect.call(from, w); connect.call(w, c.destination); }); }
    return connect.call(this, to, ...r);
  };
};

async function play(root, { engine = 'chrome', touch = false, keep = false, broken = false, seed = 831, size = touch ? { width: 390, height: 844 } : { width: 1280, height: 720 } } = {}, test) {
  root = resolve(root); const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=user-gesture-required'] });
  const errors = [], warnings = [];
  try {
    const context = await browser.newContext({ viewport: size, screen: size, deviceScaleFactor: touch ? 3 : 1, hasTouch: touch, isMobile: touch, serviceWorkers: 'block' });
    await context.route(/^https?:\/\//, (route) => { const url = new URL(route.request().url()); if (url.origin !== 'https://kopi.test' || !existsSync(join(root, url.pathname))) return route.abort(); return route.fulfill({ path: join(root, url.pathname) }); });
    const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
    page.on('console', (m) => { if (/Button failed to load, iconName/.test(m.text())) return; if (m.type() === 'error') errors.push(m.text().slice(0, 200)); else if (/did not load/.test(m.text())) warnings.push(m.text().slice(0, 120)); });
    await page.addInitScript((s) => { let seed = s; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; }, seed); await page.addInitScript(ear, [MARKS, keep, broken]);
    const t = Date.now(); await page.goto('https://kopi.test/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !!window.__kopi, null, { timeout: 120000 }); const ready = Date.now() - t;
    const press = async (sel) => { const b = page.locator(sel); await b.waitFor({ state: 'visible', timeout: 20000 }); await (touch ? b.tap() : b.click()); };
    return { result: await test({ page, context, press, errors, warnings, ready, touch, engine }), errors, warnings };
  } finally { await browser.close(); }
}
module.exports = { play, IDS };
