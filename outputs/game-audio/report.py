#!/usr/bin/env python3
"""Writes measurements.md from the logs beside it and the files the game ships.   report.py <old index.html> <new index.html>"""
import gzip, json, re, subprocess, sys
from pathlib import Path
O = Path(__file__).parent; L = O / 'logs'; a, b = (Path(p).read_bytes() for p in sys.argv[1:3]); g = [len(gzip.compress(x, 6)) for x in (a, b)]
names = {'play-chrome': 'Chrome 桌面', 'play-chrome-touch': 'Chrome 模擬觸控', 'play-webkit': 'WebKit 桌面', 'play-webkit-touch': 'WebKit 模擬觸控', 'play-chrome-broken': 'Chrome，錄音全部載入失敗'}
rows = []
for f, n in names.items():
    t = (L / f'{f}.txt').read_text().strip().split('\n'); s = json.loads(t[-2]); rows.append(f"| {n} | {'通過' if t[-1] == 'PASS' else '失敗'} | {'全部用合成聲' if s['broken'] else f'25 / 25' if not s['never'] else '缺 ' + ', '.join(s['never'])} | {s['loudest']:.2f} | {s['sounds_ready_ms']} |")
loud = [r.split() for r in (L / 'loudness.txt').read_text().strip().split('\n')[1:]]; start = {m[0]: json.loads(m[1]) for m in re.findall(r'^(old|new) median (\{.*\})$', (L / 'startup.txt').read_text(), re.M)}
files = subprocess.run([sys.executable, str(O / 'measure.py')], capture_output=True, text=True, check=True).stdout
S = lambda k, u='': f"{start['old'][k]:g}{u} | {start['new'][k]:g}{u}"
(O / 'measurements.md').write_text(f"""# 聲音量度

## 檔案大小

- 遊戲頁由 {len(a):,} 變做 {len(b):,} bytes，增加 **{(len(b) - len(a)) / 1e6:.2f} MB**（上限 3 MB）。gzip 之後增加 {(g[1] - g[0]) / 1e6:.2f} MB。

## 啟動

Chrome，兩個版本輪流各開 {(L / 'startup.txt').read_text().count('new {')} 次，取中位數。

| | 以前 | 而家 |
|---|---|---|
| 頁面讀完 | {S('inside', ' ms')} |
| 可以玩 | {S('ready', ' ms')} |
| 撳開始後兩秒內最長一格 | {S('longest', ' ms')} |
| 同一段時間嘅格數 | {S('frames')} |
| 超過 50 ms 嘅格 | {S('slow')} |

## 真實試玩

每個設定都由遊戲自己觸發聲音，再量最後輸出。1.00 或以上先會爆音。「錄音就緒」由撳開始計。

| 設定 | 結果 | 響過嘅錄音 | 最大峰值 | 錄音就緒 ms |
|---|---|---|---|---|
{chr(10).join(rows)}

## 前後響度

同一條油門曲線、同一段字離線渲染。`car`、`plane`、`bell`、`chime` 係你揀咗保留嘅合成聲。

| 聲音 | 以前 LUFS | 而家 LUFS | 而家峰值 dBTP | 爆音樣本 |
|---|---|---|---|---|
{chr(10).join(f'| {r[0]} | {r[1]} | {r[2]} | {r[5]} | {r[6]} |' for r in loud)}

## 遊戲用嘅檔案

壓成 MP3 之後再解碼量度。接口用 Chrome 同 WebKit 實測嘅兩種解碼偏移，取較差嗰個。

{files}""")
print((O / 'measurements.md').read_text()[:1500])
