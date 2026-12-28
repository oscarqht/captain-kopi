#!/usr/bin/env python3
"""How an engine follows the throttle in a file made by render.mjs: level and brightness every half second, and the largest jump in level within a tenth of a second.   response.py <file> [...]"""
import sys
from cut import *
def spectrum(x): w = x * np.hanning(len(x)); return np.abs(np.fft.rfft(w, 65536)), np.fft.rfftfreq(65536, 1 / SR)
for f in sys.argv[1:]:
    x = read(f); m = x.mean(axis=1); n = SR // 2; e = env(x, 100); rows = []
    for i in range(0, len(m) - n + 1, n):
        S, fr = spectrum(m[i:i + n]); k = (fr > 30) & (fr < 6000); c = float((fr[k] * S[k] ** 2).sum() / (S[k] ** 2).sum()); rows.append((i / SR, float(db(np.sqrt((m[i:i + n] ** 2).mean()))), c))
    print(f.split('/')[-1], f'largest level step in 0.1 s {np.abs(np.diff(e[3:-3])).max():.1f} dB'); print('  time   ' + ' '.join(f'{r[0]:5.1f}' for r in rows)); print('  dB     ' + ' '.join(f'{r[1]:5.1f}' for r in rows)); print('  centre ' + ' '.join(f'{r[2]:5.0f}' for r in rows))
