/**
 * Copyright 2026-present Termlnk
 *
 * Licensed under the PolyForm Noncommercial License 1.0.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://polyformproject.org/licenses/noncommercial/1.0.0
 *
 * Use of this software for any commercial purpose is prohibited.
 * The software is provided "AS IS", WITHOUT WARRANTY OR CONDITION OF ANY KIND,
 * either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import svgr from 'vite-plugin-svgr';

const __dirname = dirname(fileURLToPath(import.meta.url));

// apps/web/renderer/package.json stays at 0.0.0 (apps don't publish); the real version lives at the repo root.
const rootPkg = JSON.parse(
  readFileSync(resolve(__dirname, '../../../package.json'), 'utf-8')
) as { version: string };

// Mirrors apps/desktop/configs/renderer.config.ts. `base: '/'` because web-server serves the SPA from the domain root.
export default defineConfig({
  base: '/',
  resolve: {
    // Mobile pins react to 19.2.3 (RN renderer assertion); under pnpm hoisted mode
    // the redi(react@19.2.3) variant may get hoisted to the root, causing redi to
    // require its nested 19.2.3 copy while web code uses the root 19.2.6 — two
    // React instances, null dispatcher, hook crash. Dedupe forces a single copy.
    dedupe: ['react', 'react-dom'],
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
  },
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version),
  },
  plugins: [
    tailwindcss(),
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    svgr({
      include: /\.svg(?:\?(?:react|import).*)?$/,
    }),
    react(),
  ],
  css: {
    modules: {
      localsConvention: 'camelCaseOnly',
      generateScopedName: 'termlnk:[local]',
    },
  },
  server: {
    port: 5179,
    // Dev only: tRPC / auth endpoints live on the termlnk-web server (port 3000). In production
    // web-server serves the SPA from the same origin.
    proxy: {
      '/__termlnk-web': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: false,
      },
      '/trpc': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: false,
      },
      '/trpc-ws': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: false,
        ws: true,
      },
    },
  },
});
