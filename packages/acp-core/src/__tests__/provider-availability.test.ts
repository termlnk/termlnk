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

import type { IACPProviderDescriptor } from '@termlnk/acp';
import type { IAvailabilityContext } from '../services/discovery/provider-availability';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveBinaryOnPath } from '../services/discovery/probe-binary';
import { resolveProviderAvailability } from '../services/discovery/provider-availability';
import { INSTALL_MANIFEST_FILE } from '../services/install/agent-installer';

const scratchDirs: string[] = [];

afterEach(() => {
  for (const dir of scratchDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), 'acp-avail-'));
  scratchDirs.push(dir);
  return dir;
}

function executable(path: string, body = 'echo "1.2.3"'): string {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return path;
}

function ctx(overrides: Partial<IAvailabilityContext> = {}): IAvailabilityContext {
  return { env: { PATH: '/nonexistent' }, agentsDir: scratch(), probeTimeoutMs: 3000, ...overrides };
}

const npmAgent: IACPProviderDescriptor = {
  id: 'bridge',
  title: 'Bridge',
  description: 'fixture',
  protocol: 'acp',
  distribution: { type: 'npm', package: '@scope/bridge', version: '2.0.0', bin: 'bridge-acp', args: ['--acp'] },
};

function writeManifest(agentsDir: string, id: string, manifest: Record<string, unknown>): void {
  mkdirSync(join(agentsDir, id), { recursive: true });
  writeFileSync(join(agentsDir, id, INSTALL_MANIFEST_FILE), JSON.stringify(manifest));
}

describe.skipIf(process.platform === 'win32')('provider availability', () => {
  it('resolves a binary on PATH', () => {
    const dir = scratch();
    const path = executable(join(dir, 'fake-agent'));
    expect(resolveBinaryOnPath('fake-agent', { PATH: dir })).toBe(path);
  });

  it('reports a user-installed command that is not on PATH as missing', async () => {
    const result = await resolveProviderAvailability(
      { id: 'x', title: 'X', description: '', protocol: 'acp', distribution: { type: 'command', command: ['definitely-not-installed-xyz', 'acp'] } },
      ctx()
    );
    expect(result).toEqual({ state: 'missing', requires: 'command' });
  });

  it('launches a PATH command with its args and reads --version', async () => {
    const dir = scratch();
    const path = executable(join(dir, 'ver-agent'));
    const result = await resolveProviderAvailability(
      { id: 'x', title: 'X', description: '', protocol: 'acp', distribution: { type: 'command', command: ['ver-agent', 'acp'] } },
      ctx({ env: { PATH: dir } })
    );
    expect(result).toEqual({ state: 'installed', origin: 'path', command: [path, 'acp'], version: '1.2.3' });
  });

  it('is installable, not "downloads on first run", when only npm is present', async () => {
    const bin = scratch();
    executable(join(bin, 'npm'));
    const result = await resolveProviderAvailability(npmAgent, ctx({ env: { PATH: bin } }));
    expect(result).toEqual({ state: 'installable' });
  });

  it('names the missing toolchain', async () => {
    expect(await resolveProviderAvailability(npmAgent, ctx())).toEqual({ state: 'missing', requires: 'npm' });
    const uvAgent: IACPProviderDescriptor = {
      ...npmAgent,
      distribution: { type: 'uv', package: 'tool', version: '1.0.0', bin: 'tool' },
    };
    expect(await resolveProviderAvailability(uvAgent, ctx())).toEqual({ state: 'missing', requires: 'uv' });
  });

  it('detects a global npm install on PATH and reads the owning package version', async () => {
    // Mirrors `npm i -g`: <prefix>/bin/<bin> -> ../lib/node_modules/<pkg>/dist/index.js
    const prefix = scratch();
    const pkgDir = join(prefix, 'lib', 'node_modules', '@scope', 'bridge');
    const target = executable(join(pkgDir, 'dist', 'index.js'), 'cat');
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: '@scope/bridge', version: '1.9.0' }));
    mkdirSync(join(prefix, 'bin'));
    symlinkSync(target, join(prefix, 'bin', 'bridge-acp'));

    const result = await resolveProviderAvailability(npmAgent, ctx({ env: { PATH: join(prefix, 'bin') } }));
    expect(result).toEqual({
      state: 'installed',
      origin: 'path',
      command: [join(prefix, 'bin', 'bridge-acp'), '--acp'],
      version: '1.9.0',
    });
  });

  it('does not launch a same-named bin owned by another package', async () => {
    // A deprecated predecessor exposing the same bin name is not what the
    // provider pins (the old Zed Claude bridge fails session/new outright).
    const prefix = scratch();
    const pkgDir = join(prefix, 'lib', 'node_modules', '@old', 'bridge');
    const target = executable(join(pkgDir, 'dist', 'index.js'), 'cat');
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: '@old/bridge', version: '0.22.2' }));
    mkdirSync(join(prefix, 'bin'));
    symlinkSync(target, join(prefix, 'bin', 'bridge-acp'));

    executable(join(prefix, 'bin', 'npm'));

    const result = await resolveProviderAvailability(npmAgent, ctx({ env: { PATH: join(prefix, 'bin') } }));
    expect(result).toEqual({
      state: 'installable',
      ignored: { path: join(prefix, 'bin', 'bridge-acp'), reason: 'foreign-package', package: '@old/bridge', version: '0.22.2' },
    });
  });

  it('prefers the Termlnk-managed install over PATH', async () => {
    const agentsDir = scratch();
    const exe = executable(join(agentsDir, 'bridge', '1.0.0-abc', 'node_modules', '.bin', 'bridge-acp'));
    writeManifest(agentsDir, 'bridge', { package: '@scope/bridge', version: '1.0.0', executable: exe, installedAt: 1 });
    const pathDir = scratch();
    executable(join(pathDir, 'bridge-acp'));

    const result = await resolveProviderAvailability(npmAgent, ctx({ agentsDir, env: { PATH: pathDir } }));
    expect(result).toEqual({ state: 'installed', origin: 'managed', command: [exe, '--acp'], version: '1.0.0' });
  });

  it('ignores a managed install of a different package or with a missing executable', async () => {
    const agentsDir = scratch();
    const bin = scratch();
    executable(join(bin, 'npm'));
    const exe = executable(join(agentsDir, 'bridge', 'old', 'bridge-acp'));
    writeManifest(agentsDir, 'bridge', { package: '@old/bridge', version: '0.1.0', executable: exe, installedAt: 1 });
    expect(await resolveProviderAvailability(npmAgent, ctx({ agentsDir, env: { PATH: bin } })))
      .toEqual({ state: 'installable' });

    writeManifest(agentsDir, 'bridge', { package: '@scope/bridge', version: '2.0.0', executable: join(agentsDir, 'gone'), installedAt: 1 });
    expect(await resolveProviderAvailability(npmAgent, ctx({ agentsDir, env: { PATH: bin } })))
      .toEqual({ state: 'installable' });
  });

  describe('minVersion', () => {
    const cli: IACPProviderDescriptor = {
      id: 'cli',
      title: 'CLI',
      description: 'fixture',
      protocol: 'codex-app-server',
      distribution: { type: 'npm', package: '@scope/cli', version: '0.9.0', bin: 'cli', args: ['serve'] },
      minVersion: '0.5.0',
    };

    it('launches a native CLI on PATH that meets it, reading the semver from --version', async () => {
      const dir = scratch();
      const path = executable(join(dir, 'cli'), 'echo "cli 0.6.1 (build abc)"');
      const result = await resolveProviderAvailability(cli, ctx({ env: { PATH: dir } }));
      expect(result).toEqual({ state: 'installed', origin: 'path', command: [path, 'serve'], version: '0.6.1' });
    });

    it('ignores an older CLI on PATH and offers the pinned install', async () => {
      const dir = scratch();
      const path = executable(join(dir, 'cli'), 'echo "cli 0.4.9"');
      executable(join(dir, 'npm'));
      const result = await resolveProviderAvailability(cli, ctx({ env: { PATH: dir } }));
      expect(result).toEqual({ state: 'installable', ignored: { path, reason: 'outdated', version: '0.4.9' } });
    });

    it('treats an unreadable version as not meeting it', async () => {
      const dir = scratch();
      const path = executable(join(dir, 'cli'), 'exit 1');
      executable(join(dir, 'npm'));
      const result = await resolveProviderAvailability(cli, ctx({ env: { PATH: dir } }));
      expect(result).toEqual({ state: 'installable', ignored: { path, reason: 'outdated', version: undefined } });
    });

    it('skips a managed install older than it', async () => {
      const agentsDir = scratch();
      const exe = executable(join(agentsDir, 'cli', 'old', 'cli'));
      writeManifest(agentsDir, 'cli', { package: '@scope/cli', version: '0.4.0', executable: exe, installedAt: 1 });
      const bin = scratch();
      executable(join(bin, 'npm'));
      expect(await resolveProviderAvailability(cli, ctx({ agentsDir, env: { PATH: bin } })))
        .toEqual({ state: 'installable' });
    });
  });
});
