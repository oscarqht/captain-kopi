#!/usr/bin/env python3
"""The waterfall inside Jewel, made after the other sounds and not on their listening page: one clip into a loop for the game.

  python3 tools/audio/waterfall.py clip.mp4      (needs numpy, scipy and ffmpeg)

The clip is not in the repository. It is the second of two takes in the Video Flow project "Captain Kopi game audio" (Seedance 2.5, 28 December 2026); the first had notes of a piano in it.
"""
import json, sys
import numpy as np
from cut import *
from prep import LOUD, PAD, ROOT

def main():
    x = highpass(read(sys.argv[1]), 45); y, a, L = loop(steady(x), least=6, most=10.5, fade=0.9); y = level(y, LOUD['loop'], -3); w = int(PAD * SR); dest = ROOT / 'src/data/audio'
    write(dest / 'waterfall.mp3', np.concatenate([y[-w:], y, y[:w]]), '96k'); index = json.loads((dest / 'index.json').read_text()); at = [[PAD, round(PAD + len(y) / SR, 5)]]
    out = {}
    for k, v in index.items():
        if k == 'waterfall': continue
        out[k] = v
        if k == 'rain': out['waterfall'] = at
    out.setdefault('waterfall', at); (dest / 'index.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in out.items()) + '\n}\n')
    print(f'from {a:.2f} s, {L:.2f} s long, {loudness(y):.1f} LUFS, peak {true_peak(y):.1f}, join', [round(v, 2) for v in join(y)])
if __name__ == '__main__': main()
