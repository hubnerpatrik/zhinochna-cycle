import { defineConfig } from 'vite';
import { preloadChunks } from './scripts/preload-chunks.js';

export default defineConfig({
  plugins: [preloadChunks()],
});
