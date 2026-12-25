const LIST = 'pictures', FILES = 'files', SMALL = 480; // SMALL: the longer side of the copies in the gallery's list, in pixels

/** One press, one picture: of the next frame drawn, and only while somebody is playing. */
export function createShutter(playing) {
  let due = false;
  return {
    press() { due = playing(); },
    cancel() { due = false; },
    /** Asked once a frame: whether to take this one. */
    take() { const now = due && playing(); due = false; return now; },
  };
}

/**
 * A picture's PNG and its small copy, from a canvas or a bitmap. They come as bytes, because Safari stores no Blobs in a private window.
 * canvas and encode are how to make one and read it, which differ between a page and a worker. All the drawing is done before this first pauses.
 */
export async function develop(view, canvas, encode) {
  const { width: w, height: h } = view, k = Math.min(1, SMALL / Math.max(w, h));
  const print = (a, b) => { const c = canvas(Math.max(1, Math.round(a)), Math.max(1, Math.round(b))), g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(view, 0, 0, c.width, c.height); return c; };
  const full = print(w, h), small = print(w * k, h * k);
  const [file, thumb] = await Promise.all([encode(full, 'image/png'), encode(small, 'image/jpeg', 0.85)].map(async (blob) => (await blob).arrayBuffer()));
  return { file, thumb };
}

/**
 * The pictures players take. There is no server, so they stay in the player's own browser (IndexedDB). What the gallery lists,
 * with a small copy of each picture, is kept apart from the full PNGs, so opening it does not load every one of them.
 */
export function createPhotos(browser = () => indexedDB) {
  let base = null;
  const open = () => base ||= new Promise((resolve, reject) => {
    const r = browser().open('kopi.gallery', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(LIST, { keyPath: 'id', autoIncrement: true }); r.result.createObjectStore(FILES); };
    r.onsuccess = () => { const db = r.result; db.onclose = () => { base = null; }; db.onversionchange = () => { base = null; db.close(); }; resolve(db); };
    r.onerror = () => reject(r.error);
  }).catch((e) => { base = null; throw e; }); // so the next picture tries again
  /** All of it happens or none of it: no picture is ever listed without its file, or left behind without a listing. */
  const run = async (mode, work) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction([LIST, FILES], mode);
      const r = work(t.objectStore(LIST), t.objectStore(FILES));
      t.oncomplete = () => resolve(r.result); t.onabort = () => reject(t.error || r.error);
    });
  };
  return {
    /** Resolves to the new picture's id once it is safely stored. */
    add: (about, file) => run('readwrite', (list, files) => { const r = list.add(about); r.onsuccess = () => files.add(file, r.result); return r; }),
    /** The newest first, by when they were stored: the clock can be changed. */
    list: async () => (await run('readonly', (list) => list.getAll())).reverse(),
    file: (id) => run('readonly', (list, files) => files.get(id)),
    remove: (id) => run('readwrite', (list, files) => { files.delete(id); return list.delete(id); }),
  };
}

/** What a picture is called once downloaded. */
export function photoName({ at, mode }) {
  const d = new Date(at), two = (n) => String(n).padStart(2, '0');
  return `gta-singapore-${mode}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.png`;
}

/** Why a picture was not saved, for the player. */
export const trouble = (e) => (e?.name === 'QuotaExceededError' ? 'Not saved: storage is full. Delete some pictures from the gallery first.' : 'Not saved: this browser would not store the picture.');
