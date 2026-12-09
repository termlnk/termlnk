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
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const rootPkg = JSON.parse(
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../package.json'), 'utf-8')
) as { version: string };

export default defineConfig({
  plugins: [
    react(),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version),
  },
  build: {
    ssr: 'src/main.ts',
    outDir: 'dist',
    target: 'node24',
    rollupOptions: {
      // .mjs forces ESM regardless of whether a package.json type:module sits
      // above; the runtime image runs `node dist/main.mjs` from a bare /app.
      output: {
        entryFileNames: 'main.mjs',
        chunkFileNames: '[name].mjs',
      },
    },
  },
  ssr: {
    noExternal: [/^@termlnk\//, /^@noble\//],
    external: [
      'better-sqlite3',
      'node-pty',
      'ssh2',
      'cpu-features',
    ],
  },
  resolve: {
    conditions: ['node', 'import'],
    alias: [
      // Their package.json `main` points at CJS (and @xterm/headless's `module` path doesn't
      // exist); named imports from that CJS fail under the SSR ModuleRunner, so use the ESM build.
      {
        find: /^@xterm\/headless$/,
        replacement: '@xterm/headless/lib-headless/xterm-headless.mjs',
      },
      {
        find: /^@xterm\/addon-serialize$/,
        replacement: '@xterm/addon-serialize/lib/addon-serialize.mjs',
      },
    ],
  },
});
