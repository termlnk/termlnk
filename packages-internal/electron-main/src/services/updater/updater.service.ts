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

import type { IUpdateError, IUpdateInfo, IUpdateProgress, IUpdaterService } from '@termlnk/core';
import type { INetworkProxyConfig } from '@termlnk/network';
import type { AuthInfo, ProxyConfig } from 'electron';
import type { Observable } from 'rxjs';
import type { WindowManagerService } from '../window-manager/window-manager.service';
import { Disposable, ILogService, UpdateStatus } from '@termlnk/core';
import { IWindowManagerService } from '@termlnk/electron';
import { INetworkConfigService } from '@termlnk/network';
import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import { BehaviorSubject, Subject, switchMap, timer } from 'rxjs';

const INITIAL_CHECK_DELAY_MS = 5 * 1000;
const AUTO_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000;
const CHECK_TIMEOUT_MS = 30 * 1000;

export class UpdaterService extends Disposable implements IUpdaterService {
  private readonly _status$ = new BehaviorSubject<UpdateStatus>(UpdateStatus.IDLE);
  readonly status$: Observable<UpdateStatus> = this._status$.asObservable();

  private readonly _updateInfo$ = new BehaviorSubject<IUpdateInfo | null>(null);
  readonly updateInfo$: Observable<IUpdateInfo | null> = this._updateInfo$.asObservable();

  private readonly _progress$ = new Subject<IUpdateProgress>();
  readonly progress$: Observable<IUpdateProgress> = this._progress$.asObservable();

  private readonly _error$ = new Subject<IUpdateError>();
  readonly error$: Observable<IUpdateError> = this._error$.asObservable();

  // Shared by concurrent callers (UI + scheduler) so they make one network round-trip.
  private _inFlightCheck: Promise<IUpdateInfo | null> | null = null;
  private _checkTimedOut = false;
  private _proxy: INetworkProxyConfig | null = null;

  constructor(
    @ILogService private readonly _logService: ILogService,
    @IWindowManagerService private readonly _windowManagerService: WindowManagerService,
    @INetworkConfigService private readonly _networkConfigService: INetworkConfigService
  ) {
    super();

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    this._bindEvents();
    this._startAutoCheck();
  }

  override dispose(): void {
    super.dispose();
    autoUpdater.removeAllListeners();
    this._status$.complete();
    this._updateInfo$.complete();
    this._progress$.complete();
    this._error$.complete();
  }

  async getCurrentVersion(): Promise<string> {
    return app.getVersion();
  }

  async getStatus(): Promise<UpdateStatus> {
    return this._status$.getValue();
  }

  async checkForUpdates(): Promise<IUpdateInfo | null> {
    if (!app.isPackaged) {
      this._logService.warn('[UpdaterService] Skipping update check in development mode');
      return null;
    }

    // A new check would drop the status the install button depends on.
    const status = this._status$.getValue();
    if (status === UpdateStatus.DOWNLOADING || status === UpdateStatus.DOWNLOADED) {
      return this._updateInfo$.getValue();
    }

    if (this._inFlightCheck) {
      return this._inFlightCheck;
    }

    this._inFlightCheck = this._doCheckForUpdates();
    try {
      return await this._inFlightCheck;
    } finally {
      this._inFlightCheck = null;
    }
  }

  async downloadUpdate(): Promise<void> {
    if (!app.isPackaged) {
      this._logService.warn('[UpdaterService] Skipping download in development mode');
      return;
    }

    this._status$.next(UpdateStatus.DOWNLOADING);
    await this._applyProxy();
    await autoUpdater.downloadUpdate();
  }

  async quitAndInstall(isSilent = false, isForceRunAfter = true): Promise<void> {
    // Only DOWNLOADED guarantees an installable artifact (mac: squirrelDownloadedUpdate,
    // win/linux: installerPath); in any other state quitAndInstall leaves the app running,
    // and a stale markWillQuit() would disable close-to-tray for the session.
    if (this._status$.getValue() !== UpdateStatus.DOWNLOADED) {
      this._logService.warn('[UpdaterService] quitAndInstall ignored: update not downloaded');
      return;
    }
    this._windowManagerService.markWillQuit();
    autoUpdater.quitAndInstall(isSilent, isForceRunAfter);
  }

  // The GitHub provider picks the release itself: stable builds follow /releases/latest, and
  // prerelease builds (allowPrerelease is derived from the running version) take the newest
  // stable or beta release. Status, info and errors are published by the autoUpdater event handlers.
  private async _doCheckForUpdates(): Promise<IUpdateInfo | null> {
    await this._applyProxy();

    // Chromium keeps an unreachable host pending for minutes, and autoUpdater hands that same
    // pending check to every retry, so the connection has to be torn down.
    this._checkTimedOut = false;
    const timeout = setTimeout(() => {
      this._checkTimedOut = true;
      void autoUpdater.netSession.closeAllConnections();
    }, CHECK_TIMEOUT_MS);

    try {
      const result = await autoUpdater.checkForUpdates();
      return result?.isUpdateAvailable ? mapUpdateInfo(result.updateInfo) : null;
    } catch (err) {
      throw this._describeError(err);
    } finally {
      clearTimeout(timeout);
      this._checkTimedOut = false;
    }
  }

  /** Runs before autoUpdater takes over, so it reports its own failure. */
  private async _applyProxy(): Promise<void> {
    try {
      this._proxy = await this._networkConfigService.get('proxy');
      await autoUpdater.netSession.setProxy(toElectronProxyConfig(this._proxy));
    } catch (err) {
      this._publishError(err);
      throw err;
    }
  }

  private _publishError(err: unknown): void {
    const { message, stack } = this._describeError(err);
    this._logService.warn('[UpdaterService] Update failed:', message);
    this._status$.next(UpdateStatus.ERROR);
    this._error$.next({ message, stack });
  }

  private _describeError(err: unknown): Error {
    if (this._checkTimedOut) {
      return new Error(`Update server did not respond within ${CHECK_TIMEOUT_MS / 1000}s`);
    }
    return err instanceof Error ? err : new Error(String(err));
  }

  private _startAutoCheck(): void {
    if (!app.isPackaged) {
      return;
    }

    this.disposeWithMe(
      timer(INITIAL_CHECK_DELAY_MS, AUTO_CHECK_INTERVAL_MS).pipe(
        switchMap(() => this.checkForUpdates().catch(() => null))
      ).subscribe()
    );
  }

  private _bindEvents(): void {
    autoUpdater.on('checking-for-update', () => {
      this._status$.next(UpdateStatus.CHECKING);
    });

    autoUpdater.on('update-available', (info) => {
      this._status$.next(UpdateStatus.AVAILABLE);
      this._updateInfo$.next(mapUpdateInfo(info));
    });

    autoUpdater.on('update-not-available', () => {
      this._status$.next(UpdateStatus.NOT_AVAILABLE);
    });

    autoUpdater.on('download-progress', (progress) => {
      this._status$.next(UpdateStatus.DOWNLOADING);
      this._progress$.next({
        bytesPerSecond: progress.bytesPerSecond,
        percent: progress.percent,
        transferred: progress.transferred,
        total: progress.total,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      this._status$.next(UpdateStatus.DOWNLOADED);
      this._updateInfo$.next(mapUpdateInfo(info));
    });

    autoUpdater.on('error', (err) => this._publishError(err));

    autoUpdater.on('login', (authInfo: AuthInfo, callback) => {
      if (authInfo.isProxy && this._proxy?.enabled && this._proxy.username) {
        callback(this._proxy.username, this._proxy.password);
        return;
      }
      (callback as () => void)();
    });
  }
}

function toElectronProxyConfig(proxy: INetworkProxyConfig): ProxyConfig {
  if (!proxy.enabled) {
    return { mode: 'system' };
  }
  const scheme = proxy.type === 'socks5' ? 'socks5' : 'http';
  const host = proxy.host.includes(':') ? `[${proxy.host}]` : proxy.host;
  return { mode: 'fixed_servers', proxyRules: `${scheme}://${host}:${proxy.port}` };
}

function mapUpdateInfo(info: { version: string; releaseDate: string; releaseNotes?: string | { version: string; note: string | null }[] | null }): IUpdateInfo {
  let releaseNotes: string | null = null;
  if (typeof info.releaseNotes === 'string') {
    releaseNotes = info.releaseNotes;
  } else if (Array.isArray(info.releaseNotes)) {
    releaseNotes = info.releaseNotes.map((n) => `${n.version}: ${n.note ?? ''}`).join('\n');
  }

  return {
    version: info.version,
    releaseDate: info.releaseDate,
    releaseNotes,
  };
}
