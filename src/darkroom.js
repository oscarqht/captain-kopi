import { develop } from './photos.js';

// Encoding a large PNG takes a tenth of a second or more. Here it does not hold up the game.
const canvas = (w, h) => new OffscreenCanvas(w, h), encode = (c, type, quality) => c.convertToBlob({ type, quality });

onmessage = async ({ data: { id, view } }) => {
  try { const p = await develop(view, canvas, encode); postMessage({ id, ...p }, [p.file, p.thumb]); } catch (e) { postMessage({ id, error: String(e) }); }
  view.close();
};

// Not every browser can do all of this in a worker: Safari cannot when the game is opened from a file. It gets no work until a trial has gone well.
(async () => develop(canvas(1, 1), canvas, encode))().then(() => postMessage({ ready: true }), () => close());
