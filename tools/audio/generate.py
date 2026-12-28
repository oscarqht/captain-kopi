#!/usr/bin/env python3
"""Generates the clips in clips.py with Video Flow, a Seedance studio on this computer, and keeps count of what they cost.

  generate.py [--round r1] [--only id,id] [--takes n] [--dry]

Every paid clip goes through the studio's own project chat: a proposal is made, its settings are checked against clips.py and the budget, and only then is it confirmed.
Running it again is safe: each proposal has a fixed id and can be confirmed once. It refuses to confirm anything that could take the total over LIMIT.
"""
import argparse, json, os, time, urllib.error, urllib.request, uuid
from pathlib import Path
from clips import CLIPS, S25

BASE = os.environ.get('VIDEO_FLOW', 'http://100.99.123.84:3400')
ROOT = Path(__file__).resolve().parents[2]; RAW = ROOT / '.raft/game-audio/raw'; LEDGER = ROOT / 'outputs/game-audio/clips.json'
LIMIT, BUSY = 60.0, 8
RATE = {S25: 10.7e-6}; TOKENS = 10200  # price of a token (7e-6 for Seedance 2.0) and tokens a second at 480p, from Video Flow's own history

def call(method, path, body=None, raw=False, wait=180):
    r = urllib.request.Request(BASE + path, method=method, data=None if body is None else json.dumps(body).encode(), headers={'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=wait) as f: return f.read() if raw else json.loads(f.read() or b'null')
    except urllib.error.HTTPError as e: raise SystemExit(f'{method} {path}: {e.code} {e.read()[:300].decode(errors="replace")}') if not raw else e
def guess(model, seconds): return RATE.get(model, 7e-6) * TOKENS * seconds
def load(): return json.loads(LEDGER.read_text()) if LEDGER.exists() else {'project': None, 'limit': LIMIT, 'clips': {}}
def save(l):
    l['total'] = round(sum(c['cost'] for c in l['clips'].values()), 4); LEDGER.parent.mkdir(parents=True, exist_ok=True); LEDGER.write_text(json.dumps(l, indent=1, ensure_ascii=False) + '\n')

def submit(l, name, sound, secs, prompt, model, takes):
    """One proposal, checked and confirmed. Returns the ledger keys of its clips."""
    base = f"/api/projects/{l['project']}/chat"; plan = {'kind': 'video', 'prompt': prompt, 'count': takes, 'model': model, 'resolution': '480p', 'ratio': '1:1', 'duration': secs, 'generate_audio': True, 'looping': False}
    for n in range(3): # the assistant sometimes answers without a proposal; asking again costs nothing in clips
        turn = call('POST', base, {'id': str(uuid.uuid5(uuid.UUID(l['project']), f'{name}/{n}')), 'refs': [],
            'text': f"New, unrelated video. Do not use any references. Propose one video generation now, without questions: model {model}, 480p, ratio 1:1, {secs} seconds, audio on, not looping, {takes} variation(s). Use this prompt word for word:\n\n{prompt}"})
        if turn['state'] in ('review', 'submitted') and (turn.get('plan') or {}).get('kind') == 'video': break
        print(f"{name}: no proposal ({turn['state']}: {(turn.get('reply') or '')[:140]})", flush=True)
    else: return []
    if turn['state'] == 'review':
        if turn['plan'] != plan or turn.get('inputs'): turn = call('POST', f"{base}/{turn['id']}", {'op': 'edit', 'revision': turn['revision'], 'plan': plan, 'refs': []})
        if turn['state'] != 'review' or turn['plan'] != plan or turn.get('inputs'): print(f'{name}: the proposal does not match, left unconfirmed'); return []
        turn = call('POST', f"{base}/{turn['id']}", {'op': 'confirm', 'revision': turn['revision']})
    keys = []
    for i, job in enumerate(turn.get('jobs') or [], 1):
        k = f'{name}-{i}'; keys.append(k); l['clips'].setdefault(k, {'sound': sound, 'task': job['id'], 'model': model, 'seconds': secs, 'status': 'queued', 'cost': guess(model, secs), 'cost_source': 'estimate before the clip finished'})
    save(l); return keys

def settle(l, key, tasks):
    """Brings one ledger line up to date. True once there is nothing more to wait for."""
    c = l['clips'][key]; t = tasks.get(c['task'])
    if not t: return False
    c['status'] = t['status']
    if t['status'] in ('failed', 'cancelled', 'expired', 'needs_attention'):
        c['error'] = (t.get('error') or '')[:300]
        if t['status'] == 'failed': c['cost'], c['cost_source'] = 0, 'failed, no usage reported' # the others keep their estimate: they may have been charged
        return True
    if t['status'] != 'succeeded': return False
    use, cost = t.get('usage') or {}, t.get('cost') or {}; used = use.get('completion_tokens') or use.get('output_tokens')
    if used: c['tokens'] = used
    if isinstance(cost.get('amount'), (int, float)): c['cost'], c['cost_source'] = cost['amount'], 'reported by Video Flow'
    elif used: c['cost'], c['cost_source'] = RATE.get(c['model'], 7e-6) * used, 'estimated from tokens'
    f = RAW / f'{key}.mp4'
    if not f.exists():
        try: b = call('GET', f"/api/projects/{l['project']}/videos/{c['task']}", raw=True)
        except OSError: return False
        if not isinstance(b, bytes): return False # still being saved
        RAW.mkdir(parents=True, exist_ok=True); f.write_bytes(b)
    return True

def main():
    a = argparse.ArgumentParser(); a.add_argument('--round', default='r1'); a.add_argument('--only'); a.add_argument('--takes', type=int); a.add_argument('--dry', action='store_true'); a = a.parse_args()
    l = load(); jobs = []
    for id, (secs, prompt, plan) in CLIPS.items():
        if a.only and id not in a.only.split(','): continue
        for model, takes in plan[:1] if a.takes else plan: jobs.append((f"{id}-{a.round}{'b' if model == S25 else ''}", id, secs, prompt, model, a.takes or takes))
    todo = [j for j in jobs if f'{j[0]}-1' not in l['clips']]; need = sum(guess(j[4], j[2]) * j[5] for j in todo)
    print(f"{sum(j[5] for j in todo)} new clips, about {need:.2f}; spent {l.get('total', 0):.2f} of {LIMIT}")
    if a.dry: return
    if not l['project']: l['project'] = call('POST', '/api/projects', {})['id']; save(l)
    call('PATCH', f"/api/projects/{l['project']}", {'name': 'Captain Kopi game audio'})
    wait = [k for k, c in l['clips'].items() if not c.get('done')]; save(l)
    while todo or wait:
        if wait:
            tasks = {t['id']: t for t in call('GET', f"/api/projects/{l['project']}/tasks?include_trash=1")['tasks']}
            for k in list(wait):
                if settle(l, k, tasks): c = l['clips'][k]; c['done'] = True; wait.remove(k); print(f"{k}: {c['status']} {c['cost']:.4f} {c.get('error', '')}", flush=True)
            save(l)
        while todo and len(wait) + todo[0][5] <= BUSY:
            j = todo[0]
            if l['total'] + guess(j[4], j[2]) * j[5] > LIMIT: print(f'stopping: {j[0]} could pass the limit'); todo = []; break
            todo.pop(0); wait += submit(l, *j)
        if wait: time.sleep(6)
    save(l); print(f"total {l['total']:.4f} of {LIMIT}")

if __name__ == '__main__': main()
