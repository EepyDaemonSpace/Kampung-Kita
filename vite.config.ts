import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { resolve } from 'node:path';
import { pwa } from './vite-plugins/pwa.ts';

export default defineConfig(({ mode }) => ({
  base: './',
  // the single-file build runs from disk, where a manifest and service worker cannot work
  publicDir: mode === 'single' ? false : 'public',
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [
    react(),
    ...(mode === 'single' ? [viteSingleFile()] : [pwa(resolve(import.meta.dirname, 'public'))]),
  ],
  optimizeDeps: { entries: ['index.html'] },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    emptyOutDir: true,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
}));
