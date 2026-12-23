// The art test page: `npm run build:art` writes dist-art/art.html
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { target: 'es2022', outDir: 'dist-art', chunkSizeWarningLimit: 3000, rollupOptions: { input: 'art.html' } } });
