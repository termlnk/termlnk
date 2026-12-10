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
import type { Observable } from 'rxjs';
import type { WindowManagerService } from '../window-manager/window-manager.service';
import fs from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { Disposable, ILogService, UpdateStatus } from '@termlnk/core';
import { IWindowManagerService } from '@termlnk/electron';
import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import { BehaviorSubject, Subject, switchMap, timer } from 'rxjs';

const INITIAL_CHECK_DELAY_MS = 5 * 1000;
const AUTO_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000;

// Present at startup only if the previous session died mid-download.
const DOWNLOAD_LOCK_FILENAME = '.termlnk-download.lock';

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

  constructor(
    @ILogService private readonly _logService: ILogService,
    @IWindowManagerService private readonly _windowManagerService: WindowManagerService
  ) {
    super();

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    this._bindEvents();
    void this._cleanupOrphanedDownload();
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

    await this._writeDownloadLock();
    try {
      await autoUpdater.downloadUpdate();
    } catch (err) {
      // Synchronous throws skip the 'error' event handler, so clear the lock here.
      await this._removeDownloadLock();
      throw err;
    }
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
  // stable or beta release. Status and info are published by the autoUpdater event handlers.
  private async _doCheckForUpdates(): Promise<IUpdateInfo | null> {
    try {
      const result = await autoUpdater.checkForUpdates();
      if (!result?.isUpdateAvailable) {
        return null;
      }
      return mapUpdateInfo(result.updateInfo);
    } catch (err) {
      // The 'error' event has already moved status$ to ERROR and emitted on error$.
      this._logService.warn('[UpdaterService] Update check failed', err);
      return null;
    }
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

  // Mirrors electron-updater's getAppCacheDir(); Electron's PathName has no 'cache'.
  private _getPendingCacheDir(): string {
    let baseCachePath: string;
    if (process.platform === 'win32') {
      baseCachePath = process.env.LOCALAPPDATA || path.join(homedir(), 'AppData', 'Local');
    } else if (process.platform === 'darwin') {
      baseCachePath = path.join(homedir(), 'Library', 'Caches');
    } else {
      baseCachePath = process.env.XDG_CACHE_HOME || path.join(homedir(), '.cache');
    }
    return path.join(baseCachePath, `${app.name}-updater`, 'pending');
  }

  private _getDownloadLockPath(): string {
    return path.join(this._getPendingCacheDir(), DOWNLOAD_LOCK_FILENAME);
  }

  private async _writeDownloadLock(): Promise<void> {
    const lockPath = this._getDownloadLockPath();
    try {
      await fs.mkdir(path.dirname(lockPath), { recursive: true });
      await fs.writeFile(lockPath, String(Date.now()), 'utf-8');
    } catch (err) {
      this._logService.warn('[UpdaterService] Failed to write download lock', err);
    }
  }

  private async _removeDownloadLock(): Promise<void> {
    try {
      await fs.unlink(this._getDownloadLockPath());
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code && code !== 'ENOENT') {
        this._logService.warn('[UpdaterService] Failed to remove download lock', err);
      }
    }
  }

  // Wipes all of pending/: partial-file naming varies by electron-updater version and a stale
  // .blockmap can corrupt the next differential download.
  private async _cleanupOrphanedDownload(): Promise<void> {
    if (!app.isPackaged) {
      return;
    }

    const lockPath = this._getDownloadLockPath();
    try {
      await fs.access(lockPath);
    } catch {
      return;
    }

    const pendingDir = this._getPendingCacheDir();
    this._logService.warn(
      `[UpdaterService] Detected orphaned download from previous session, clearing ${pendingDir}`
    );

    try {
      await fs.rm(pendingDir, { recursive: true, force: true });
    } catch (err) {
      this._logService.warn('[UpdaterService] Failed to clear pending cache', err);
    }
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
      void this._removeDownloadLock();
    });

    autoUpdater.on('error', (err) => {
      void this._removeDownloadLock();
      this._status$.next(UpdateStatus.ERROR);
      this._error$.next({
        message: err.message,
        stack: err.stack,
      });
    });
  }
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
