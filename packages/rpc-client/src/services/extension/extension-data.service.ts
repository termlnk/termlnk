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

import type { ExtensionPermission, IExtensionDataService, IExtensionPermissionChange, PermissionGrant } from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { Disposable } from '@termlnk/core';
import { trpcSubscriptionToObservable } from '@termlnk/rpc';
import { IRPCClientService } from '../rpc-client.service';

export class ExtensionDataService extends Disposable implements IExtensionDataService {
  readonly permissionChanged$: Observable<IExtensionPermissionChange>;

  constructor(
    @IRPCClientService private readonly _rpcClientService: IRPCClientService
  ) {
    super();
    this.permissionChanged$ = trpcSubscriptionToObservable<IExtensionPermissionChange>((opts) => this._client().permissionChanged$.subscribe(undefined, opts));
  }

  getGlobalState(extensionId: string): Promise<Record<string, unknown>> {
    return this._client().getGlobalState.query({ extensionId });
  }

  async setGlobalState(extensionId: string, key: string, value: unknown): Promise<void> {
    await this._client().setGlobalState.mutate({ extensionId, key, value });
  }

  getSecret(extensionId: string, key: string): Promise<string | null> {
    return this._client().getSecret.query({ extensionId, key });
  }

  async storeSecret(extensionId: string, key: string, value: string): Promise<void> {
    await this._client().storeSecret.mutate({ extensionId, key, value });
  }

  async deleteSecret(extensionId: string, key: string): Promise<void> {
    await this._client().deleteSecret.mutate({ extensionId, key });
  }

  getPermissionDecisions(extensionId: string): Promise<Partial<Record<ExtensionPermission, PermissionGrant>>> {
    return this._client().getPermissionDecisions.query({ extensionId });
  }

  async setPermissionDecision(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): Promise<void> {
    await this._client().setPermissionDecision.mutate({ extensionId, permission, decision });
  }

  async clear(extensionId: string): Promise<void> {
    await this._client().clear.mutate({ extensionId });
  }

  private _client() {
    return this._rpcClientService.getClient().extensionData;
  }
}
