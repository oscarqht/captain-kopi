#!/usr/bin/env python3
"""Turns every generated clip into something the game could play, measures it, and writes the takes and takes.json for the listening page.

  .raft/venv/bin/python tools/audio/prep.py      (needs numpy, scipy and ffmpeg)
"""
import json, re, sys
from pathlib import Path
import numpy as np
from cut import *

ROOT = Path(__file__).resolve().parents[2]; RAW = ROOT / '.raft/game-audio/raw'; OUT = ROOT / 'outputs/game-audio'; TAKES = OUT / 'takes'
PAD = 0.1 # seconds of the loop repeated on either side, because MP3 decoders shift the start by an unknown amount
BEAT = 0.6 # the band was asked for 100 beats a minute and keeps to it
LOOPS = {'roadster': dict(least=4, fade=0.5), 'plane': dict(least=3), 'banana': dict(least=2.5, hush=0.35, fade=0.08), 'car': dict(least=3), 'squeal': dict(least=0.9, fade=0.12, edge=0.5), 'wind': dict(least=4, fade=0.8), 'water': dict(least=4, fade=0.6), 'rain': dict(least=4, fade=0.6)}
MANY = {'step': 8, 'carpet': 8}
LOW = {'roadster': 24, 'thunder': 24, 'plane': 40, 'car': 40, 'banana': 40, 'crash': 40, 'stamp': 40, 'door': 40}
SPAN = {'bell': (-20, 0.6), 'crash': (-34, 0.75), 'splash': (-26, 0.4), 'touchdown': (-27, 0.45), 'stamp': (-32, 0.55), 'door': (-28, 0.25)} # how quiet a sound may get, and for how long, before it counts as over
LOUD = {'loop': -20, 'voice': -19, 'music': -18}

def band(x):
    """Share of the energy in lows, middles and highs, in dB."""
    m = x.mean(axis=1); P = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR); t = P.sum() + 1e-12
    return [round(float(10 * np.log10(P[(f >= a) & (f < b)].sum() / t + 1e-9)), 1) for a, b in ((20, 150), (150, 1000), (1000, 16000))]
def onsets(m):
    n, h = 1024, 160; S = np.log1p(200 * np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(m, n)[::h] * np.hanning(n), axis=1))); d = np.maximum(0, np.diff(S, axis=0)).sum(axis=1)
    return np.maximum(0, d - np.convolve(d, np.ones(41) / 41, 'same')), h / SR, n / 2 / SR
def bars(x):
    """Whole bars of the tune: where the beat falls, which beat the harmony changes on, and how many bars there are before the band stops."""
    m = x.mean(axis=1); o, dt, half = onsets(m); t = np.arange(len(o)) * dt + half; best = (-1, 0)
    for ph in np.arange(0, BEAT, 0.005):
        k = np.interp(np.arange(ph, t[-1], BEAT), t, o).sum()
        if k > best[0]: best = (k, ph)
    ph = best[1]; n = int((len(m) / SR - ph) / BEAT); f = np.fft.rfftfreq(int(BEAT * SR), 1 / SR); ok = (f > 80) & (f < 2000); pc = (np.round(12 * np.log2(np.maximum(f, 1) / 440)) + 9).astype(int) % 12
    c = []; 
    for i in range(n): S = np.abs(np.fft.rfft(m[int((ph + i * BEAT) * SR):][:int(BEAT * SR)])); v = np.array([S[:len(f)][ok & (pc == q)].sum() for q in range(12)]); c.append(v / (np.linalg.norm(v) + 1e-9))
    turn = [np.mean([1 - c[i] @ c[i - 1] for i in range(1, n) if i % 4 == q]) for q in range(4)]; q = int(np.argmax(turn)); e = env(x, 600); usual = np.median(e); a = ph + q * BEAT; k = 0
    while a + (k + 1) * 4 * BEAT <= len(m) / SR + 0.02 and all(e[min(len(e) - 1, int((a + (k * 4 + b) * BEAT) / 0.6))] > usual - 7 for b in range(4)): k += 1
    return a, k, [round(float(v), 2) for v in turn]
def tune(x, a, n):
    """n bars from a, their end blended into what would have come before their start, so that sections can follow each other."""
    F = int(0.03 * SR); s = int(a * SR) - F; L = int(round(n * 4 * BEAT * SR)); y = x[max(0, s):max(0, s) + L + F].copy(); y = np.pad(y, ((0, L + F - len(y)), (0, 0))); w = np.linspace(0, np.pi / 2, F)[:, None]
    y[:F] = y[:F] * np.sin(w) + y[-F:] * np.cos(w); return y[:L]

def prepare(key, id, x):
    """Returns ([pieces], {how to play them}, {measurements})."""
    raw = {'raw_lufs': round(loudness(x), 1), 'raw_peak': round(true_peak(x), 1), 'clipped': clipped(x)}
    x = highpass(x, LOW.get(id, 70)); mono = x.mean(axis=1, keepdims=True)
    if id == 'music':
        a, n, turn = bars(x); y = level(tune(x, a, n), LOUD['music']); return [y], {'kind': 'music', 'bars': n}, {**raw, 'starts': round(a, 2), 'bars': n, 'join': join(y)}
    if id in LOOPS:
        if id == 'squeal': # the long part of the screech, without its start and stop
            e = max(events(mono, -22, 0.12), key=lambda e: e[1] - e[0]); mono = mono[int(e[0] * SR):int(e[1] * SR)]
            o = {**LOOPS[id], 'edge': min(0.35, (e[1] - e[0]) * 0.12), 'least': min(0.9, (e[1] - e[0]) * 0.45)}
        else: o = LOOPS[id]
        src = steady(x if id in ('roadster', 'wind', 'rain') else mono); y, a, L = loop(src, **o); y = level(y, LOUD['loop'], -3); d = env(y, 100)
        return [y], {'kind': 'loop'}, {**raw, 'from': round(a, 2), 'evenness': round(float(np.std(d)), 1), 'join': join(y), 'pitch': [round(v) for v in pitch(y, 30, 800)]}
    if id.startswith('voice-'):
        ev = events(mono, -30, 0.16, 0.12); ps = [level(piece(mono, a, b), LOUD['voice']) for a, b in ev]; return ps, {'kind': 'voice'}, {**raw, 'phrases': len(ps), 'pitch': [round(v) for v in pitch(np.concatenate(ps), 60, 700)]}
    if id == 'thunder':
        ev = claps(mono); return [level(fades(lead(x[int(a * SR):int(b * SR)]), 0.02, 1.4), -17) for a, b in ev], {'kind': 'many'}, {**raw, 'events': len(ev)}
    if id == 'chime': # one clean tap on a cup: the game plays it at four pitches, so it always rises
        e = env(mono); hits = [i for i in range(2, len(e) - 6) if e[i + 2] - e[i - 2] > 8 and e[i + 2] > e.max() - 14]; hits = [h for n, h in enumerate(hits) if not n or h - hits[n - 1] > 8]; ends = hits[1:] + [len(e)]
        a, b = max(zip(hits, ends), key=lambda h: min(h[1] - h[0], 70) + e[h[0]:h[1]].max()); b = min(b - 3, a + 110); return [level(fades(mono[(a - 2) * SR // 100:b * SR // 100], 0.002, 0.12), -18)], {'kind': 'chime'}, {**raw, 'taps': len(hits)}
    if id in MANY:
        ev = events(mono, *((-28, 0.12, 0.015) if id == 'step' else (-24, 0.12, 0.04)))[:MANY[id]]
        return [level(piece(mono, a, b, 0.01, 0.05), -20) for a, b in ev], {'kind': 'many'}, {**raw, 'events': len(ev)}
    ev = events(mono, *SPAN.get(id, (-20, 0.12))); top = max(ev, key=lambda e: (mono[int(e[0] * SR):int(e[1] * SR)] ** 2).sum()); top = (top[0], ring(mono, *top)); rest = np.concatenate([mono[:int(max(0, top[0] - 0.05) * SR)], mono[int((top[1] + 0.05) * SR):]])
    q = db(np.sqrt((rest ** 2).mean())) - db(np.abs(mono).max()) if len(rest) > 800 else -90
    return [level(piece(mono, *top, 0.012, 0.09), -18)], {'kind': 'one'}, {**raw, 'events': len(ev), 'background': round(float(q)), 'pitch': [round(v) for v in pitch(piece(mono, *top), 80, 2500)]}

def main():
    led = json.loads((OUT / 'clips.json').read_text()); TAKES.mkdir(parents=True, exist_ok=True); out = {}
    for key, c in led['clips'].items():
        f = RAW / f'{key}.mp4'
        if not f.exists(): continue
        try: ps, how, m = prepare(key, c['sound'], read(f))
        except Exception as e: print(key, 'FAILED', repr(e)); out[key] = {'sound': c['sound'], 'failed': repr(e)}; continue
        files = []; rate = '96k' if ps and ps[0].shape[1] == 2 else '64k'
        for i, y in enumerate(ps):
            n = f'{key}-{i + 1}.mp3'; w = int(PAD * SR); looped = how['kind'] in ('loop', 'music'); write(TAKES / n, np.concatenate([y[-w:], y, y[:w]]) if looped else y, rate)
            files.append({'file': n, 'seconds': round(len(y) / SR, 5), **({'pad': PAD} if looped else {})})
        m.update(lufs=[round(loudness(y), 1) for y in ps], peak=round(max(true_peak(y) for y in ps), 1) if ps else None, band=band(np.concatenate(ps)) if ps else None)
        if 'join' in m: m['join'] = [round(v, 2) for v in m['join']]
        out[key] = {'sound': c['sound'], 'model': c['model'], 'cost': c['cost'], **how, 'files': files, 'measured': m}
        print(f"{key:24} {how['kind']:6} " + ' '.join(f"{f['seconds']:.2f}" for f in files) + ' | ' + ' '.join(f'{k}={v}' for k, v in m.items()))
    (OUT / 'takes.json').write_text(json.dumps(out, indent=1) + '\n')
if __name__ == '__main__': main()
