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

import type { IExtensionCatalog, IExtensionCatalogService, IExtensionInstallRequest } from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { Disposable } from '@termlnk/core';
import { trpcSubscriptionToObservable } from '@termlnk/rpc';
import { IRPCClientService } from '../rpc-client.service';

export class ExtensionCatalogService extends Disposable implements IExtensionCatalogService {
  readonly catalog$: Observable<IExtensionCatalog>;

  constructor(
    @IRPCClientService private readonly _rpcClientService: IRPCClientService
  ) {
    super();
    this.catalog$ = trpcSubscriptionToObservable<IExtensionCatalog>((opts) => this._client().catalog$.subscribe(undefined, opts));
  }

  install(request: IExtensionInstallRequest): Promise<IExtensionCatalog> {
    return this._client().install.mutate(request);
  }

  uninstall(extensionId: string): Promise<IExtensionCatalog> {
    return this._client().uninstall.mutate(extensionId);
  }

  addDevExtension(path: string): Promise<IExtensionCatalog> {
    return this._client().addDevExtension.mutate(path);
  }

  removeDevExtension(extensionId: string): Promise<IExtensionCatalog> {
    return this._client().removeDevExtension.mutate(extensionId);
  }

  enable(extensionId: string): Promise<IExtensionCatalog> {
    return this._client().enable.mutate(extensionId);
  }

  disable(extensionId: string): Promise<IExtensionCatalog> {
    return this._client().disable.mutate(extensionId);
  }

  rescan(extensionId: string): Promise<IExtensionCatalog> {
    return this._client().rescan.mutate(extensionId);
  }

  private _client() {
    return this._rpcClientService.getClient().extensionCatalog;
  }
}
