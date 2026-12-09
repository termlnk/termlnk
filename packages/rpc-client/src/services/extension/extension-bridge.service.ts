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

import type { ExtensionBridgeRequest, ExtensionBridgeResponse, ExtensionContribution, IExtensionBridgeService } from '@termlnk/extension';
import type { Observable } from 'rxjs';
import { Disposable } from '@termlnk/core';
import { trpcSubscriptionToObservable } from '@termlnk/rpc';
import { IRPCClientService } from '../rpc-client.service';

export class ExtensionBridgeService extends Disposable implements IExtensionBridgeService {
  constructor(
    @IRPCClientService private readonly _rpcClientService: IRPCClientService
  ) {
    super();
  }

  connect(clientId: string): Observable<ExtensionBridgeRequest> {
    return trpcSubscriptionToObservable<unknown>((opts) => this._client().connect.subscribe({ clientId }, opts)) as Observable<ExtensionBridgeRequest>;
  }

  async setContributions(clientId: string, contributions: ReadonlyArray<ExtensionContribution>): Promise<void> {
    await this._client().setContributions.mutate({ clientId, contributions });
  }

  async respond(clientId: string, responses: ReadonlyArray<ExtensionBridgeResponse>): Promise<void> {
    await this._client().respond.mutate({ clientId, responses });
  }

  private _client() {
    return this._rpcClientService.getClient().extensionBridge;
  }
}
