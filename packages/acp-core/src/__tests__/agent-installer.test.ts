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

import type { PackageDistribution } from '../services/install/agent-installer';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
import { INSTALL_MANIFEST_FILE, installAgent, pruneStaleInstall, readInstallManifest, removeAgentInstall } from '../services/install/agent-installer';
import { toProxyEnv } from '../services/install/proxy-env';

const scratchDirs: string[] = [];

afterEach(() => {
  for (const dir of scratchDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function scratch(): string {
  const dir = mkdtempSync(join(tmpdir(), 'acp-install-'));
  scratchDirs.push(dir);
  return dir;
}

/**
 * Stands in for npm: honours `--prefix <dir>` and links a bin that echoes the
 * requested spec. FAKE_NPM_FAIL / FAKE_NPM_SLEEP drive the failure paths.
 */
function fakeNpm(): string {
  const path = join(scratch(), 'npm');
  writeFileSync(path, `#!/bin/sh
prefix=""; spec=""
while [ $# -gt 0 ]; do
  case "$1" in
    --prefix) prefix="$2"; shift 2 ;;
    *) spec="$1"; shift ;;
  esac
done
if [ -n "$FAKE_NPM_SLEEP" ]; then sleep "$FAKE_NPM_SLEEP"; fi
if [ -n "$FAKE_NPM_FAIL" ]; then echo "npm error 404 Not Found - $spec" >&2; exit 1; fi
mkdir -p "$prefix/node_modules/.bin"
printf '#!/bin/sh\\necho %s\\n' "$spec" > "$prefix/node_modules/.bin/\${FAKE_NPM_BIN:-bridge-acp}"
chmod +x "$prefix/node_modules/.bin/\${FAKE_NPM_BIN:-bridge-acp}"
`, { mode: 0o755 });
  return path;
}

function dist(version: string): PackageDistribution {
  return { type: 'npm', package: '@scope/bridge', version, bin: 'bridge-acp' };
}

function install(agentsDir: string, npm: string, version: string, env: Record<string, string> = {}, timeoutMs = 10_000, signal?: AbortSignal) {
  return installAgent({
    agentsDir,
    providerId: 'bridge',
    distribution: dist(version),
    toolchainPath: npm,
    env: { PATH: process.env.PATH ?? '', ...env },
    timeoutMs,
    signal,
  });
}

describe.skipIf(process.platform === 'win32')('agent installer', () => {
  it('installs into a versioned directory and records a manifest', async () => {
    const agentsDir = scratch();
    const manifest = await install(agentsDir, fakeNpm(), '1.0.0');

    expect(manifest.package).toBe('@scope/bridge');
    expect(manifest.version).toBe('1.0.0');
    expect(manifest.executable).toMatch(/bridge[/\\]1\.0\.0-[^/\\]+[/\\]node_modules[/\\]\.bin[/\\]bridge-acp$/);
    expect(await readInstallManifest(agentsDir, 'bridge')).toEqual(manifest);
  });

  it('replaces the previous version only after the new one is complete', async () => {
    const agentsDir = scratch();
    const npm = fakeNpm();
    const first = await install(agentsDir, npm, '1.0.0');
    const second = await install(agentsDir, npm, '2.0.0');

    expect(existsSync(first.executable)).toBe(false);
    expect(readFileSync(second.executable, 'utf8')).toContain('@scope/bridge@2.0.0');
    const dirs = readdirSync(join(agentsDir, 'bridge'), { withFileTypes: true }).filter((e) => e.isDirectory());
    expect(dirs).toHaveLength(1);
  });

  it('keeps the working install and reports npm output when an update fails', async () => {
    const agentsDir = scratch();
    const npm = fakeNpm();
    const first = await install(agentsDir, npm, '1.0.0');

    await expect(install(agentsDir, npm, '2.0.0', { FAKE_NPM_FAIL: '1' }))
      .rejects
      .toThrow(/npm install @scope\/bridge@2\.0\.0 failed[\s\S]*404 Not Found/);

    expect(await readInstallManifest(agentsDir, 'bridge')).toEqual(first);
    const dirs = readdirSync(join(agentsDir, 'bridge'), { withFileTypes: true }).filter((e) => e.isDirectory());
    expect(dirs).toHaveLength(1);
  });

  it('fails when the package does not provide the declared bin', async () => {
    const agentsDir = scratch();
    await expect(install(agentsDir, fakeNpm(), '1.0.0', { FAKE_NPM_BIN: 'other' }))
      .rejects
      .toThrow(/provides no "bridge-acp" executable/);
    expect(await readInstallManifest(agentsDir, 'bridge')).toBeNull();
  });

  it('stops the installer at its own deadline', async () => {
    const agentsDir = scratch();
    const started = Date.now();
    await expect(install(agentsDir, fakeNpm(), '1.0.0', { FAKE_NPM_SLEEP: '30' }, 300))
      .rejects
      .toThrow(/timed out/);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(await readInstallManifest(agentsDir, 'bridge')).toBeNull();
  });

  it('can be cancelled', async () => {
    const agentsDir = scratch();
    const abort = new AbortController();
    const pending = install(agentsDir, fakeNpm(), '1.0.0', { FAKE_NPM_SLEEP: '30' }, 10_000, abort.signal);
    setTimeout(() => abort.abort(), 100);
    await expect(pending).rejects.toThrow(/cancelled/);
  });

  it('removes everything installed for a provider', async () => {
    const agentsDir = scratch();
    await install(agentsDir, fakeNpm(), '1.0.0');
    await removeAgentInstall(agentsDir, 'bridge');
    expect(existsSync(join(agentsDir, 'bridge'))).toBe(false);
  });
});

describe('install proxy env', () => {
  it('is empty when the proxy is off or incomplete', () => {
    expect(toProxyEnv(null)).toEqual({});
    expect(toProxyEnv({ enabled: false, type: 'http', host: 'p', port: 8080 })).toEqual({});
    expect(toProxyEnv({ enabled: true, type: 'http', host: ' ', port: 8080 })).toEqual({});
  });

  it('routes npm through an HTTP proxy with encoded credentials', () => {
    const env = toProxyEnv({ enabled: true, type: 'http', host: 'proxy.local', port: 3128, username: 'u@x', password: 'p:w' });
    expect(env.HTTPS_PROXY).toBe('http://u%40x:p%3Aw@proxy.local:3128');
    expect(env.npm_config_https_proxy).toBe(env.HTTPS_PROXY);
  });

  it('passes SOCKS5 as ALL_PROXY only', () => {
    expect(toProxyEnv({ enabled: true, type: 'socks5', host: '::1', port: 1080 }))
      .toEqual({ ALL_PROXY: 'socks5://[::1]:1080', all_proxy: 'socks5://[::1]:1080' });
  });
});

describe('prune stale install', () => {
  function seed(agentsDir: string, pkg: string): string {
    const exe = join(agentsDir, 'cli', '1.0.0-abc', 'cli');
    mkdirSync(join(exe, '..'), { recursive: true });
    writeFileSync(exe, '');
    writeFileSync(join(agentsDir, 'cli', INSTALL_MANIFEST_FILE), JSON.stringify({ package: pkg, version: '1.0.0', executable: exe, installedAt: 1 }));
    return exe;
  }

  it('keeps a complete install of the expected package', async () => {
    const agentsDir = scratch();
    seed(agentsDir, '@scope/cli');
    await pruneStaleInstall(agentsDir, 'cli', '@scope/cli');
    expect(await readInstallManifest(agentsDir, 'cli')).not.toBeNull();
  });

  it('removes an install of a package the provider no longer uses', async () => {
    const agentsDir = scratch();
    seed(agentsDir, '@scope/bridge');
    await pruneStaleInstall(agentsDir, 'cli', '@scope/cli');
    expect(existsSync(join(agentsDir, 'cli'))).toBe(false);
  });

  it('removes leftovers without a manifest, and installs of command providers', async () => {
    const agentsDir = scratch();
    mkdirSync(join(agentsDir, 'cli', 'partial'), { recursive: true });
    await pruneStaleInstall(agentsDir, 'cli', '@scope/cli');
    expect(existsSync(join(agentsDir, 'cli'))).toBe(false);

    seed(agentsDir, '@scope/cli');
    await pruneStaleInstall(agentsDir, 'cli', undefined);
    expect(existsSync(join(agentsDir, 'cli'))).toBe(false);
  });
});
