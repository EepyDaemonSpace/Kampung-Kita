/** Builds the game rules into the one file the `town` Edge Function imports (ADR-0006). */
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  publicDir: false,
  resolve: { alias: { '@': resolve(import.meta.dirname, 'src') } },
  ssr: { noExternal: true },
  build: {
    ssr: resolve(import.meta.dirname, 'src/application/serverTown.ts'),
    outDir: 'supabase/functions/town',
    emptyOutDir: false,
    minify: false,
    rollupOptions: { output: { entryFileNames: 'rules.js' } },
  },
});
