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

import type { ACPProviderAvailability, IACPForeignExecutable, IACPProviderDescriptor } from '@termlnk/acp';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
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
 * Commands the user installs themselves are only looked up on PATH.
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
  if (manifest && manifest.package === distribution.package) {
    return {
      state: 'installed',
      origin: 'managed',
      command: [manifest.executable, ...args],
      version: manifest.version,
    };
  }

  const toolchain = distribution.type;
  const installable = (foreign?: IACPForeignExecutable): ACPProviderAvailability => {
    if (!resolveBinaryOnPath(toolchain, ctx.env)) {
      return { state: 'missing', requires: toolchain };
    }
    return foreign ? { state: 'installable', foreign } : { state: 'installable' };
  };

  const onPath = resolveBinaryOnPath(distribution.bin, ctx.env);
  if (!onPath) {
    return installable();
  }
  if (distribution.type === 'uv') {
    return { state: 'installed', origin: 'path', command: [onPath, ...args] };
  }

  // Bridge bins often ignore --version and start serving ACP on stdio, so the
  // version comes from the package that owns the bin. A different owner means a
  // same-named predecessor (e.g. @zed-industries/claude-agent-acp for
  // @agentclientprotocol/claude-agent-acp), which is not what this provider pins.
  const owner = await readOwningPackage(onPath);
  if (owner && owner.name !== distribution.package) {
    return installable({ path: onPath, package: owner.name, version: owner.version });
  }
  return withVersion({ state: 'installed', origin: 'path', command: [onPath, ...args] }, owner?.version);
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
