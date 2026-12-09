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
import type { ExtensionContribution, IExtensionContributionRef } from './extension-contribution';
import type { ExtensionInvocationErrorCode } from './extension-invocation-error';
import { createIdentifier } from '@termlnk/core';

export type ExtensionBridgeRequest =
  | { readonly type: 'ready' }
  | { readonly type: 'invoke'; readonly requestId: string; readonly ref: IExtensionContributionRef; readonly payload: unknown }
  | { readonly type: 'cancel'; readonly requestId: string };

export type ExtensionBridgeResponse =
  | { readonly type: 'next'; readonly requestId: string; readonly value: unknown }
  | { readonly type: 'complete'; readonly requestId: string }
  | { readonly type: 'error'; readonly requestId: string; readonly code: ExtensionInvocationErrorCode; readonly message: string };

/**
 * Transport endpoint between renderer extension hosts and the main process. A client is
 * connected for exactly as long as its `connect` stream is subscribed; the stream starts
 * with `ready`, after which the client must (re)send its full contribution snapshot.
 */
export interface IExtensionBridgeService {
  connect(clientId: string): Observable<ExtensionBridgeRequest>;

  /** Replaces the client's whole snapshot. Rejects when the client is not connected. */
  setContributions(clientId: string, contributions: ReadonlyArray<ExtensionContribution>): Promise<void>;

  respond(clientId: string, responses: ReadonlyArray<ExtensionBridgeResponse>): Promise<void>;
}

export const IExtensionBridgeService = createIdentifier<IExtensionBridgeService>('extension.bridge-service');
