// Renders every sound of src/audio.js to a file, played the way the game plays it, for comparing versions by ear and by measurement.
//   node tools/audio/render.mjs [src folder] [output folder] [name prefix] [--synth: without the recordings]
import { createServer } from 'node:http'; import { readFile, mkdir } from 'node:fs/promises'; import { spawnSync } from 'node:child_process'; import { createRequire } from 'node:module'; import path from 'node:path';
const { chromium } = createRequire(path.resolve('.raft/tools/x.js'))('playwright-core'), synth = process.argv.includes('--synth'), args = process.argv.slice(2).filter((a) => a !== '--synth'), src = path.resolve(args[0] || 'src'), out = path.resolve(args[1] || '.raft/render'), prefix = args[2] || 'new'; await mkdir(out, { recursive: true });
const server = createServer(async (q, r) => { try { const b = q.url === '/' ? '<!doctype html>' : await readFile(path.join(src, path.normalize(q.url))); r.setHeader('content-type', q.url === '/' ? 'text/html' : 'text/javascript'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0, '127.0.0.1'); await new Promise((f) => server.once('listening', f));
const browser = await chromium.launch(), page = await browser.newPage(); page.on('pageerror', (e) => console.log('page error', e.message)); await page.goto(`http://127.0.0.1:${server.address().port}/`);
const only = process.env.ONLY?.split(',');
const base = { ride: 'plane', beat: 0, steer: 0, throttle: 0, speed: 0, engine: 0, water: 0, paused: false, rain: 0, snow: 0, storm: 0 };
const JOBS = { music: 42, roadster: 10, plane: 10, carpet: 10, banana: 10, car: 10, squeal: 3, wind: 6, water: 6, rain: 6, thunder: 6, chime: 1.6, stamp: 1.6, bell: 2.4, crash: 2.5, splash: 2.5, touchdown: 2.8, step: 4, door: 1.3, horn: 1.1,
  'voice-captain': 3, 'voice-pirate': 3, 'voice-sailor-girl': 3, 'voice-sailor-boy': 3, 'voice-ravi': 3, 'voice-mei': 3, 'voice-nurul': 3, 'voice-uncle-lim': 3, 'voice-zuri': 3 };
for (const [id, secs] of Object.entries(JOBS)) { if (only && !only.includes(id)) continue;
  const b64 = await page.evaluate(async ({ id, secs, base, synth }) => {
    const ticks = []; window.setInterval = (f) => { ticks.push(f); return 1; }; let ctx; window.AudioContext = function () { return ctx = new OfflineAudioContext(2, secs * 32000, 32000); }; OfflineAudioContext.prototype.resume0 ??= OfflineAudioContext.prototype.resume;
    const list = synth ? {} : await fetch('/data/audio/index.json').then((r) => (r.ok ? r.json() : {})), sounds = Object.fromEntries(Object.entries(list).filter(([k]) => k !== 'music' || id === 'music').map(([k, pieces]) => [k, { url: `/data/audio/${k}.mp3`, pieces }]));
    const { createAudio } = await import('/audio.js'), a = createAudio(sounds); await a.start(); const pitch = { captain: 1, pirate: 0.8, 'sailor-girl': 1.75, 'sailor-boy': 1.5, ravi: 1.05, mei: 1.65, nurul: 1.5, 'uncle-lim': 0.85, zuri: 1.4 };
    const ease = (t) => Math.min(1, Math.max(0, t < 5 ? (t - 1.5) / 2.5 : (8.5 - t) / 2)), at = (t) => { // the same rise and fall of the throttle for every engine
      const k = ease(t);
      if (id === 'music') { ticks.forEach((f) => f()); a.update(base); }
      else if (['roadster', 'plane', 'carpet', 'banana'].includes(id)) a.update({ ...base, ride: id, engine: 1, throttle: k, speed: 0, beat: t * (4 + 4 * k) });
      else if (id === 'car') a.street({ speed: 24 * k, top: 26, gas: t < 5 ? Math.min(1, k * 2) : 0, slip: 0 }); else if (id === 'squeal') a.street({ speed: 0, top: 26, gas: 0, slip: t > 0.3 && t < 2.3 ? 6 : 0 });
      else if (id === 'wind') a.update({ ...base, speed: 110 }); else if (id === 'water') a.update({ ...base, water: 1, speed: 30 }); else if (id === 'rain') a.update({ ...base, rain: 1 });
      else if (id === 'step' && Math.abs(t % 0.5) < 0.026) a.step(0.6); else if (t === 0) { a.update(base);
        if (id.startsWith('voice-')) a.speak(9, pitch[id.slice(6)], id.slice(6)); else ({ thunder: () => a.thunder(900), chime: () => a.chime(1), stamp: () => a.stamp(), bell: () => a.bell(), crash: () => (a.crash ? a.crash() : a.puff()), splash: () => (a.splash ? a.splash() : a.puff(0.4)), touchdown: () => (a.touchdown ? a.touchdown() : a.puff(0.2)), door: () => a.door(), horn: () => a.honk() })[id]?.(); }
    };
    at(0); for (let t = 0.05; t < secs - 0.05; t = Math.round((t + 0.05) * 100) / 100) ctx.suspend(t).then(() => { at(t); ctx.resume0(); });
    const b = await ctx.startRendering(), n = b.length, d = new Float32Array(n * 2), l = b.getChannelData(0), r = b.getChannelData(1); for (let i = 0; i < n; i++) { d[i * 2] = l[i]; d[i * 2 + 1] = r[i]; }
    let s = ''; const u = new Uint8Array(d.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
  }, { id, secs, base, synth });
  const pcm = Buffer.from(b64, 'base64'), f = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4); let p = 0, e = 0; for (const v of f) { p = Math.max(p, Math.abs(v)); e += v * v; }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '32000', '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', path.join(out, `${prefix}-${id}.mp3`)], { input: pcm }); console.log(id, `peak ${p.toFixed(3)} rms ${(20 * Math.log10(Math.sqrt(e / f.length) + 1e-9)).toFixed(1)} dB`, r.status ? String(r.stderr) : '');
}
await browser.close(); server.close();
