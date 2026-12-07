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

import type { ISyncError, ISyncService, ISyncSettings, ISyncSettingsInput, ISyncState, ISyncTestResult } from '@termlnk/sync';
import type { Observable } from 'rxjs';
import { Disposable } from '@termlnk/core';
import { trpcSubscriptionToObservable } from '@termlnk/rpc';
import { IRPCClientService } from '../rpc-client.service';

export class SyncService extends Disposable implements ISyncService {
  readonly state$: Observable<ISyncState>;

  constructor(
    @IRPCClientService private readonly _rpcClientService: IRPCClientService
  ) {
    super();
    this.state$ = trpcSubscriptionToObservable<ISyncState>((opts) => this._client().state$.subscribe(undefined, opts));
  }

  getSettings(): Promise<ISyncSettings> {
    return this._client().getSettings.query();
  }

  async saveSettings(input: ISyncSettingsInput): Promise<void> {
    await this._client().saveSettings.mutate(input);
  }

  testConnection(input: ISyncSettingsInput): Promise<ISyncTestResult> {
    return this._client().testConnection.mutate(input);
  }

  async setEnabled(enabled: boolean): Promise<void> {
    await this._client().setEnabled.mutate({ enabled });
  }

  async syncNow(): Promise<void> {
    await this._client().syncNow.mutate();
  }

  unlock(passphrase: string): Promise<ISyncError | null> {
    return this._client().unlock.mutate({ passphrase });
  }

  setEncryption(passphrase: string | null): Promise<ISyncError | null> {
    return this._client().setEncryption.mutate({ passphrase });
  }

  private _client() {
    return this._rpcClientService.getClient().sync;
  }
}
