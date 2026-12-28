#!/usr/bin/env python3
"""Packs the takes chosen on the listening page into the game: one MP3 for each sound in src/data/audio/, and index.json with where its pieces are.

  .raft/venv/bin/python tools/audio/bake.py      (reads outputs/game-audio/choices.txt, the line copied from the page)

The clips themselves are not in the repository. They stay in the Video Flow project named in outputs/game-audio/clips.json; generate.py fetches them again into .raft/.
"""
import json
import numpy as np
from cut import *
from prep import OUT, PAD, RAW, ROOT, prepare

APART = ('waterfall',) # made on their own, by a script of the same name, and left as they are
GAP = 0.12 # silence between two pieces of a sound, more than any browser shifts an MP3
def main():
    line = (OUT / 'choices.txt').read_text().strip(); head, *rest = [p.strip() for p in line.split(';')]; key = json.loads((OUT / 'listen-key.json').read_text())
    assert head == f"kopi-audio {key['version']}", 'these choices were made on another version of the page'
    dest = ROOT / 'src/data/audio'; dest.mkdir(parents=True, exist_ok=True); old = json.loads((dest / 'index.json').read_text()) if (dest / 'index.json').exists() else {}; [f.unlink() for f in dest.glob('*.mp3') if f.stem not in APART]; index, used, kept, seconds = {}, [], [], {}
    for part in rest:
        id, pick = part.split(' (')[0].split('=')
        if pick == 'keep': kept.append(id); continue
        assert pick != 'redo', f'{id} still has to be made again'; parts, at, t = [], [], 0.0
        for label in pick.split('+'):
            k = key['sounds'][id][label]; used.append(k); ps, how, _ = prepare(k, id, read(RAW / f'{k}.mp4')); looped = how['kind'] in ('loop', 'music')
            for y in ps:
                w = int(PAD * SR); block = np.concatenate([y[-w:], y, y[:w]]) if looped else np.concatenate([y, np.zeros((int(GAP * SR), y.shape[1]))]); a = t + (PAD if looped else 0)
                at.append([round(a, 5), round(a + len(y) / SR, 5)]); parts.append(block); t += len(block) / SR
        x = np.concatenate(parts); write(dest / f'{id}.mp3', x, '96k' if x.shape[1] == 2 else '64k'); index[id] = at; seconds[id] = round(t, 2)
    index.update({k: old[k] for k in APART if k in old})
    (dest / 'index.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in index.items()) + '\n}\n'); (OUT / 'choices.json').write_text(json.dumps({'choices': line, 'used': used, 'kept': kept}, indent=1) + '\n')
    size = sum(f.stat().st_size for f in dest.iterdir()); print(f'{len(index)} sounds, {size / 1e6:.2f} MB, {size * 4 / 3 / 1e6:.2f} MB inside the page; synthesised: {", ".join(kept)}'); print(seconds)
if __name__ == '__main__': main()
