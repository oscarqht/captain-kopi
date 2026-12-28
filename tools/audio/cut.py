"""Cutting, looping and measuring. Works on float arrays shaped (samples, channels) at SR, the rate the clips come in."""
import subprocess
import numpy as np
from scipy.signal import butter, sosfiltfilt, sosfilt, resample_poly

SR = 32000
db = lambda v: 20 * np.log10(np.maximum(v, 1e-9))

def read(path):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).reshape(-1, 2).astype(np.float64)

def write(path, x, rate='96k'):
    """MP3, the one format that every browser's decodeAudioData takes."""
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', str(path)], input=x.astype(np.float32).tobytes(), check=True)

def highpass(x, hz): return sosfiltfilt(butter(2, hz, 'highpass', fs=SR, output='sos'), x, axis=0)
def env(x, ms=10):
    """RMS level in dB for each ms-long step."""
    n = int(SR * ms / 1000); m = len(x) // n
    return db(np.sqrt((x[:m * n].reshape(m, n, -1) ** 2).mean(axis=(1, 2))))

# ---- measuring
_K = [np.array([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, 0.73248077421585]]), np.array([[1, -2, 1, 1, -1.99004745483398, 0.99007225036621]])] # BS.1770 at 48 kHz
def loudness(x):
    """Integrated loudness in LUFS, gated as in BS.1770. Sounds under 0.4 s are measured whole."""
    y = resample_poly(x, 3, 2, axis=0)
    for s in _K: y = sosfilt(s, y, axis=0)
    n, hop = 19200, 4800
    if y.shape[1] == 1: y = np.repeat(y, 2, axis=1) # heard from both speakers, as the game plays it
    if len(y) <= n: p = np.array([(y ** 2).mean(axis=0).sum()])
    else: p = np.array([(y[i:i + n] ** 2).mean(axis=0).sum() for i in range(0, len(y) - n + 1, hop)])
    l = -0.691 + 10 * np.log10(np.maximum(p, 1e-12)); k = l > -70
    if not k.any(): return -70.0
    k &= l > -0.691 + 10 * np.log10(p[k].mean()) - 10
    return float(-0.691 + 10 * np.log10(p[k].mean()))
def true_peak(x): return float(db(np.abs(resample_poly(x, 4, 1, axis=0)).max()))
def clipped(x):
    """Samples in flat runs of three or more at the ceiling: real clipping, not just a loud peak."""
    m = np.abs(x).max(); 
    if m < 0.98: return 0
    n = 0
    for c in x.T:
        run = 0
        for hit in np.abs(c) >= m * 0.9995:
            run = run + 1 if hit else 0
            if run >= 3: n += 1 if run > 3 else 3
    return n
def join(x):
    """The seam of a loop against the rest of it: step in the wave and jump in level, both 1 or less when it cannot be told apart."""
    m = x.mean(axis=1); d = np.abs(np.diff(m)); step = abs(m[0] - m[-1]) / (np.percentile(d, 99) + 1e-9)
    n = int(SR * 0.05); e = env(np.concatenate([x[-8 * n:], x[:8 * n]]), 50); whole = env(np.concatenate([x, x[:n]]), 50)
    return float(step), float(abs(e[8] - e[7]) / (np.percentile(np.abs(np.diff(whole)), 95) + 0.3))
def pitch(x, lo=60, hi=1200):
    """Median pitch of the voiced parts, by autocorrelation."""
    m = x.mean(axis=1); n = 1280; out = []
    top = np.abs(m).max()
    for i in range(0, len(m) - n, n // 2):
        w = m[i:i + n] * np.hanning(n)
        if np.sqrt((w ** 2).mean()) < top * 0.05: continue
        a = np.fft.irfft(np.abs(np.fft.rfft(w, 4 * n)) ** 2)[:n]; a = a / a[0]; z = np.flatnonzero(a < 0.2) # past the lobe around zero
        if not len(z) or z[0] >= min(SR // lo, n - 1): continue
        k = np.arange(max(SR // hi, z[0]), min(SR // lo, n - 1)); j = k[a[k].argmax()]
        if a[j] > 0.35: out.append(SR / j)
    return (float(np.median(out)), float(np.percentile(out, 10)), float(np.percentile(out, 90))) if len(out) > 3 else (0.0, 0.0, 0.0)

# ---- cutting
def fades(x, a=0.004, b=0.05):
    x = x.copy(); na, nb = min(len(x) // 2, int(SR * a)), min(len(x) // 2, int(SR * b))
    if na: x[:na] *= np.linspace(0, 1, na)[:, None]
    if nb: x[-nb:] *= np.cos(np.linspace(0, np.pi / 2, nb))[:, None] ** 2
    return x
def events(x, floor=-34, gap=0.18, least=0.05):
    """Stretches of sound [(start, end)] in seconds, split wherever it stays below the loudest moment + floor for longer than gap."""
    e = env(x); on = e > e.max() + floor; out = []; s = None; quiet = 0
    for i, v in enumerate(np.append(on, [False] * int(gap * 100 + 2))):
        if v:
            if s is None: s = i
            last = i; quiet = 0
        elif s is not None:
            quiet += 1
            if quiet > gap * 100:
                if (last + 1 - s) / 100 >= least: out.append((s / 100, (last + 1) / 100))
                s = None
    return out
def ring(x, a, b, floor=-46, rise=7):
    """Follows a sound that ended at b on through its own decay, up to silence or the next thing that happens."""
    e = env(x, 20); top = e[int(a * 50):int(b * 50) + 1].max(); i = int(b * 50); low = e[min(i, len(e) - 1)]
    while i < len(e) and e[i] > top + floor and e[i] < low + rise: low = min(low, e[i]); i += 1
    return i / 50
def piece(x, a, b, before=0.012, after=0.06): return fades(x[max(0, int((a - before) * SR)):int((b + after) * SR)], 0.004, after)
def level(x, lufs=None, peak=-1.5):
    """Brings a sound to a loudness, but never past the peak."""
    p = db(np.abs(x).max()); g = peak - p if lufs is None else min(lufs - loudness(x), peak - p)
    return x * 10 ** (g / 20)
def steady(x, seconds=0.8, most=6):
    """Irons out slow swells so that a loop does not pump."""
    n = int(SR * 0.05); p = (x ** 2).mean(axis=1); k = np.hanning(int(seconds / 0.05) | 1); k /= k.sum()
    m = len(p) // n; e = 10 * np.log10(np.convolve(np.pad(p[:m * n].reshape(m, n).mean(axis=1), len(k) // 2, 'edge'), k, 'valid') + 1e-12)
    g = np.clip(np.median(e) - e, -most, most); return x * 10 ** (np.interp(np.arange(len(x)), (np.arange(m) + 0.5) * n, g) / 20)[:, None]
def lead(x, floor=-16):
    """Drops the quiet run-up, so that a sound is heard when it is asked for."""
    e = env(x, 20); return x[max(0, int(np.argmax(e > e.max() + floor)) - 3) * SR // 50:]
def claps(x, n=2, apart=2.5):
    """The n most sudden rises and what follows each, up to the next one."""
    e = np.convolve(env(x, 50), np.ones(4) / 4, 'same'); r = np.array([e[min(len(e) - 1, i + 7)] - e[i] + 0.3 * (e[i:i + 14].max() - e.max()) for i in range(len(e) - 8)]); at = []
    for i in r.argsort()[::-1]:
        if all(abs(i - j) >= apart * 20 for j in at): at.append(int(i))
        if len(at) == n: break
    at.sort(); return [(a / 20, (at[k + 1] / 20 if k + 1 < len(at) else len(x) / SR) - 0.05) for k, a in enumerate(at)]
def loop(x, least=3.0, most=8.0, fade=0.25, edge=0.35, hush=0):
    """The stretch that joins its own beginning best, with the join already blended in. hush: how much to prefer a join in a quiet moment. Returns (loop, start, length)."""
    m = x.mean(axis=1); F = int(fade * SR); a, z = int(edge * SR), len(m) - int(edge * SR); best = (-9, 0, 0); usual = (m ** 2).mean() * F; hop = int(0.04 * SR)
    for s in range(a, max(a + 1, z - F - int(least * SR)), hop):
        w = m[s:s + F]; lo, hi = s + int(least * SR), min(z - F, s + int(most * SR))
        if hi <= lo: break
        seg = m[lo:hi + F]; N = 1 << int(np.ceil(np.log2(len(seg) + F)))
        c = np.fft.irfft(np.fft.rfft(seg, N) * np.conj(np.fft.rfft(w, N)), N)[:hi - lo]; q = np.concatenate([[0], np.cumsum(seg ** 2)]); en = q[F:F + hi - lo] - q[:hi - lo]
        r = c / np.sqrt(en * (w ** 2).sum() + 1e-12); L = np.arange(lo, hi) - s; score = r - 0.4 * np.abs(np.log10((en + 1e-9) / ((w ** 2).sum() + 1e-9))) + 0.03 * L / SR - hush * np.log10((w ** 2).sum() / usual + 1e-3); i = int(score.argmax())
        if score[i] > best[0]: best = (float(score[i]), s, int(L[i]), float(r[i]))
    _, s, L, r = best; t = np.linspace(0, 1, F)[:, None]; i, o = np.sin(t * np.pi / 2), np.cos(t * np.pi / 2); g = 1 / np.sqrt(np.maximum(0.2, i * i + o * o + 2 * i * o * max(0, r)))
    y = x[s:s + L].copy(); y[:F] = (x[s:s + F] * i + x[s + L:s + L + F] * o) * g
    return y, s / SR, L / SR
