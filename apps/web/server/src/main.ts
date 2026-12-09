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

// User-self-hosted twin of apps/desktop/main: same DI container and plugins, with appRouter
// exposed over Node http + tRPC HTTP/WS adapters. Deliberately imports no @termlnk/electron* package.
//
// `tsx ./src/main.ts` fails on cross-package decorators (tsx does not follow tsconfig `extends`
// across packages); build the packages and start from `lib/es/`.

import type { Buffer } from 'node:buffer';
import { pbkdf2Sync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { AgentCorePlugin, NodeProxyFetchProvider } from '@termlnk/agent-core';
import { Core, LocaleType, LogLevel } from '@termlnk/core';
import { DatabasePlugin, IDBAdaptorService, ISecretCipherService, LocalDerivedSecretCipher, SQLiteAdaptor } from '@termlnk/database';
import { IExtensionHookService } from '@termlnk/extension';
import { ExtensionCorePlugin } from '@termlnk/extension-core';
import { IFetchProvider, NetworkPlugin } from '@termlnk/network';
import { RPCPlugin } from '@termlnk/rpc';
import { appRouter, RPCServerPlugin } from '@termlnk/rpc-server';
import { SyncPlugin } from '@termlnk/sync';
import { SyncCorePlugin } from '@termlnk/sync-core';
import { IWebServerRouterProvider, WebServerPlugin } from '@termlnk/web-server';

// Root package.json version, injected by Vite `define`.
declare const __APP_VERSION__: string;

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = join(here, '../../../..');

const configDir = process.env.TERMLNK_WEB_CONFIG_DIR ?? join(homedir(), '.config', 'termlnk-web');
const dbPath = process.env.TERMLNK_WEB_DB_PATH ?? join(configDir, 'termlnk-web.db');
const migrationsFolder = process.env.TERMLNK_WEB_MIGRATIONS_DIR
  ?? join(repoRoot, 'packages/database/src/migrations');
const bundledSkillsDir = process.env.TERMLNK_WEB_BUNDLED_SKILLS_DIR
  ?? join(repoRoot, 'packages/agent-core/src/bundled-skills');
const userSkillsDir = process.env.TERMLNK_WEB_USER_SKILLS_DIR ?? join(configDir, 'skills');

const port = Number.parseInt(process.env.TERMLNK_WEB_PORT ?? '3000', 10);
const host = process.env.TERMLNK_WEB_HOST ?? '127.0.0.1';
const staticRoot = process.env.TERMLNK_WEB_STATIC_ROOT;
const tlsCert = process.env.TERMLNK_WEB_TLS_CERT;
const tlsKey = process.env.TERMLNK_WEB_TLS_KEY;
const demo = process.env.TERMLNK_WEB_DEMO === 'true';

function resolveWebCipherKey(): Buffer {
  let password: string | undefined;

  const fileEnv = process.env.TERMLNK_MASTER_PASSWORD_FILE;
  if (fileEnv) {
    try {
      password = readFileSync(fileEnv, 'utf8')
        .replace(/^\uFEFF/, '')
        .replace(/\n$/, '');
    } catch {
      // File not readable; fall through to env var.
    }
  }

  password ??= process.env.TERMLNK_MASTER_PASSWORD;

  if (!password) {
    throw new Error(
      '[termlnk-web] TERMLNK_MASTER_PASSWORD or TERMLNK_MASTER_PASSWORD_FILE is required. '
      + 'Set one to derive a stable encryption key for the database vault.'
    );
  }

  return pbkdf2Sync(password, 'termlnk-web/v1/secret-cipher', 100_000, 32, 'sha256');
}

async function bootstrap(): Promise<void> {
  const dbAdaptor = new SQLiteAdaptor({ filename: dbPath, migrationsFolder });
  await dbAdaptor.initialize();

  const cipherKey = resolveWebCipherKey();

  const core = new Core({
    logLevel: LogLevel.INFO,
    locale: LocaleType.EN_US,
    locales: {},
  });

  core.registerPlugin(DatabasePlugin, {
    migrationsFolder,
    override: [
      [IDBAdaptorService, { useValue: dbAdaptor }],
      [ISecretCipherService, { useValue: new LocalDerivedSecretCipher(cipherKey) }],
    ],
  });
  core.registerPlugin(RPCPlugin, { configPath: configDir });
  core.registerPlugin(NetworkPlugin, {
    override: [
      [IFetchProvider, { useClass: NodeProxyFetchProvider }],
    ],
  });
  core.registerPlugin(SyncPlugin);
  core.registerPlugin(SyncCorePlugin);
  core.registerPlugin(AgentCorePlugin, {
    bundledSkillsDir,
    userSkillsDir,
    configPath: configDir,
  });
  core.registerPlugin(ExtensionCorePlugin);
  core.registerPlugin(RPCServerPlugin, { appVersion: __APP_VERSION__ });
  core.registerPlugin(WebServerPlugin, {
    port,
    host,
    staticRoot,
    tlsCert,
    tlsKey,
    demo,
    override: [
      [IWebServerRouterProvider, {
        useValue: { getRouter: () => appRouter },
      }],
    ],
  });

  core.start();

  // Lets in-flight requests finish and closes the SQLite WAL cleanly. A signal cannot be
  // refused, so `app.willQuit` is only awaited (bounded by the hook timeout), never cancels.
  let shuttingDown = false;
  const shutdown = (): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    // eslint-disable-next-line no-console
    console.log('[termlnk-web] received signal, shutting down...');
    const hooks = core.getInjector().get(IExtensionHookService);
    const announced = hooks.hasListeners('app.willQuit') ? hooks.intercept('app.willQuit', {}, {}) : Promise.resolve();
    void announced.finally(() => {
      core.dispose();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // eslint-disable-next-line no-console
  console.log(`[termlnk-web] up on http://${host}:${port}`);
}

bootstrap().catch((err) => {
  console.error('[termlnk-web] fatal bootstrap error:', err);
  process.exit(1);
});
