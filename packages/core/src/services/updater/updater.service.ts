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

import type { Observable } from 'rxjs';
import type { IUpdateError, IUpdateInfo, IUpdateProgress, UpdateStatus } from './type';
import { createIdentifier } from '../../common/di';

/**
 * Host-agnostic update contract, consumed by both main and renderer processes.
 * UI adjusts via IHostEnvironmentService and never branches on the concrete implementation.
 */
export interface IUpdaterService {
  status$: Observable<UpdateStatus>;
  /**
   * Must emit the current value on subscribe so late subscribers
   * (e.g. a dialog opened on status=AVAILABLE) don't miss it.
   */
  updateInfo$: Observable<IUpdateInfo | null>;
  progress$: Observable<IUpdateProgress>;
  error$: Observable<IUpdateError>;

  getCurrentVersion(): Promise<string>;
  getStatus(): Promise<UpdateStatus>;
  /** Resolves null when up to date; rejects when the check fails, after status$ and error$ have emitted. */
  checkForUpdates(): Promise<IUpdateInfo | null>;
  /** May reject with NOT_SUPPORTED on shells that don't ship in-app installers. */
  downloadUpdate(): Promise<void>;
  /** May reject with NOT_SUPPORTED on shells that don't ship in-app installers. */
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): Promise<void>;
}

export const IUpdaterService = createIdentifier<IUpdaterService>('core.updater-service');
