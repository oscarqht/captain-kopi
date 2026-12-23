import { mergeConfig } from 'vite';
import game from './vite.config.js';

// The design review page: a second self-contained file that sits beside the game's without touching it.
export default mergeConfig(game, { build: { emptyOutDir: false, rollupOptions: { input: 'showroom.html' } } });
