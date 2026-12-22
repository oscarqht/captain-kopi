import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The build is one self-contained HTML file: open it directly, no server needed.
export default defineConfig({ base: './', assetsInclude: ['**/*.bin'], plugins: [viteSingleFile()], build: { chunkSizeWarningLimit: 9000 } });
