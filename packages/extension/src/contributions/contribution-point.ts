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

import type { IDisposable } from '@termlnk/core';
import type { z } from 'zod';
import type { IExtensionDescription } from '../models/extension-description';
import { createIdentifier } from '@termlnk/core';

/**
 * `apply()` is invoked once per contributing extension; the returned
 * disposable rolls back that extension's contribution specifically.
 */
export interface IContributionPoint<T = unknown> {
  /** Manifest key under `contributes` (e.g. `'commands'`, `'providers'`) */
  readonly name: string;

  readonly schema: z.ZodType<T>;

  apply(description: IExtensionDescription, value: T): IDisposable;
}

/**
 * Late-arriving points trigger a retroactive replay against already-registered
 * extension contributions, so business plugin registration order does not matter.
 */
export interface IContributionPointRegistry {
  /**
   * Throws if `point.name` is already registered. The returned disposable removes
   * the point and disposes every per-extension binding created through it.
   */
  register<T>(point: IContributionPoint<T>): IDisposable;

  getPoint(name: string): IContributionPoint<unknown> | undefined;

  /** Queues the entry for replay if the point is not yet registered. */
  applyContribution(
    pointName: string,
    description: IExtensionDescription,
    value: unknown,
    onApplied: (disposable: IDisposable) => void
  ): void;

  dropPendingFor(extensionId: string): void;
}

export const IContributionPointRegistry = createIdentifier<IContributionPointRegistry>('extension.contribution-point-registry');
