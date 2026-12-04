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

import type { ACPProviderDistribution } from '@termlnk/acp';
import type { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import { access, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { AGENT_TERMINATE_GRACE_MS } from '@termlnk/acp';
import { generateRandomId } from '@termlnk/core';
import { treeKill } from '../../common/kill-tree';
import { toSpawnArgs } from '../../common/spawn-args';

export type PackageDistribution = Extract<ACPProviderDistribution, { type: 'npm' | 'uv' }>;

/** Written last, so its presence is what marks an install as complete. */
export const INSTALL_MANIFEST_FILE = 'termlnk-install.json';

/** Output lines kept to explain a failed install. */
const OUTPUT_TAIL_LINES = 12;

export interface IAgentInstallManifest {
  package: string;
  version: string;
  /** Absolute path of the installed executable, without the distribution args. */
  executable: string;
  installedAt: number;
}

export interface IInstallAgentOptions {
  /** Root under which every provider gets `<providerId>/`. */
  agentsDir: string;
  providerId: string;
  distribution: PackageDistribution;
  /** Resolved path of npm (npm distributions) or uv (uv distributions). */
  toolchainPath: string;
  env: Record<string, string>;
  timeoutMs: number;
  signal?: AbortSignal;
}

export function providerInstallRoot(agentsDir: string, providerId: string): string {
  return join(agentsDir, providerId);
}

/**
 * The completed install for a provider, or null. A manifest whose executable
 * is gone (the directory was cleaned by hand) does not count.
 */
export async function readInstallManifest(
  agentsDir: string,
  providerId: string
): Promise<IAgentInstallManifest | null> {
  const file = join(providerInstallRoot(agentsDir, providerId), INSTALL_MANIFEST_FILE);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
  if (!isManifest(parsed)) {
    return null;
  }
  try {
    await access(parsed.executable, fsConstants.F_OK);
  } catch {
    return null;
  }
  return parsed;
}

/**
 * Installs the pinned package into a fresh `<root>/<version>-<id>/` directory,
 * then switches the manifest to it and deletes older installs. Nothing is
 * moved after install: npm bins and uv tool venvs embed absolute paths, and a
 * failed or aborted attempt must leave the previous install working.
 */
export async function installAgent(options: IInstallAgentOptions): Promise<IAgentInstallManifest> {
  const { agentsDir, providerId, distribution } = options;
  const root = providerInstallRoot(agentsDir, providerId);
  const dirName = `${distribution.version.replace(/[^\w.-]/g, '_')}-${generateRandomId(6)}`;
  const target = join(root, dirName);
  await mkdir(target, { recursive: true });

  try {
    const { args, env } = distribution.type === 'npm'
      ? npmInstallInvocation(distribution, target)
      : uvInstallInvocation(distribution, target);
    await runInstaller({
      command: [options.toolchainPath, ...args],
      cwd: target,
      env: { ...options.env, ...env },
      timeoutMs: options.timeoutMs,
      signal: options.signal,
      label: `${distribution.type === 'npm' ? 'npm install' : 'uv tool install'} ${distribution.package}@${distribution.version}`,
    });

    const executable = installedExecutable(distribution, target);
    try {
      await access(executable, fsConstants.F_OK);
    } catch {
      throw new Error(
        `${distribution.package}@${distribution.version} installed, but it provides no "${distribution.bin}" executable`
      );
    }

    const manifest: IAgentInstallManifest = {
      package: distribution.package,
      version: distribution.version,
      executable,
      installedAt: Date.now(),
    };
    const manifestPath = join(root, INSTALL_MANIFEST_FILE);
    const staging = `${manifestPath}.${generateRandomId(6)}.tmp`;
    await writeFile(staging, JSON.stringify(manifest, null, 2));
    await rename(staging, manifestPath);

    await removeSiblings(root, dirName);
    return manifest;
  } catch (err) {
    await rm(target, { recursive: true, force: true });
    throw err;
  }
}

export async function removeAgentInstall(agentsDir: string, providerId: string): Promise<void> {
  await rm(providerInstallRoot(agentsDir, providerId), { recursive: true, force: true });
}

/**
 * Deletes a provider's install directory unless it holds a complete install of
 * `packageName` (undefined for providers Termlnk never installs): leftovers of
 * an interrupted install, or of a package the provider no longer uses, are
 * never launched again. Must not run while an install for the provider is in flight.
 */
export async function pruneStaleInstall(
  agentsDir: string,
  providerId: string,
  packageName: string | undefined
): Promise<void> {
  const manifest = await readInstallManifest(agentsDir, providerId);
  if (packageName !== undefined && manifest?.package === packageName) {
    return;
  }
  await removeAgentInstall(agentsDir, providerId);
}

function npmInstallInvocation(
  distribution: PackageDistribution,
  target: string
): { args: string[]; env: Record<string, string> } {
  return {
    args: [
      'install',
      '--prefix',
      target,
      '--no-audit',
      '--no-fund',
      '--loglevel=error',
      `${distribution.package}@${distribution.version}`,
    ],
    env: { npm_config_update_notifier: 'false' },
  };
}

function uvInstallInvocation(
  distribution: PackageDistribution,
  target: string
): { args: string[]; env: Record<string, string> } {
  return {
    args: ['tool', 'install', '--force', `${distribution.package}==${distribution.version}`],
    // Keeps the tool venv and its executables inside our directory instead of
    // the user's global uv tool dir.
    env: {
      UV_TOOL_DIR: join(target, 'tools'),
      UV_TOOL_BIN_DIR: join(target, 'bin'),
      UV_NO_PROGRESS: '1',
    },
  };
}

function installedExecutable(distribution: PackageDistribution, target: string): string {
  const win = process.platform === 'win32';
  if (distribution.type === 'npm') {
    return join(target, 'node_modules', '.bin', win ? `${distribution.bin}.cmd` : distribution.bin);
  }
  return join(target, 'bin', win ? `${distribution.bin}.exe` : distribution.bin);
}

async function removeSiblings(root: string, keep: string): Promise<void> {
  const entries = await readdir(root, { withFileTypes: true });
  await Promise.all(entries
    .filter((entry) => entry.isDirectory() && entry.name !== keep)
    .map((entry) => rm(join(root, entry.name), { recursive: true, force: true })));
}

interface IRunInstallerOptions {
  command: readonly [string, ...string[]];
  cwd: string;
  env: Record<string, string>;
  timeoutMs: number;
  signal?: AbortSignal;
  label: string;
}

function runInstaller(options: IRunInstallerOptions): Promise<void> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new Error(`${options.label} was cancelled`));
      return;
    }

    const { file, args, shell } = toSpawnArgs(options.command);
    const child = spawn(file, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      shell,
      // Own process group so a timeout also stops the scripts npm / uv fork.
      detached: process.platform !== 'win32',
    });

    let tail: string[] = [];
    const collect = (buf: Buffer) => {
      const lines = buf.toString('utf8').split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
      tail = [...tail, ...lines].slice(-OUTPUT_TAIL_LINES);
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);

    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let detachAbort = () => {};
    const finish = (err?: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      detachAbort();
      if (err) {
        const detail = tail.join('\n');
        reject(new Error(detail ? `${err.message}\n${detail}` : err.message));
      } else {
        resolve();
      }
    };
    const stop = (reason: string) => {
      void treeKill(child.pid, AGENT_TERMINATE_GRACE_MS);
      finish(new Error(`${options.label} ${reason}`));
    };
    timer = setTimeout(() => stop(`timed out after ${Math.round(options.timeoutMs / 1000)}s`), options.timeoutMs);
    const signal = options.signal;
    if (signal) {
      const onAbort = () => stop('was cancelled');
      signal.addEventListener('abort', onAbort, { once: true });
      detachAbort = () => signal.removeEventListener('abort', onAbort);
    }

    child.on('error', (err) => finish(new Error(`${options.label} could not start: ${err.message}`)));
    child.on('exit', (code, signal) => {
      if (code === 0) {
        finish();
      } else {
        finish(new Error(`${options.label} failed (code=${code}, signal=${signal})`));
      }
    });
  });
}

function isManifest(value: unknown): value is IAgentInstallManifest {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const v = value as Record<string, unknown>;
  return typeof v.package === 'string'
    && typeof v.version === 'string'
    && typeof v.executable === 'string'
    && typeof v.installedAt === 'number';
}
