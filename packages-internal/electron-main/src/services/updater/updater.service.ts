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
import { gt as semverGt, prerelease as semverPrerelease } from 'semver';

// electron-builder's stable channel (`latest-<os>.yml`).
const STABLE_CHANNEL = 'latest';

const INITIAL_CHECK_DELAY_MS = 5 * 1000;
const AUTO_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000;

// Present at startup only if the previous session died mid-download.
const DOWNLOAD_LOCK_FILENAME = '.termlnk-download.lock';

interface IUpdateCandidate {
  info: IUpdateInfo;
  version: string;
  channel: string;
}

export class UpdaterService extends Disposable implements IUpdaterService {
  private readonly _status$ = new BehaviorSubject<UpdateStatus>(UpdateStatus.IDLE);
  readonly status$: Observable<UpdateStatus> = this._status$.asObservable();

  private readonly _updateInfo$ = new BehaviorSubject<IUpdateInfo | null>(null);
  readonly updateInfo$: Observable<IUpdateInfo | null> = this._updateInfo$.asObservable();

  private readonly _progress$ = new Subject<IUpdateProgress>();
  readonly progress$: Observable<IUpdateProgress> = this._progress$.asObservable();

  private readonly _error$ = new Subject<IUpdateError>();
  readonly error$: Observable<IUpdateError> = this._error$.asObservable();

  private readonly _prereleaseChannel: string | null;

  // Suppresses autoUpdater event handlers so per-channel results do not flicker the status.
  private _isMultiChannelChecking = false;

  // Shared by concurrent callers (UI + scheduler) so they make one network round-trip.
  private _inFlightCheck: Promise<IUpdateInfo | null> | null = null;

  constructor(
    @ILogService private readonly _logService: ILogService,
    @IWindowManagerService private readonly _windowManagerService: WindowManagerService
  ) {
    super();

    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    this._prereleaseChannel = extractPrereleaseChannel(app.getVersion());
    if (this._prereleaseChannel) {
      this._setChannel(this._prereleaseChannel);
    }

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

  private async _doCheckForUpdates(): Promise<IUpdateInfo | null> {
    this._status$.next(UpdateStatus.CHECKING);

    const currentVersion = app.getVersion();
    const channels = this._prereleaseChannel
      ? [this._prereleaseChannel, STABLE_CHANNEL]
      : [STABLE_CHANNEL];

    const best = await this._pickBestAcrossChannels(channels, currentVersion);

    if (!best) {
      this._status$.next(UpdateStatus.NOT_AVAILABLE);
      return null;
    }

    // Pin the winning channel so a subsequent downloadUpdate() fetches the right artifact.
    this._setChannel(best.channel);
    this._status$.next(UpdateStatus.AVAILABLE);
    this._updateInfo$.next(best.info);
    return best.info;
  }

  private async _pickBestAcrossChannels(
    channels: string[],
    currentVersion: string
  ): Promise<IUpdateCandidate | null> {
    this._isMultiChannelChecking = channels.length > 1;
    try {
      let best: IUpdateCandidate | null = null;
      for (const channel of channels) {
        const candidate = await this._checkChannel(channel, currentVersion);
        if (!candidate) {
          continue;
        }
        if (!best || semverGt(candidate.version, best.version)) {
          best = candidate;
        }
      }
      return best;
    } finally {
      this._isMultiChannelChecking = false;
    }
  }

  // Errors are swallowed so one missing channel cannot break the other.
  private async _checkChannel(channel: string, currentVersion: string): Promise<IUpdateCandidate | null> {
    this._setChannel(channel);
    try {
      const result = await autoUpdater.checkForUpdates();
      if (!result) {
        return null;
      }
      const remoteVersion = result.updateInfo.version;
      if (!semverGt(remoteVersion, currentVersion)) {
        return null;
      }
      return {
        info: mapUpdateInfo(result.updateInfo),
        version: remoteVersion,
        channel,
      };
    } catch (err) {
      this._logService.warn(`[UpdaterService] Channel "${channel}" check failed`, err);
      return null;
    }
  }

  // The `channel` setter flips `allowDowngrade` to true; reset it so beta users are never rolled back to stable.
  private _setChannel(channel: string): void {
    autoUpdater.channel = channel;
    autoUpdater.allowDowngrade = false;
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
      if (!this._isMultiChannelChecking) {
        this._status$.next(UpdateStatus.CHECKING);
      }
    });

    autoUpdater.on('update-available', (info) => {
      if (!this._isMultiChannelChecking) {
        this._status$.next(UpdateStatus.AVAILABLE);
        this._updateInfo$.next(mapUpdateInfo(info));
      }
    });

    autoUpdater.on('update-not-available', () => {
      if (!this._isMultiChannelChecking) {
        this._status$.next(UpdateStatus.NOT_AVAILABLE);
      }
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
      if (!this._isMultiChannelChecking) {
        this._status$.next(UpdateStatus.ERROR);
        this._error$.next({
          message: err.message,
          stack: err.stack,
        });
      }
    });
  }
}

// "0.0.1-beta.0" -> "beta"; null for stable or invalid versions.
function extractPrereleaseChannel(version: string): string | null {
  const head = semverPrerelease(version)?.[0];
  return typeof head === 'string' ? head : null;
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
