/**
 * Loads the recordings and says which are ready. sounds: { id: { url, pieces: [[from, to], ...] } }.
 * A sound that is not in the list, does not load or takes too long counts as missing, and whoever asked plays the synthesised version.
 */
export function createTakes(sounds = {}, { patience = 6000 } = {}) {
  const state = {}, waiting = {}, queue = Object.keys(sounds); for (const id in sounds) state[id] = 'loading';
  const settle = (id, pieces) => { if (state[id] !== 'loading') return; state[id] = pieces || null; for (const f of waiting[id] || []) f(state[id]); delete waiting[id]; };
  const bytes = async (url) => { if (url.startsWith('data:')) { const s = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer; } const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r.arrayBuffer(); }; // a page opened from disk cannot fetch
  return {
    /** Decodes them one after another, so that starting stays smooth: in the order given, but whatever is wanted at once goes first. */
    async load(ctx) {
      const late = setTimeout(() => { for (const id in state) settle(id, null); }, patience);
      while (queue.length) { const id = queue.shift(), { url, pieces } = sounds[id]; try { const buffer = await ctx.decodeAudioData(await bytes(url)); settle(id, pieces.map(([from, to]) => ({ buffer, from, to }))); } catch (e) { console.warn(`Sound "${id}" did not load; using the synthesised one.`, e); settle(id, null); } }
      clearTimeout(late);
    },
    /** The pieces of a recording, or null while there is none. */
    get: (id) => (Array.isArray(state[id]) ? state[id] : null),
    loading: (id) => state[id] === 'loading',
    /** Calls back once it is known, now or later: with the pieces, or with null when the synthesised version has to do. first: somebody is waiting to hear it. */
    when(id, f, first = false) { if (state[id] !== 'loading') { f(state[id] || null); return; } (waiting[id] ||= []).push(f); const i = queue.indexOf(id); if (first && i > 0) queue.unshift(...queue.splice(i, 1)); },
  };
}
