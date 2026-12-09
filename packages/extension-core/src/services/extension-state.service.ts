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

import type { IExtensionStateData, IExtensionStateService } from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { Disposable, ILogService, Inject } from '@termlnk/core';
import { ConfigRepository } from '@termlnk/database';
import { EXTENSION_PLUGIN_CONFIG_KEY } from '@termlnk/extension';
import { BehaviorSubject, filter } from 'rxjs';

const STATE_FIELD = 'extensionState';
const DEV_PATHS_FIELD = 'devPaths';

export class ExtensionStateService extends Disposable implements IExtensionStateService {
  private readonly _disabledExtensions$ = new BehaviorSubject<ReadonlySet<string>>(new Set());
  readonly disabledExtensions$: Observable<ReadonlySet<string>> = this._disabledExtensions$.asObservable();

  private _devPaths = new Set<string>();
  private _queue: Promise<unknown> = Promise.resolve();
  private _loaded: Promise<void> | null = null;

  constructor(
    @ILogService private readonly _logService: ILogService,
    @Inject(ConfigRepository) private readonly _configRepository: ConfigRepository
  ) {
    super();

    // Derived from storage so enable / disable written by WebDAV sync reaches running clients.
    this.disposeWithMe(this._configRepository.changed$.pipe(
      filter((e) => e.key === EXTENSION_PLUGIN_CONFIG_KEY && (e.subKey === undefined || e.subKey === STATE_FIELD))
    ).subscribe(() => {
      this._enqueue(async () => this._setDisabled(await this._readDisabled()))
        .catch((err) => this._logService.error('[ExtensionStateService]', 'Failed to read extension state', err));
    }));
  }

  override dispose(): void {
    super.dispose();
    this._disabledExtensions$.complete();
    this._devPaths.clear();
  }

  load(): Promise<void> {
    this._loaded ??= this._enqueue(async () => {
      try {
        this._setDisabled(await this._readDisabled());
        const devPaths = await this._configRepository.getField<string[]>(EXTENSION_PLUGIN_CONFIG_KEY, DEV_PATHS_FIELD);
        if (Array.isArray(devPaths)) {
          this._devPaths = new Set(devPaths);
        }
      } catch (err) {
        this._logService.warn('[ExtensionStateService]', 'Failed to load extension state from database', err);
      }
    });
    return this._loaded;
  }

  enable(extensionId: string): Promise<void> {
    return this._updateDisabled((disabled) => disabled.delete(extensionId));
  }

  disable(extensionId: string): Promise<void> {
    return this._updateDisabled((disabled) => disabled.add(extensionId));
  }

  getDevExtensionPaths(): string[] {
    return [...this._devPaths];
  }

  addDevExtensionPath(path: string): Promise<void> {
    this._devPaths.add(path);
    return this._saveDevPaths();
  }

  removeDevExtensionPath(path: string): Promise<void> {
    this._devPaths.delete(path);
    return this._saveDevPaths();
  }

  private async _readDisabled(): Promise<Set<string>> {
    const data = await this._configRepository.getField<IExtensionStateData>(EXTENSION_PLUGIN_CONFIG_KEY, STATE_FIELD);
    return new Set(Array.isArray(data?.disabled) ? data.disabled : []);
  }

  private _setDisabled(next: ReadonlySet<string>): void {
    const current = this._disabledExtensions$.getValue();
    if (next.size !== current.size || [...next].some((id) => !current.has(id))) {
      this._disabledExtensions$.next(next);
    }
  }

  /** Read-modify-write against storage, so a synced list that has not been re-read yet is never overwritten. */
  private _updateDisabled(mutate: (disabled: Set<string>) => void): Promise<void> {
    return this._enqueue(async () => {
      const disabled = await this._readDisabled();
      mutate(disabled);
      const data: IExtensionStateData = { disabled: [...disabled] };
      await this._configRepository.setField(EXTENSION_PLUGIN_CONFIG_KEY, STATE_FIELD, data);
      this._setDisabled(disabled);
    });
  }

  private async _saveDevPaths(): Promise<void> {
    await this._configRepository.setField(EXTENSION_PLUGIN_CONFIG_KEY, DEV_PATHS_FIELD, [...this._devPaths]);
  }

  private _enqueue(work: () => Promise<void>): Promise<void> {
    const task = this._queue.then(work);
    this._queue = task.catch(() => {});
    return task;
  }
}
