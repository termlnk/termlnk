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

import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createServer, loadEnv } from 'vite';
import { createNodeImportMeta, ESModulesEvaluator, ModuleRunner } from 'vite/module-runner';

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(here, '..');
const entry = resolve(projectRoot, 'src/main.ts');

// Copy .env files into process.env; the empty prefix makes loadEnv expose TERMLNK_* and not just VITE_*.
const mode = process.env.NODE_ENV ?? 'development';
const envFromFiles = loadEnv(mode, projectRoot, '');
for (const [key, value] of Object.entries(envFromFiles)) {
  // Real environment variables win so CI / docker overrides keep working.
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}

async function main() {
  const server = await createServer({
    configFile: resolve(projectRoot, 'vite.config.ts'),
    root: projectRoot,
    // Vite only transforms modules here; main.ts owns the HTTP port.
    server: { middlewareMode: true },
    appType: 'custom',
  });

  const runner = new ModuleRunner(
    {
      transport: {
        async invoke(data) {
          return server.environments.ssr.hot.handleInvoke(data);
        },
      },
      createImportMeta: createNodeImportMeta,
      // Re-evaluating modules would tear down the live tRPC listener; restart instead.
      hmr: false,
    },
    new ESModulesEvaluator()
  );

  const shutdown = async () => {
    try {
      await runner.close();
    } catch {
      // The entry's own dispose chain may already have closed the runner.
    }
    await server.close();
  };

  const exitAfterShutdown = (code) => {
    void shutdown().then(() => process.exit(code));
  };

  process.on('SIGINT', () => exitAfterShutdown(0));
  process.on('SIGTERM', () => exitAfterShutdown(0));
  process.on('uncaughtException', (err) => {
    console.error('[termlnk-web bootstrap] uncaught:', err);
    exitAfterShutdown(1);
  });

  try {
    await runner.import(entry);
  } catch (err) {
    console.error('[termlnk-web bootstrap] failed to load entry:', err);
    await shutdown();
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[termlnk-web bootstrap] failed to start:', err);
  process.exit(1);
});
