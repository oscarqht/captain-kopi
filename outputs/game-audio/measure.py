#!/usr/bin/env python3
"""Measures the files the game ships, after MP3: peak, clipping, and the seam of every loop at the two shifts seen in browsers (Chrome 34.5 ms, WebKit 18 ms). Prints Markdown."""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'tools/audio'))
from cut import *
A = ROOT / 'src/data/audio'; index = json.loads((A / 'index.json').read_text()); LOOPS = ['music', 'roadster', 'banana', 'squeal', 'wind', 'water', 'rain']
def click(x, a, b):
    """Treble within 2 ms of the seam, against the same moment played straight through. 1 means that the seam adds nothing; a click would be many times that."""
    m = x.mean(axis=1); q = lambda v: np.sqrt((sosfiltfilt(butter(4, 6000, 'highpass', fs=SR, output='sos'), v)[1936:2064] ** 2).mean()); return float(q(np.concatenate([m[b - 2000:b], m[a:a + 2000]])) / (q(m[a - 2000:a + 2000]) + 1e-9))
print('| 檔案 | KB | 段數 | 秒 | 峰值 dBTP | 爆音樣本 | 接口高頻（1 = 冇 click） | 接口響度（≤1 = 察覺唔到） |\n|---|---|---|---|---|---|---|---|')
for id, ps in index.items():
    f = A / f'{id}.mp3'; x = read(f); j = ['', '']
    if id in LOOPS:
        v = []
        for lag in (0.0345, 0.018): a, b = (int(round((t + lag) * SR)) for t in ps[0]); v.append((click(x, a, b), join(x[a:b])[1]))
        j = [f'{max(k[0] for k in v):.2f}', f'{max(k[1] for k in v):.2f}']
    print(f"| {id} | {f.stat().st_size / 1000:.0f} | {len(ps)} | {sum(b - a for a, b in ps):.1f} | {true_peak(x):.1f} | {clipped(x)} | {j[0]} | {j[1]} |")
