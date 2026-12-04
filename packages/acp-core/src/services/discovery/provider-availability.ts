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

import type { ACPProviderAvailability, IACPIgnoredExecutable, IACPProviderDescriptor } from '@termlnk/acp';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { coerce, gte } from 'semver';
import { readInstallManifest } from '../install/agent-installer';
import { readBinaryVersion, resolveBinaryOnPath } from './probe-binary';

export interface IAvailabilityContext {
  env: Record<string, string>;
  agentsDir: string;
  probeTimeoutMs: number;
}

/** How many directories above a resolved bin to search for its package.json. */
const PACKAGE_SEARCH_DEPTH = 6;

/**
 * What can be launched right now, checked against what is actually on disk:
 *   1. a Termlnk-managed install of the same package (any version; the UI
 *      offers an update when it differs from the pin),
 *   2. the package's executable on PATH (e.g. a global `npm i -g`), unless it
 *      demonstrably belongs to another package,
 *   3. otherwise installable if npm / uv is available, else missing.
 * A descriptor's minVersion bounds both 1 and 2. Commands the user installs
 * themselves are only looked up on PATH.
 */
export async function resolveProviderAvailability(
  descriptor: IACPProviderDescriptor,
  ctx: IAvailabilityContext
): Promise<ACPProviderAvailability> {
  const distribution = descriptor.distribution;

  if (distribution.type === 'command') {
    const [binary, ...rest] = distribution.command;
    const resolved = resolveBinaryOnPath(binary, ctx.env);
    if (!resolved) {
      return { state: 'missing', requires: 'command' };
    }
    const version = await readBinaryVersion(resolved, ctx.env, ctx.probeTimeoutMs);
    return withVersion({ state: 'installed', origin: 'path', command: [resolved, ...rest] }, version);
  }

  const args = distribution.args ?? [];
  const manifest = await readInstallManifest(ctx.agentsDir, descriptor.id);
  if (manifest && manifest.package === distribution.package && meetsMinVersion(descriptor, manifest.version)) {
    return {
      state: 'installed',
      origin: 'managed',
      command: [manifest.executable, ...args],
      version: manifest.version,
    };
  }

  const toolchain = distribution.type;
  const installable = (ignored?: IACPIgnoredExecutable): ACPProviderAvailability => {
    if (!resolveBinaryOnPath(toolchain, ctx.env)) {
      return { state: 'missing', requires: toolchain };
    }
    return ignored ? { state: 'installable', ignored } : { state: 'installable' };
  };

  const onPath = resolveBinaryOnPath(distribution.bin, ctx.env);
  if (!onPath) {
    return installable();
  }

  // ACP bins often ignore --version and start serving on stdio, so the version
  // comes from the package that owns the bin. A different owner means a
  // same-named predecessor (e.g. a package that moved scope), which is not what
  // this provider pins. No owner at all is a native install (e.g. a standalone
  // installer or Homebrew).
  const owner = distribution.type === 'npm' ? await readOwningPackage(onPath) : undefined;
  if (owner && owner.name !== distribution.package) {
    return installable({ path: onPath, reason: 'foreign-package', package: owner.name, version: owner.version });
  }
  // Only descriptors with a minVersion run --version: they are CLIs that answer it.
  const version = owner?.version
    ?? (descriptor.minVersion ? normalizeVersion(await readBinaryVersion(onPath, ctx.env, ctx.probeTimeoutMs)) : undefined);
  if (!meetsMinVersion(descriptor, version)) {
    return installable({ path: onPath, reason: 'outdated', version });
  }
  return withVersion({ state: 'installed', origin: 'path', command: [onPath, ...args] }, version);
}

/** A version that cannot be read does not meet a minimum. */
function meetsMinVersion(descriptor: IACPProviderDescriptor, version: string | undefined): boolean {
  if (!descriptor.minVersion) {
    return true;
  }
  const parsed = version ? coerce(version, { includePrerelease: true }) : null;
  return parsed !== null && gte(parsed, descriptor.minVersion);
}

/** `codex-cli 0.172.0` / `2.1.332 (Claude Code)` → the semver part; other output stays as printed. */
function normalizeVersion(version: string | undefined): string | undefined {
  return version ? coerce(version, { includePrerelease: true })?.version ?? version : undefined;
}

function withVersion(
  availability: Extract<ACPProviderAvailability, { state: 'installed' }>,
  version: string | undefined
): ACPProviderAvailability {
  return version ? { ...availability, version } : availability;
}

/** npm links global bins into the package directory, so the nearest package.json above the real path is the owner. */
async function readOwningPackage(binPath: string): Promise<{ name: string; version: string } | undefined> {
  let dir: string;
  try {
    dir = dirname(await realpath(binPath));
  } catch {
    return undefined;
  }
  for (let i = 0; i < PACKAGE_SEARCH_DEPTH; i++) {
    try {
      const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as { name?: unknown; version?: unknown };
      if (typeof pkg.name === 'string' && typeof pkg.version === 'string') {
        return { name: pkg.name, version: pkg.version };
      }
    } catch {
      // No package.json at this level.
    }
    const parent = dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return undefined;
}
