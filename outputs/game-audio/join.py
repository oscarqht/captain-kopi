#!/usr/bin/env python3
"""join.py <before folder> <after folder> <out.mp4>    Cuts two folders of record.cjs into one film: each part as it was, then as it is. A folder beside them with -again after its name replaces the parts it has."""
import json, subprocess, sys
from pathlib import Path
before, after, out = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]; work = after.parent / 'parts'; work.mkdir(exist_ok=True); FPS = 30; parts = []
def cut(folder, m, name, to):
    again = folder.with_name(folder.name + '-again')
    if (again / 'marks.json').exists() and any(x['name'] == name for x in json.loads((again / 'marks.json').read_text())['marks']): folder, m = again, json.loads((again / 'marks.json').read_text())
    k = next(x for x in m['marks'] if x['name'] == name); a, b = k['from'], k['to']; fr = m['frames']; first = max([i for i, f in enumerate(fr) if f[1] <= a] or [0]); use = [f for f in fr[first:] if f[1] < b]; txt = work / f'{to}.txt'; lines = []
    for i, (f, t) in enumerate(use): t = max(t, a); n = use[i + 1][1] if i + 1 < len(use) else b; lines.append(f"file '{(folder / f).resolve()}'\nduration {max(0.001, n - t):.4f}")
    txt.write_text('\n'.join(lines) + f"\nfile '{(folder / use[-1][0]).resolve()}'\n"); d = b - a; mp4 = work / f'{to}.mov'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(txt), '-f', 'f32le', '-ar', str(m['rate']), '-ac', '2', '-ss', f"{a - m['t0']:.4f}", '-t', f'{d:.4f}', '-i', str(folder / 'sound.f32'), '-t', f'{d:.4f}', '-vf', f'fps={FPS},scale=1280:720,setsar=1,format=yuv420p', '-af', f'afade=t=in:d=0.05,afade=t=out:st={d - 0.12:.3f}:d=0.12,aresample=48000', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-c:a', 'pcm_s16le', str(mp4)], check=True); return mp4, d, len(use)
A, B = json.loads((before / 'marks.json').read_text()), json.loads((after / 'marks.json').read_text()); t = 0; index = []
for i, k in enumerate(B['marks']):
    for tag, folder, m in (('a', before, A), ('b', after, B)): f, d, n = cut(folder, m, k['name'], f'{i:02}{tag}'); parts.append(f); index.append(f"{int(t // 60)}:{t % 60:04.1f}  {m['label']}  {k['name']}  ({n / d:.0f} fps)"); t += d
(work / 'all.txt').write_text(''.join(f"file '{p.resolve()}'\n" for p in parts))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(work / 'all.txt'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '27', '-maxrate', '1400k', '-bufsize', '2800k', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], check=True); print('\n'.join(index)); print(f'{t:.1f} s')
