import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// base './' => el build funciona en cualquier subcarpeta (GitHub Pages, Cloudflare Pages, etc.)
export default defineConfig({
  base: './',
  plugins: [react()],
  // versión visible en el menú (sale de package.json; la sube `npm version`)
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 5199, host: true },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 7000, // Rapier trae su WASM embebido (~2 MB gzip en total)
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60000,
  },
} as any);
