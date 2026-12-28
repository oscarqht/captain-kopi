#!/usr/bin/env python3
"""Sets two folders of render.mjs side by side: loudness (of the loud part), true peak and clipping.   compare.py <folder/prefix> <folder/prefix>"""
import sys
from pathlib import Path
from cut import *
def files(p): p = Path(p); return {f.stem[len(p.name) + 1:]: f for f in sorted(p.parent.glob(f'{p.name}-*.mp3'))}
a, b = files(sys.argv[1]), files(sys.argv[2]); print(f"{'sound':20}{'old LUFS':>10}{'new LUFS':>10}{'step':>7}{'old peak':>10}{'new peak':>10}{'clipped':>9}")
for id in b:
    x, y = read(a[id]) if id in a else None, read(b[id]); o, n = loudness(x) if x is not None else float('nan'), loudness(y); print(f"{id:20}{o:10.1f}{n:10.1f}{n - o:7.1f}{true_peak(x) if x is not None else 0:10.1f}{true_peak(y):10.1f}{clipped(y):9}")
