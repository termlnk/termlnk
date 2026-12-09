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
import { createIdentifier } from '@termlnk/core';

export interface IExtensionInvokeOptions {
  /** Applies to the whole invocation, including every streamed value. */
  readonly timeoutMs?: number;
}

/**
 * Runtime contributions (tools, providers, hook subscriptions) of activated extensions.
 * The renderer implementation executes extension code locally; the main-process implementation
 * routes each invocation to a connected renderer through `IExtensionBridgeService`.
 */
export interface IExtensionRuntimeService {
  readonly contributions$: Observable<ReadonlyArray<ExtensionContribution>>;

  getContributions(): ReadonlyArray<ExtensionContribution>;

  /**
   * Cold: nothing runs until subscribed, and unsubscribing cancels the invocation. Unary calls
   * emit once; streaming provider calls emit every delta. Fails with `ExtensionInvocationError`.
   */
  invoke(ref: IExtensionContributionRef, payload: unknown, options?: IExtensionInvokeOptions): Observable<unknown>;
}

export const IExtensionRuntimeService = createIdentifier<IExtensionRuntimeService>('extension.runtime-service');
