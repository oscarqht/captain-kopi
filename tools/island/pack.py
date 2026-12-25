"""The files the game loads. Everything but the pictures is squeezed with raw deflate, so it is small on any web server."""
import io, zlib
from common import *
from ground import PX2, webp
from PIL import Image

HALF = 2                                       # units to the metre in outlines
VALUE = {88: 0, 170: 1, 205: 2, 236: 3, 255: 4, 45: 5}   # how dark a line on the ground is; src/island/worker.js has the same list. 45 is too faint to show: it only keeps trees away


def squeeze(b): z = zlib.compressobj(9, zlib.DEFLATED, -15, 9); return z.compress(bytes(b)) + z.flush()


def even(b): return b + b"\0" * (len(b) % 2)


def rings(shapes, cx, cz):
    """Outlines as steps from point to point, all the x first and then all the z: that squeezes best."""
    X, Z = [], []
    for c in shapes:
        q = np.round((np.asarray(c, float)[:, :2] - (cx, cz)) * HALF).astype(int); d = np.vstack([q[:1], np.diff(q, axis=0)]); X.append(d[:, 0]); Z.append(d[:, 1])
    if not X: return b""
    a = np.concatenate(X + Z); assert np.abs(a).max() < 32768, "an outline reaches too far"
    return a.astype("<i2").tobytes()


def vectors(cx, cz, solid, ghosts, lines, decks, streets=()):
    """solid: [(outline, kind, height, start)]. ghosts: the same for buildings the game draws already, only to fly into. lines: [(points, width, value)]. decks: [(points, width, [h0, h, h1])]. streets: see roads.py."""
    out = struct.pack("<5I", len(solid), len(ghosts), len(lines), len(decks), len(streets))
    for group in (solid, ghosts):
        out += even(bytes(len(c) for c, *_ in group) + bytes(k for _, k, _, _ in group)) + np.array([[round(h * 10), round(m * 10)] for *_, h, m in group], "<u2").tobytes() + rings([c for c, *_ in group], cx, cz)
    out += even(bytes(min(255, round(w * 4)) for _, w, _ in lines) + bytes(VALUE[v] for *_, v in lines)) + np.array([len(c) for c, *_ in lines], "<u2").tobytes() + rings([c for c, *_ in lines], cx, cz)
    out += even(bytes(min(255, round(w * 4)) for _, w, _ in decks)) + np.array([[len(c), *(round(v * 10) for v in h)] for c, _, h in decks], "<u2").tobytes() + rings([c for c, *_ in decks], cx, cz)
    return out + traffic(streets, cx, cz)


def traffic(streets, cx, cz):
    """Streets for the cars, in tenths of a metre. One column after another, as steps from point to point."""
    if not streets: return b""
    B = lambda f: bytes(int(f(s)) for s in streets); out = b""
    for f in (lambda s: s["cls"] | s["round"] << 4 | s["sink"][0] << 5 | s["sink"][1] << 6, lambda s: s["speed"] // 5, lambda s: s["ahead"] | s["back"] << 4, lambda s: s["sig"][0], lambda s: s["sig"][1], lambda s: round(s["stop"][0] * 10), lambda s: round(s["stop"][1] * 10), lambda s: s["deep"][0] | s["deep"][1] << 4): out += B(f)
    out += np.array([len(s["p"]) for s in streets], "<u2").tobytes(); X, Z, H = [], [], []
    for s in streets: q = np.round(np.asarray(s["p"], float) * 10).astype(int); q[:, :2] -= round(cx * 10), round(cz * 10); d = np.vstack([q[:1], np.diff(q[:, :], axis=0)]); X.append(d[:, 0]); Z.append(d[:, 1]); H.append(q[:, 2])
    a = np.concatenate(X + Z); h = np.concatenate(H); assert np.abs(a).max() < 32768 and h.max() < 256, "a street reaches too far"
    return out + a.astype("<i2").tobytes() + h.astype(np.uint8).tobytes()


def sheet(green, shore, shade, earth):
    """Four grey pictures on one page. Kept grey, so that WebP does not blur one into another."""
    a = np.zeros((PX2 * 2, PX2 * 2), np.uint8); a[:PX2, :PX2], a[:PX2, PX2:], a[PX2:, :PX2], a[PX2:, PX2:] = green, shore, shade, earth
    return a


def container(picture, body): b = squeeze(body); return b"KSG1" + struct.pack("<2I", len(picture), len(b)) + picture + b
