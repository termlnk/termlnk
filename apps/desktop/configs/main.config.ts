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

import type { MainViteConfig } from 'electron-vite';
import type { Plugin } from 'vite';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import { mergeConfig } from 'electron-vite';
import { resolve } from 'pathe';
import { getGitHash } from '../scripts/git';
import { baseConfig, DESKTOP_ROOT } from './base.config';

const MAIN_DIR = resolve(DESKTOP_ROOT, './main/src');
const MIGRATIONS_SRC = resolve(DESKTOP_ROOT, '../../packages/database/src/migrations');
const MIGRATION_SQL = 'migration.sql';

// drizzle's migrator only reads `<migration>/migration.sql`; runtime migrations are bundled code.
const copyMigrationAssets = (): Plugin => ({
  name: 'copy-migration-assets',
  async closeBundle() {
    const dest = resolve(DESKTOP_ROOT, './dist/main/migrations');
    await rm(dest, { recursive: true, force: true });
    const entries = await readdir(MIGRATIONS_SRC, { withFileTypes: true });
    await Promise.all(entries.map(async (entry) => {
      const sql = resolve(MIGRATIONS_SRC, entry.name, MIGRATION_SQL);
      if (!entry.isDirectory() || !existsSync(sql)) {
        return;
      }
      await mkdir(resolve(dest, entry.name), { recursive: true });
      await copyFile(sql, resolve(dest, entry.name, MIGRATION_SQL));
    }));
  },
});

export default mergeConfig(baseConfig, {
  plugins: [
    copyMigrationAssets(),
  ],
  build: {
    outDir: 'dist/main',
    lib: {
      entry: resolve(MAIN_DIR, './index.ts'),
    },
    externalizeDeps: {
      exclude: [
        '@termlnk/core',
        '@termlnk/database',
        '@termlnk/rpc',
        '@termlnk/rpc-server',
        '@termlnk/network',
        '@termlnk/themes',
        '@termlnk/electron',
        '@termlnk/electron-main',
        '@termlnk/agent-core',
        '@termlnk/terminal',
        '@termlnk/electron-renderer',
        'lodash-es',
        '@modelcontextprotocol/sdk',
        '@earendil-works/pi-ai',
        '@earendil-works/pi-agent-core',
      ],
      include: [
        '@termlnk/shared',
        'ssh2',
        'cpu-features',
        'node-pty',
        'better-sqlite3',
      ],
    },
  },
  ssr: {
    external: [
      'ssh2',
      'cpu-features',
      'node-pty',
      'better-sqlite3',
    ],
  },
  define: {
    ELECTRON: true,
    GIT_COMMIT_HASH: JSON.stringify(getGitHash()),
  },
} satisfies MainViteConfig, false);
