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

import type { IExtensionHookContribution, IExtensionHookInvocation } from '../bridge/extension-contribution';
import type { HookInputOf, HookOutputOf } from './hook-contracts';
import type { ExtensionHookName } from './hook-names';
import { createIdentifier, Disposable, ILogService } from '@termlnk/core';
import { lastValueFrom } from 'rxjs';
import { IExtensionRuntimeService } from '../bridge/extension-runtime.service';

export const EXTENSION_HOOK_TIMEOUT_MS = 5000;

/**
 * Dispatches hooks to subscribed extensions, ordered by descending priority. Every extension
 * call is bounded by `EXTENSION_HOOK_TIMEOUT_MS`; a failing or slow extension is skipped.
 */
export interface IExtensionHookService {
  hasListeners(hook: string): boolean;

  /** Awaits every subscriber in turn; each one sees the previous output. Stops at `cancel: true`. */
  intercept<T extends ExtensionHookName>(hook: T, input: HookInputOf<T>, output: HookOutputOf<T>): Promise<HookOutputOf<T>>;

  /** Fire-and-forget. */
  notify<T extends ExtensionHookName>(hook: T, input: HookInputOf<T>): void;
  notify(eventId: string, payload: unknown): void;
}

export const IExtensionHookService = createIdentifier<IExtensionHookService>('extension.hook-service');

export class ExtensionHookService extends Disposable implements IExtensionHookService {
  constructor(
    @IExtensionRuntimeService private readonly _runtimeService: IExtensionRuntimeService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  hasListeners(hook: string): boolean {
    return this._runtimeService.getContributions().some((c) => c.kind === 'hook' && c.id === hook);
  }

  async intercept<T extends ExtensionHookName>(hook: T, input: HookInputOf<T>, output: HookOutputOf<T>): Promise<HookOutputOf<T>> {
    let current = { ...output } as Record<string, unknown>;
    for (const subscriber of this._subscribers(hook)) {
      const payload: IExtensionHookInvocation = { input, output: current };
      try {
        const next = await lastValueFrom(
          this._runtimeService.invoke(subscriber, payload, { timeoutMs: EXTENSION_HOOK_TIMEOUT_MS }),
          { defaultValue: current }
        );
        if (isRecord(next)) {
          current = next;
        }
      } catch (err) {
        this._logService.warn('[ExtensionHookService]', `"${hook}" listener of ${subscriber.extensionId} failed`, err);
      }
      if (current.cancel === true) {
        break;
      }
    }
    return current as HookOutputOf<T>;
  }

  notify(hook: string, input: unknown): void {
    for (const subscriber of this._subscribers(hook)) {
      const payload: IExtensionHookInvocation = { input, output: {} };
      this._runtimeService.invoke(subscriber, payload, { timeoutMs: EXTENSION_HOOK_TIMEOUT_MS }).subscribe({
        error: (err) => this._logService.warn('[ExtensionHookService]', `"${hook}" listener of ${subscriber.extensionId} failed`, err),
      });
    }
  }

  private _subscribers(hook: string): IExtensionHookContribution[] {
    return this._runtimeService.getContributions()
      .filter((c): c is IExtensionHookContribution => c.kind === 'hook' && c.id === hook)
      .sort((a, b) => b.descriptor.priority - a.descriptor.priority);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
