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

import type { ISyncError, ISyncService, ISyncSettings, ISyncState, ISyncTestResult } from '@termlnk/sync';
import { WindowEvent } from '@termlnk/electron';
import { DEFAULT_S3_SYNC_TARGET, DEFAULT_WEBDAV_SYNC_TARGET, SyncStatus } from '@termlnk/sync';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WindowFocusSyncController } from '../controllers/window-focus-sync.controller';
import { FakeWindowManagerService, NoopLogService } from './test-helpers';

class FakeSyncService implements ISyncService {
  readonly state$ = new BehaviorSubject<ISyncState>({ status: SyncStatus.Idle, lastSyncedAt: null, error: null, encrypted: false, atomicWrites: true }).asObservable();
  syncNowCalls = 0;
  syncNowShouldThrow = false;

  async getSettings(): Promise<ISyncSettings> {
    return { enabled: true, provider: 'webdav', webdav: DEFAULT_WEBDAV_SYNC_TARGET, s3: DEFAULT_S3_SYNC_TARGET, passphrase: '' };
  }

  async saveSettings(): Promise<ISyncError | null> { return null; }
  async testConnection(): Promise<ISyncTestResult> { return { ok: true, error: null }; }
  async setEnabled(): Promise<void> {}
  async syncNow(): Promise<void> {
    this.syncNowCalls++;
    if (this.syncNowShouldThrow) {
      throw new Error('boom');
    }
  }
}

interface ITestBed {
  windowManager: FakeWindowManagerService;
  syncService: FakeSyncService;
  controller: WindowFocusSyncController;
}

function createBed(): ITestBed {
  const windowManager = new FakeWindowManagerService();
  const syncService = new FakeSyncService();
  const controller = new WindowFocusSyncController(
    windowManager,
    syncService,
    new NoopLogService()
  );
  return { windowManager, syncService, controller };
}

describe('WindowFocusSyncController', () => {
  let bed: ITestBed;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    bed?.controller.dispose();
  });

  it('triggers syncNow once on focus event after debounce window', async () => {
    bed = createBed();
    bed.windowManager.emit(1, WindowEvent.Focus);
    expect(bed.syncService.syncNowCalls).toBe(0);
    await vi.advanceTimersByTimeAsync(200);
    expect(bed.syncService.syncNowCalls).toBe(1);
  });

  it('debounces multiple rapid focus events into a single syncNow', async () => {
    bed = createBed();
    bed.windowManager.emit(1, WindowEvent.Focus);
    bed.windowManager.emit(2, WindowEvent.Focus);
    bed.windowManager.emit(1, WindowEvent.Focus);
    await vi.advanceTimersByTimeAsync(200);
    expect(bed.syncService.syncNowCalls).toBe(1);
  });

  it('does not trigger syncNow on non-Focus window events', async () => {
    bed = createBed();
    bed.windowManager.emit(1, WindowEvent.Blur);
    bed.windowManager.emit(1, WindowEvent.Hide);
    bed.windowManager.emit(1, WindowEvent.Resize);
    bed.windowManager.emit(1, WindowEvent.Maximize);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(bed.syncService.syncNowCalls).toBe(0);
  });

  it('survives syncNow exceptions without unsubscribing the focus listener', async () => {
    bed = createBed();
    bed.syncService.syncNowShouldThrow = true;
    bed.windowManager.emit(1, WindowEvent.Focus);
    await vi.advanceTimersByTimeAsync(200);
    expect(bed.syncService.syncNowCalls).toBe(1);

    bed.syncService.syncNowShouldThrow = false;
    bed.windowManager.emit(1, WindowEvent.Focus);
    await vi.advanceTimersByTimeAsync(200);
    expect(bed.syncService.syncNowCalls).toBe(2);
  });
});
