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
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, isAbsolute, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { is } from '@electron-toolkit/utils';
import { AgentCorePlugin, NodeProxyFetchProvider } from '@termlnk/agent-core';
import { Core, ILogService, IUpdaterService, LocaleType, LogLevel } from '@termlnk/core';
import { ConfigRepository, DatabasePlugin, IDBAdaptorService, ISecretCipherService, migrateLegacySafeStorageSecrets, SQLiteAdaptor } from '@termlnk/database';
import { ElectronPlugin } from '@termlnk/electron';
import { createSafeStorageCipher, ElectronMainPlugin, FileDialogService, MockUpdaterService } from '@termlnk/electron-main';
import { IExtensionStateService, IExtensionStorageService } from '@termlnk/extension';
import { ExtensionCorePlugin } from '@termlnk/extension-core';
import { IFetchProvider, NetworkPlugin } from '@termlnk/network';
import { RPCPlugin } from '@termlnk/rpc';
import { IFileDialogService, RPCServerPlugin } from '@termlnk/rpc-server';
import { SyncPlugin } from '@termlnk/sync';
import { SyncCorePlugin } from '@termlnk/sync-core';
import { termlnkDark } from '@termlnk/themes';
import { app, ipcMain, protocol } from 'electron';
import { dirname, join, relative } from 'pathe';
import { enUS, jaJP, koKR, zhCN, zhTW } from './locales';
import { fixProcessPath } from './shell-path';

// Loads apps/desktop/.env in unpackaged runs: Vite's `define` doesn't rewrite `process.env.*`
// in Node-target main bundles, and dotenv is not a runtime dependency.
function loadDotenv(): void {
  if (app.isPackaged) {
    return;
  }
  const envPath = resolve(process.cwd(), '.env');
  let content: string;
  try {
    content = readFileSync(envPath, 'utf-8');
  } catch {
    return;
  }
  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eq = line.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith('\'') && value.endsWith('\'')))) {
      value = value.slice(1, -1);
    }
    // Shell-provided values win over .env so `TERMLNK_X=... pnpm dev` overrides the file.
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotenv();

// Must run before any child-process spawning (PTY, MCP stdio, etc.)
fixProcessPath();

// Must run before app.whenReady(); covers Windows/Linux fork-per-launch and CLI launches
// uniformly (macOS LaunchServices already dedupes GUI launches).
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}

// Renderer awaits this during Core creation so the initial theme matches the persisted
// preference (no mid-boot flash). Registered before app.whenReady so the channel exists before
// any window loads; resolves only after DatabasePlugin + core.start() bind ConfigRepository.
const BOOT_UI_CONFIG_CHANNEL = 'termlnk:boot-ui-config';
let bootConfigResolve!: (repo: ConfigRepository) => void;
let bootConfigReject!: (err: unknown) => void;
const bootConfigReadyPromise = new Promise<ConfigRepository>((resolve, reject) => {
  bootConfigResolve = resolve;
  bootConfigReject = reject;
});

ipcMain.handle(BOOT_UI_CONFIG_CHANNEL, async () => {
  try {
    const repo = await bootConfigReadyPromise;
    return await repo.get('ui.config');
  } catch (err) {
    console.error('[boot-ui-config] failed:', err);
    return null;
  }
});

// Must be set before app.whenReady() per Chromium requirements.
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

app.on('window-all-closed', () => {
  app.quit();
});

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      bypassCSP: true,
    },
  },
  {
    scheme: 'termlnk-ext',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

const appRoot = dirname(fileURLToPath(import.meta.url));
const migrationsFolder = is.dev
  ? join(appRoot, '../../../../packages/database/src/migrations')
  : join(appRoot, 'migrations');
const configDir = join(homedir(), '.config', 'termlnk');
const dbPath = join(configDir, 'termlnk.db');
const dbAdaptor = new SQLiteAdaptor({ filename: dbPath, migrationsFolder });

const rendererDir = join(appRoot, '../renderer');

// Dev → ELECTRON_RENDERER_URL (localhost); prod → app:// served by the handler below.
const url = is.dev && process.env.ELECTRON_RENDERER_URL ? process.env.ELECTRON_RENDERER_URL : 'app://termlnk/';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

function resolveExtensionAssetPath(
  requestURL: string,
  storageService: IExtensionStorageService
): string | null {
  const parsed = new URL(requestURL);
  const extensionId = parsed.hostname;
  if (!extensionId) {
    return null;
  }
  let relativePath = '';
  try {
    relativePath = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
  } catch {
    return null;
  }
  if (!relativePath) {
    return null;
  }
  return storageService.resolveExtensionFilePath(extensionId, relativePath);
}

function withAsarEnabled<T>(fn: () => Promise<T>): Promise<T> {
  const prev = (process as any).noAsar;
  (process as any).noAsar = false;
  return fn().finally(() => {
    (process as any).noAsar = prev;
  });
}

function resolveRendererAssetPath(requestURL: string): string | null {
  const { hostname, pathname } = new URL(requestURL);
  if (hostname !== 'termlnk') {
    return null;
  }

  let decodedPath = '';
  try {
    const path = pathname === '/' ? '/index.html' : pathname;
    decodedPath = decodeURIComponent(path).replace(/^\/+/, '');
  } catch {
    return null;
  }

  const filePath = resolve(rendererDir, decodedPath);
  const relPath = relative(rendererDir, filePath);
  if (relPath.startsWith('..') || isAbsolute(relPath)) {
    return null;
  }

  return filePath;
}

// Register protocol handler BEFORE core.start() to guarantee
// the handler is ready before any window loads an app:// URL.
app.whenReady().then(async () => {
  protocol.handle('app', async (request) => {
    const filePath = resolveRendererAssetPath(request.url);
    if (!filePath) {
      return new Response('Not Found', { status: 404 });
    }

    try {
      const data = await withAsarEnabled(() => readFile(filePath));
      const ext = extname(filePath).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      return new Response(data, {
        headers: { 'Content-Type': mimeType },
      });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });

  // Initialize database BEFORE registering plugins, since plugin
  // registration eagerly triggers onStarting() and services may
  // access the database immediately.
  await dbAdaptor.initialize();

  const core = new Core({
    theme: termlnkDark,
    logLevel: LogLevel.INFO,
    locale: LocaleType.EN_US,
    locales: { enUS, zhCN, jaJP, koKR, zhTW },
  });
  // The cipher must exist (and legacy values be re-wrapped) before DatabasePlugin starts,
  // because its encrypt-secrets migration would otherwise treat legacy payloads as unreadable.
  const bootstrapLogService = core.getInjector().get(ILogService);
  const secretCipher = await createSafeStorageCipher({
    keyFilePath: join(configDir, 'secret-key'),
    logService: bootstrapLogService,
  });
  // TEMPORARY: remove once users have migrated off per-field `safe-storage` payloads.
  if (secretCipher.canRewrapLegacy) {
    try {
      const migrated = await migrateLegacySafeStorageSecrets(dbAdaptor.db, (token) => secretCipher.rewrapLegacyToken(token), bootstrapLogService);
      if (migrated.tokensRewrapped > 0 || migrated.tokensFailed > 0) {
        bootstrapLogService.log(
          `[Bootstrap] Legacy safe-storage migration: ${migrated.tokensRewrapped} re-wrapped, ${migrated.tokensFailed} failed, ${migrated.rowsUpdated} row(s) updated`
        );
      }
    } catch (error) {
      bootstrapLogService.error('[Bootstrap] Legacy safe-storage migration failed:', error);
    }
  }

  core.registerPlugin(DatabasePlugin, {
    migrationsFolder,
    override: [
      [IDBAdaptorService, { useValue: dbAdaptor }],
      // Envelope cipher keyed by an OS-keystore-wrapped DEK; local-derived when the keystore is unavailable.
      [ISecretCipherService, { useValue: secretCipher }],
    ],
  });
  core.registerPlugin(RPCPlugin, { configPath: configDir });

  // Register before any plugin that issues HTTP traffic. NodeProxyFetchProvider routes
  // every in-process HTTP call through the user's configured proxy. useFetchImpl forces
  // Fetch in the main process — the default switch picks XHR when `window` is absent.
  core.registerPlugin(NetworkPlugin, {
    useFetchImpl: true,
    override: [
      [IFetchProvider, { useClass: NodeProxyFetchProvider }],
    ],
  });

  core.registerPlugin(SyncPlugin);
  core.registerPlugin(SyncCorePlugin);

  // Bundled skills must live outside app.asar — Node's fs APIs throw ENOENT
  // on asar virtual directory entries; extraResources drops them into
  // Contents/Resources/bundled-skills/ on the real filesystem.
  const bundledSkillsDir = is.dev
    ? join(appRoot, '../../../../packages/agent-core/src/bundled-skills')
    : join(process.resourcesPath, 'bundled-skills');
  const userSkillsDir = join(configDir, 'skills');

  core.registerPlugin(ElectronPlugin);
  core.registerPlugin(AgentCorePlugin, {
    bundledSkillsDir,
    userSkillsDir,
    configPath: configDir,
  });
  core.registerPlugin(ExtensionCorePlugin);
  core.registerPlugin(RPCServerPlugin, {
    override: [
      [IFileDialogService, { useClass: FileDialogService }],
    ],
  });

  // Dev-only: TERMLNK_MOCK_UPDATER swaps in a scripted mock so the updater UI can be
  // exercised without a packaged build. Accepts `normal`, `check-error`, `download-error`,
  // or `no-update`.
  const useMockUpdater = !app.isPackaged && process.env.TERMLNK_MOCK_UPDATER !== undefined;
  core.registerPlugin(ElectronMainPlugin, {
    url,
    preload: join(appRoot, '../preload/index.mjs'),
    override: useMockUpdater
      ? [[IUpdaterService, { useClass: MockUpdaterService }]]
      : undefined,
  });
  core.start();

  const injector = core.getInjector();
  // Unblock the boot-ui-config IPC handler now that DatabasePlugin has bound
  // ConfigRepository. Any renderer invoke that landed earlier will resolve.
  try {
    bootConfigResolve(injector.get(ConfigRepository));
  } catch (err) {
    bootConfigReject(err);
  }
  const extensionStateService = injector.get(IExtensionStateService);
  await extensionStateService.load();
  const extensionStorageService = injector.get(IExtensionStorageService);

  protocol.handle('termlnk-ext', async (request) => {
    const filePath = resolveExtensionAssetPath(request.url, extensionStorageService);
    if (!filePath) {
      return new Response('Not Found', { status: 404 });
    }
    try {
      const data = await readFile(filePath);
      const ext = extname(filePath).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      return new Response(data, {
        headers: { 'Content-Type': mimeType },
      });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });
}).catch((err) => {
  // Bootstrap may fail before any ILogService is bound; stderr is the only sink left.
  console.error('[Bootstrap] Fatal initialization error:', err);
  app.exit(1);
});
