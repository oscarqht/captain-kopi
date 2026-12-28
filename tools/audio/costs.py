#!/usr/bin/env python3
"""Writes outputs/game-audio/clips.md, the readable list of what was generated and what it cost."""
import json
from pathlib import Path
OUT = Path(__file__).resolve().parents[2] / 'outputs/game-audio'; l = json.loads((OUT / 'clips.json').read_text()); key = json.loads((OUT / 'listen-key.json').read_text())['sounds'] if (OUT / 'listen-key.json').exists() else {}
name = {v: k for s in key.values() for k, v in s.items()}; chosen = json.loads((OUT / 'choices.json').read_text()) if (OUT / 'choices.json').exists() else {}
said = {'succeeded': '完成', 'failed': '失敗，冇收費紀錄', 'needs_attention': '確認唔到有冇收費，照估計計入'}
rows = [f"| {k} | {c['sound']} | {name.get(k, '')} | {'2.5' if '2-5' in c['model'] else '2.0'} | {c['seconds']} | {said.get(c['status'], c['status'])} | {c['cost']:.4f}{'' if c['cost_source'].startswith('reported') or not c['cost'] else '（估計）'} |{' 已採用 |' if chosen and k in chosen.get('used', []) else ' |' if chosen else ''}" for k, c in l['clips'].items()]
(OUT / 'clips.md').write_text(f"# 片段同收費\n\n總數 **{l['total']:.4f} / {l['limit']:.0f}**。數字嚟自 Video Flow，佢冇註明貨幣。全部片段都喺 Video Flow 專案「Captain Kopi game audio」，480p。\n\n| 片段 | 聲音 | 試聽頁版本 | Seedance | 秒 | 狀態 | 收費 |{' 採用 |' if chosen else ''}\n|---|---|---|---|---|---|---|{'---|' if chosen else ''}\n" + '\n'.join(rows) + '\n'); print(l['total'], len(rows))
