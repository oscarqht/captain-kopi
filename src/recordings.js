import index from './data/audio/index.json';

/** The recorded sounds: where each file is and where its pieces begin and end, in seconds. tools/audio/bake.py makes them. In the build they are part of the page. */
const files = import.meta.glob('./data/audio/*.mp3', { eager: true, query: '?url', import: 'default' });
export const RECORDINGS = Object.fromEntries(Object.entries(index).map(([id, pieces]) => [id, { url: files[`./data/audio/${id}.mp3`], pieces }]));
