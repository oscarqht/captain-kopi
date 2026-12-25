import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPhotos, createShutter, develop, photoName, trouble } from '../src/photos.js';

/** As much of IndexedDB as the pictures use: two stores, and transactions that undo everything when one request fails. */
function fakeBrowser() {
  const stores = {}, s = { opened: 0, refuse: null, room: Infinity, stores };
  const later = (f) => setTimeout(f, 0);
  const database = {
    createObjectStore: (name, options) => { stores[name] = { rows: new Map(), options: options || {}, next: 1 }; },
    transaction(names) {
      const kept = names.map((n) => [n, new Map(stores[n].rows)]), t = { error: null }; let waiting = 0, dead = false;
      const abort = (e) => { dead = true; t.error = e; for (const [n, rows] of kept) stores[n].rows = rows; later(() => t.onabort?.()); };
      const ask = (work) => { const r = {}; waiting++; later(() => { if (dead) return; try { r.result = work(); r.onsuccess?.(); } catch (e) { r.error = e; abort(e); return; } if (!--waiting) later(() => !dead && !waiting && t.oncomplete?.()); }); return r; };
      t.objectStore = (n) => { const o = stores[n]; return {
        add: (value, key) => ask(() => { if (value.size > s.room) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); const id = key ?? o.next++; o.rows.set(id, o.options.keyPath ? { ...value, [o.options.keyPath]: id } : value); return id; }),
        get: (id) => ask(() => o.rows.get(id)), getAll: () => ask(() => [...o.rows.values()]), delete: (id) => ask(() => { o.rows.delete(id); }),
      }; };
      return t;
    },
  };
  s.open = () => { s.opened++; if (s.refuse) throw s.refuse; const r = {}; later(() => { r.result = database; if (!stores.pictures) r.onupgradeneeded(); r.onsuccess(); }); return r; };
  return s;
}
const about = (at, mode = 'flight') => ({ at, mode, w: 4, h: 3 });

test('pictures are listed newest first, even after the clock is put back', async () => {
  const photos = createPhotos(() => browser), browser = fakeBrowser();
  assert.deepEqual(await photos.list(), []);
  await photos.add(about(2000), 'first'); await photos.add(about(1000, 'street'), 'second');
  const list = await photos.list();
  assert.deepEqual(list.map((p) => p.mode), ['street', 'flight']);
  assert.equal(await photos.file(list[0].id), 'second');
  assert.equal(browser.opened, 1);
});

test('deleting takes the file with it and leaves the others', async () => {
  const browser = fakeBrowser(), photos = createPhotos(() => browser);
  const a = await photos.add(about(1), 'a'), b = await photos.add(about(2), 'b');
  await photos.remove(a);
  assert.deepEqual((await photos.list()).map((p) => p.id), [b]);
  assert.equal(await photos.file(a), undefined);
  assert.equal(await photos.file(b), 'b');
});

test('a picture there is no room for is not listed, and says why', async () => {
  const browser = fakeBrowser(), photos = createPhotos(() => browser);
  await photos.add(about(1), { size: 5 }); browser.room = 10;
  const e = await photos.add(about(2), { size: 11 }).then(() => null, (error) => error);
  assert.match(trouble(e), /storage is full/);
  assert.equal((await photos.list()).length, 1);
  assert.equal(browser.stores.files.rows.size, 1);
  await photos.add(about(3), { size: 9 });
  assert.equal((await photos.list()).length, 2);
});

test('storage that is refused is reported, and tried again next time', async () => {
  const browser = fakeBrowser(), photos = createPhotos(() => browser);
  browser.refuse = Object.assign(new Error('no'), { name: 'SecurityError' });
  await assert.rejects(photos.add(about(1), 'a'), (e) => /would not store/.test(trouble(e)));
  await assert.rejects(createPhotos().list()); // no IndexedDB at all, as in Node
  browser.refuse = null; await photos.add(about(1), 'a');
  assert.equal((await photos.list()).length, 1);
});

test('one press takes one picture, only while playing', () => {
  let playing = false; const shutter = createShutter(() => playing);
  shutter.press(); playing = true; assert.equal(shutter.take(), false); // pressed in a menu
  shutter.press(); assert.equal(shutter.take(), true); assert.equal(shutter.take(), false);
  shutter.press(); shutter.cancel(); assert.equal(shutter.take(), false); // the screen changed first
  shutter.press(); playing = false; assert.equal(shutter.take(), false); playing = true; assert.equal(shutter.take(), false);
});

test('a picture keeps the size it was drawn at, and its small copy the shape', async () => {
  const drawn = [], canvas = (width, height) => ({ width, height, getContext: (kind, { alpha }) => ({ drawImage: (view, x, y, w, h) => drawn.push([alpha, x, y, w, h]) }) });
  const encode = async (c, type) => new Blob([`${type} ${c.width}x${c.height}`]), read = (b) => new TextDecoder().decode(b);
  const making = develop({ width: 1920, height: 1080 }, canvas, encode);
  assert.deepEqual(drawn, [[false, 0, 0, 1920, 1080], [false, 0, 0, 480, 270]]); // at once, before the next frame replaces it
  const p = await making;
  assert.equal(read(p.file), 'image/png 1920x1080'); assert.equal(read(p.thumb), 'image/jpeg 480x270');
  assert.equal(read((await develop({ width: 200, height: 300 }, canvas, encode)).thumb), 'image/jpeg 200x300');
});

test('downloads are named after the mode and the local time', () => {
  assert.equal(photoName({ at: new Date(2026, 0, 2, 3, 4, 5).getTime(), mode: 'street' }), 'gta-singapore-street-2026-01-02-030405.png');
});
