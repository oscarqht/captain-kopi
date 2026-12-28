#!/usr/bin/env python3
"""Builds outputs/game-audio/listen.html, one file that plays every take beside today's sound and collects the choices."""
import base64, hashlib, json, subprocess
from pathlib import Path
import numpy as np
from cut import SR, db, loudness, read, write
ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'outputs/game-audio'; HERE = Path(__file__).parent
R, C, L, V = '飛行器同車', '環境聲', '短聲', '角色聲線'
SOUNDS = [('music', '配樂', '音樂', '全程背景音樂。可以剔幾段，會順次序接埋做一個長循環。', 'music'),
    ('roadster', '飛天 Roadster', R, '低沉嘅電單車式引擎，跟油門升降，後面有空曠回音。', 'ride'), ('plane', '水上飛機', R, '船長架紅色飛機。', 'plane'), ('carpet', '飛氈', R, '布料拍動，跟飛氈起伏同步。', 'ride'), ('banana', '香蕉', R, '橡膠彈跳聲。', 'ride'), ('car', '街車引擎', R, '街頭模式揸車，會轉波。', 'car'), ('squeal', '車呔尖叫', R, '急彎或者甩尾先會響。', 'loop'),
    ('wind', '風', C, '飛得越快越大聲。', 'loop'), ('water', '水面', C, '浮筒喺水上滑行。', 'loop'), ('rain', '雨', C, '落雨天氣。', 'loop'), ('thunder', '雷', C, '雷暴時，遠近大細聲唔同。', 'many'),
    ('chime', '過關鈴聲', L, '穿過金圈或者到達目的地。一下杯聲，砌成四個上行音。', 'chime'), ('stamp', '明信片印章', L, '收集到新景點。', 'one'), ('bell', '鐘聲', L, '完成航線或者任務。', 'one'), ('crash', '撞機', L, '撞到大廈，亦用於撞車。', 'one'), ('splash', '跌落水', L, '重手降落水面。', 'one'), ('touchdown', '輕輕降落', L, '平穩降落。', 'one'), ('step', '腳步', L, '街頭行路同跑步。', 'step'), ('door', '車門', L, '上車落車。', 'one'), ('horn', '響咹', L, '街車喇叭，有少少可憐。', 'one'),
    *[(f'voice-{i}', n, V, w, 'voice') for i, n, w in (('captain', 'Captain Kopi', '好老、好軟熟嘅船長。'), ('pirate', 'Pirate', '好大聲、好軟熟嘅海盜。'), ('sailor-girl', 'Sailor girl', '精靈活潑。'), ('sailor-boy', 'Sailor boy', '超級落力。'), ('ravi', 'Ravi', '乜都送得到嘅速遞員。'), ('mei', 'Mei', '負責落 kopi 單。'), ('nurul', 'Nurul', '等緊靚光線影相。'), ('uncle-lim', 'Uncle Lim', '記得呢度以前係海。'), ('zuri', 'Zuri', '跑緊第二個圈。'))]]
PICKS = json.loads((HERE / 'suggest.json').read_text()) if (HERE / 'suggest.json').exists() else {}

def facts(t):
    m = t['measured']; f = [f"{sum(x['seconds'] for x in t['files']):.1f} 秒"]
    if t['kind'] == 'voice': f.append(f"{len(t['files'])} 句")
    if t['kind'] == 'many': f.append(f"{len(t['files'])} 下")
    if 'join' in m: f.append('接口順滑' if max(m['join']) <= 1.2 else '接口可能聽到')
    if m.get('evenness', 0) > 2.5: f.append('起伏較大')
    if m.get('background', -90) > -45: f.append('原片有其他聲，已剪走')
    if m['clipped']: f.append('原片有爆音')
    return '，'.join(f)
def even(f): x = read(f); return round(float(10 ** (min(-20 - loudness(x), -2 - db(np.abs(x).max())) / 20)), 3)
def seconds(f): return round(float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)], capture_output=True, text=True).stdout), 2)
def main():
    takes = json.loads((OUT / 'takes.json').read_text()); audio, sounds, first = {}, [], None
    add = lambda n: audio.setdefault(n, base64.b64encode((OUT / 'takes' / n).read_bytes()).decode())
    click = np.zeros((SR // 2, 1)); click[SR // 10] = 0.9; write(OUT / 'takes/probe.mp3', click, '64k'); audio['probe'] = base64.b64encode((OUT / 'takes/probe.mp3').read_bytes()).decode()
    for id, name, group, when, kind in SOUNDS:
        ts = [(k, t) for k, t in takes.items() if t['sound'] == id and t.get('files')]; rows = []
        for i, (k, t) in enumerate(ts):
            for f in t['files']: add(f['file'])
            rows.append({'label': chr(65 + i), 'key': k, 'files': t['files'], 'facts': facts(t)})
        s = PICKS.get(id) or ([r['label'] for r in rows] if kind == 'music' else rows[0]['label'] if rows else 'keep'); add(f'current-{id}.mp3')
        sounds.append({'id': id, 'name': name, 'group': group, 'when': when, 'kind': kind, 'takes': rows, 'suggest': s, 'current': {'files': [{'file': f'current-{id}.mp3', 'seconds': seconds(OUT / f'takes/current-{id}.mp3'), 'gain': even(OUT / f'takes/current-{id}.mp3')}]}})
        if id == 'wind' and rows: first = rows[0]
    v = hashlib.sha1(json.dumps([[r['key'] for r in s['takes']] for s in sounds]).encode()).hexdigest()[:6]
    engine = (ROOT / 'src/vehicles/recorded.js').read_text().replace('export function', 'function')
    data = json.dumps({'version': v, 'sounds': sounds, 'wind': first, 'audio': audio}, ensure_ascii=False).replace('</', '<\\/')
    h = (HERE / 'page.html').read_text().replace('/*DATA*/', data).replace('/*ENGINE*/', engine); (OUT / 'listen.html').write_text(h)
    (OUT / 'listen-key.json').write_text(json.dumps({'version': v, 'sounds': {s['id']: {r['label']: r['key'] for r in s['takes']} for s in sounds}}, indent=1) + '\n'); print(v, f'{len(h) / 1e6:.1f} MB', {s['id']: len(s['takes']) for s in sounds})
if __name__ == '__main__': main()
