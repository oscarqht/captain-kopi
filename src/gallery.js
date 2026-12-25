import './gallery.css';
import Darkroom from './darkroom.js?worker&inline';
import { createPhotos, develop, photoName, trouble } from './photos.js';

const $ = (id) => document.getElementById(id), MODES = { flight: 'Flight Mode', street: 'Street Mode' };
const when = new Intl.DateTimeFormat('en-SG', { dateStyle: 'medium', timeStyle: 'short' }), caption = (p) => `${MODES[p.mode]}, ${when.format(p.at)}`;

const address = (bytes, type) => URL.createObjectURL(new Blob([bytes], { type }));

/** Turns what is on a canvas at this moment into files: in a worker (darkroom.js) once that has shown it can, until then right here. */
function createDarkroom() {
  const waiting = new Map(); let worker, ready = false, last = 0;
  try {
    worker = new Darkroom();
    worker.onmessage = ({ data: { id, error, ...p } }) => { if (!id) { ready = true; return; } const w = waiting.get(id); waiting.delete(id); if (error) w.reject(new Error(error)); else w.resolve(p); };
    worker.onerror = () => { ready = false; for (const w of waiting.values()) w.reject(new Error('The worker stopped')); waiting.clear(); };
  } catch { /* no workers: here, then */ }
  const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), blobOf = (c, type, quality) => new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be encoded'))), type, quality));
  return async (canvas) => {
    if (!ready) return develop(canvas, canvasOf, blobOf);
    const view = await createImageBitmap(canvas), id = ++last; // copied before this first pause
    return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker.postMessage({ id, view }, [view]); });
  };
}

/**
 * Takes the pictures and shows them. The gallery is a dialog over whichever screen it was opened from, so that screen, and a paused
 * game behind it, are just as they were once it closes. fresh() keeps a double tap from pressing what comes up under it.
 */
export function createGallery({ fresh }) {
  const photos = createPhotos(), picture = createDarkroom(), box = $('gallery'), grid = $('gaGrid'), view = $('gaView'), img = view.querySelector('img'), save = $('gaSave'), note = $('note');
  const s = { open: false }; let pics = [], at = -1, asking = false, turn = 0, opener = null, noteT = 0; // at: the picture shown full size, -1 for the list. turn: counts what was asked for, so a slow answer cannot replace a later one

  const tell = (text, bad = false) => { note.textContent = text; note.classList.toggle('bad', bad); note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), bad ? 5000 : 1800); };
  const say = (text) => { $('gaSay').textContent = text; };
  const drop = (url) => url.startsWith('blob:') && setTimeout(() => URL.revokeObjectURL(url), 10000); // a download may still be reading it
  const empty = () => { for (const i of grid.querySelectorAll('img')) drop(i.src); grid.replaceChildren(); };

  // ------------------------------------------------ the list
  function tiles() {
    empty(); $('gaNone').hidden = !!pics.length;
    pics.forEach((p, i) => { const li = document.createElement('li'), b = document.createElement('button'), t = document.createElement('img'), c = document.createElement('span'); t.src = address(p.thumb, 'image/jpeg'); t.alt = ''; c.textContent = caption(p); b.append(t, c); b.onclick = () => show(i); li.append(b); grid.append(li); });
  }
  async function load() {
    const mine = ++turn;
    try { const all = await photos.list(); if (mine !== turn || !s.open) return; pics = all; tiles(); say(''); }
    catch { if (mine !== turn || !s.open) return; pics = []; empty(); $('gaNone').hidden = true; say('This browser is not letting the game keep pictures here. That can happen in a private window, or when the game is opened straight from a file.'); }
  }
  const back = () => { const was = at; turn++; at = -1; ask(false); drop(img.src); img.removeAttribute('src'); view.hidden = true; $('gaList').hidden = false; (grid.children[was]?.firstElementChild || $('gaClose')).focus(); };

  // ------------------------------------------------ one picture
  async function show(i) {
    const p = pics[i], mine = ++turn; at = i; $('gaList').hidden = true; view.hidden = false; ask(false); say(''); drop(img.src); img.removeAttribute('src'); save.removeAttribute('href');
    $('gaAbout').textContent = caption(p); $('gaCount').textContent = `${i + 1} of ${pics.length}, ${p.w} × ${p.h}`; $('gaPrev').disabled = !i; $('gaNext').disabled = i === pics.length - 1;
    if (!view.contains(document.activeElement) || document.activeElement.disabled) $('gaBack').focus();
    try { const file = await photos.file(p.id); if (mine !== turn) return; if (!file) throw new Error('gone'); img.alt = `Picture from ${caption(p)}`; img.src = save.href = address(file, 'image/png'); save.download = photoName(p); }
    catch { if (mine === turn) say('This picture could not be opened.'); }
  }
  const step = (d) => { if (pics[at + d]) show(at + d); };
  function ask(on) { if (on === asking) return; asking = on; $('gaAsk').hidden = !on; $('gaBar').hidden = on; (on ? $('gaKeep') : $('gaDelete')).focus(); }
  async function remove() {
    const p = pics[at]; ask(false);
    try { await photos.remove(p.id); } catch { say('This picture could not be deleted.'); return; }
    if (!s.open) return; pics = pics.filter((q) => q.id !== p.id); tiles();
    if (at >= 0) { if (pics.length) show(Math.min(at, pics.length - 1)); else back(); }
    say('Picture deleted.');
  }

  // ------------------------------------------------ opening, closing, keys
  const up = () => { if (asking) ask(false); else if (at >= 0) back(); else box.close(); };
  const columns = () => getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  /** While it is open every key is the gallery's, wherever the focus is: Esc must not reach the paused game behind it. */
  const key = (e) => {
    e.stopPropagation(); if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) up(); return; }
    const across = { ArrowLeft: -1, ArrowRight: 1 }[e.code], down = { ArrowUp: -1, ArrowDown: 1 }[e.code]; if (asking) return;
    if (at >= 0) { if (across) step(across); else if (e.code === 'Delete' && !e.repeat) ask(true); return; }
    if (!across && !down) return; const all = [...grid.children].map((li) => li.firstElementChild), i = all.indexOf(document.activeElement), to = i < 0 ? all[0] : all[i + (across || down * columns())];
    if (to) { e.preventDefault(); to.focus(); }
  };
  for (const b of document.querySelectorAll('[data-gallery]')) b.onclick = async () => { opener = b; s.open = true; fresh(); addEventListener('keydown', key, true); box.showModal(); $('gaClose').focus(); await load(); };
  $('gaClose').onclick = () => box.close(); $('gaBack').onclick = back; $('gaPrev').onclick = () => step(-1); $('gaNext').onclick = () => step(1);
  $('gaDelete').onclick = () => ask(true); $('gaKeep').onclick = () => ask(false); $('gaSure').onclick = remove;
  box.oncancel = (e) => { e.preventDefault(); up(); }; // a phone's back gesture
  box.onclose = () => { removeEventListener('keydown', key, true); if (at >= 0) back(); s.open = false; turn++; empty(); pics = []; $('gaNone').hidden = true; say(''); fresh(); opener?.focus(); };

  /** Take what is on the canvas now, and call it a picture. The copying is done before this returns; the rest happens beside the game. */
  s.shoot = async (canvas, mode) => {
    try {
      const about = { at: Date.now(), mode, w: canvas.width, h: canvas.height }, { file, thumb } = await picture(canvas);
      await photos.add({ ...about, thumb }, file);
      tell('Saved to gallery'); if (s.open && at < 0) load();
    } catch (e) { console.warn(e); tell(trouble(e), true); }
  };
  return s;
}
