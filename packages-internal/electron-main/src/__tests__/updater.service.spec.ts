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

import type { INetworkConfigService, INetworkProxyConfig } from '@termlnk/network';
import type { WindowManagerService } from '../services/window-manager/window-manager.service';
import { UpdateStatus } from '@termlnk/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NoopLogService } from './test-helpers';

const { autoUpdater, netSession } = await vi.hoisted(async () => {
  const { EventEmitter } = await import('node:events');
  const netSession = { setProxy: vi.fn(async () => {}), closeAllConnections: vi.fn(async () => {}) };
  const autoUpdater = Object.assign(new EventEmitter(), {
    netSession,
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn(async () => {}),
    quitAndInstall: vi.fn(),
  });
  return { autoUpdater, netSession };
});

vi.mock('electron', () => ({ app: { isPackaged: true, getVersion: () => '0.6.0' } }));
vi.mock('electron-updater', () => ({ autoUpdater }));

const { UpdaterService } = await import('../services/updater/updater.service');

const DIRECT: INetworkProxyConfig = { enabled: false, type: 'socks5', host: '', port: 0, username: '', password: '' };
const UPDATE = { version: '0.7.0', releaseDate: '2027-01-01T00:00:00Z' };

function rejectCheck(error: Error) {
  autoUpdater.emit('error', error);
  throw error;
}

describe('UpdaterService', () => {
  let proxy: INetworkProxyConfig;
  let service: InstanceType<typeof UpdaterService>;

  beforeEach(() => {
    vi.useFakeTimers();
    proxy = DIRECT;
    autoUpdater.checkForUpdates.mockReset().mockResolvedValue({ isUpdateAvailable: false, updateInfo: UPDATE });
    const networkConfig = { get: async () => proxy } as unknown as INetworkConfigService;
    service = new UpdaterService(new NoopLogService(), {} as WindowManagerService, networkConfig);
  });

  afterEach(() => {
    service.dispose();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('applies the proxy configured at the time of each check', async () => {
    await service.checkForUpdates();
    expect(netSession.setProxy).toHaveBeenLastCalledWith({ mode: 'system' });

    proxy = { ...DIRECT, enabled: true, host: '127.0.0.1', port: 1080 };
    await service.checkForUpdates();
    expect(netSession.setProxy).toHaveBeenLastCalledWith({ mode: 'fixed_servers', proxyRules: 'socks5://127.0.0.1:1080' });

    proxy = { ...proxy, type: 'http', host: '::1' };
    await service.checkForUpdates();
    expect(netSession.setProxy).toHaveBeenLastCalledWith({ mode: 'fixed_servers', proxyRules: 'http://[::1]:1080' });
  });

  it('answers proxy challenges with the stored credentials and nothing else', async () => {
    proxy = { ...DIRECT, enabled: true, type: 'http', host: 'proxy', port: 8080, username: 'u', password: 'p' };
    await service.checkForUpdates();

    const callback = vi.fn();
    autoUpdater.emit('login', { isProxy: true }, callback);
    expect(callback).toHaveBeenLastCalledWith('u', 'p');
    autoUpdater.emit('login', { isProxy: false }, callback);
    expect(callback).toHaveBeenLastCalledWith();
  });

  it('rejects and reports ERROR when the check fails', async () => {
    autoUpdater.checkForUpdates.mockImplementation(async () => rejectCheck(new Error('net::ERR_CONNECTION_RESET')));
    await expect(service.checkForUpdates()).rejects.toThrow('net::ERR_CONNECTION_RESET');
    expect(await service.getStatus()).toBe(UpdateStatus.ERROR);
  });

  it('reports a proxy that cannot be applied and stays able to try again', async () => {
    const messages: string[] = [];
    service.error$.subscribe((error) => messages.push(error.message));

    netSession.setProxy.mockRejectedValueOnce(new Error('bad proxy'));
    await expect(service.downloadUpdate()).rejects.toThrow('bad proxy');
    expect(await service.getStatus()).toBe(UpdateStatus.ERROR);
    expect(messages).toEqual(['bad proxy']);
    expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled();

    await service.checkForUpdates();
    expect(autoUpdater.checkForUpdates).toHaveBeenCalledOnce();
  });

  it('tears down a check that never answers so a retry starts fresh', async () => {
    autoUpdater.checkForUpdates.mockImplementationOnce(() => new Promise((_resolve, reject) => {
      netSession.closeAllConnections.mockImplementationOnce(async () => {
        const error = new Error('net::ERR_ABORTED');
        autoUpdater.emit('error', error);
        reject(error);
      });
    }));
    const messages: string[] = [];
    service.error$.subscribe((error) => messages.push(error.message));

    const check = expect(service.checkForUpdates()).rejects.toThrow('did not respond');
    await vi.advanceTimersByTimeAsync(30_000);
    await check;
    expect(messages).toEqual([expect.stringContaining('did not respond')]);

    await expect(service.checkForUpdates()).resolves.toBeNull();
  });

  it('keeps a downloaded update installable across scheduled checks', async () => {
    autoUpdater.emit('update-downloaded', UPDATE);
    expect((await service.checkForUpdates())?.version).toBe('0.7.0');
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
    expect(await service.getStatus()).toBe(UpdateStatus.DOWNLOADED);
  });
});
