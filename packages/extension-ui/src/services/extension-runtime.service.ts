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
import type { ExtensionContribution, IExtensionContributionRef, IExtensionInvokeOptions, IExtensionRuntimeService } from '@termlnk/extension';
import type { ObservableInput } from 'rxjs';
import { Disposable, toDisposable } from '@termlnk/core';
import { CONTRIBUTION_PERMISSIONS, ExtensionInvocationError, getContributionKey, IPermissionService } from '@termlnk/extension';
import { BehaviorSubject, from, Observable } from 'rxjs';

export type ExtensionContributionHandler = (payload: unknown, signal: AbortSignal) => ObservableInput<unknown>;

interface IEntry {
  readonly contribution: ExtensionContribution;
  readonly handler: ExtensionContributionHandler;
}

/**
 * Renderer-side runtime: owns the handlers registered through the extension API and executes
 * them locally. Contributions whose permission is revoked are hidden and refuse invocation.
 */
export class ExtensionRuntimeService extends Disposable implements IExtensionRuntimeService {
  private readonly _entries = new Map<string, IEntry>();

  private readonly _contributions$ = new BehaviorSubject<ReadonlyArray<ExtensionContribution>>([]);
  readonly contributions$ = this._contributions$.asObservable();

  constructor(
    @IPermissionService private readonly _permissionService: IPermissionService
  ) {
    super();
    this.disposeWithMe(this._permissionService.changed$.subscribe(() => this._publish()));
  }

  override dispose(): void {
    super.dispose();
    this._entries.clear();
    this._contributions$.complete();
  }

  register(contribution: ExtensionContribution, handler: ExtensionContributionHandler): IDisposable {
    const key = getContributionKey(contribution);
    const entry: IEntry = { contribution, handler };
    this._entries.set(key, entry);
    this._publish();

    return toDisposable(() => {
      if (this._entries.get(key) === entry) {
        this._entries.delete(key);
        this._publish();
      }
    });
  }

  getContributions(): ReadonlyArray<ExtensionContribution> {
    return this._contributions$.getValue();
  }

  invoke(ref: IExtensionContributionRef, payload: unknown, options?: IExtensionInvokeOptions): Observable<unknown> {
    return new Observable<unknown>((subscriber) => {
      const key = getContributionKey(ref);
      const entry = this._entries.get(key);
      if (!entry) {
        subscriber.error(new ExtensionInvocationError('not-found', `${key} is not registered`));
        return;
      }
      if (!this._isAllowed(entry.contribution)) {
        subscriber.error(new ExtensionInvocationError('denied', `${ref.extensionId} lacks the permission for ${key}`));
        return;
      }

      const controller = new AbortController();
      const timer = options?.timeoutMs === undefined
        ? undefined
        : setTimeout(() => {
          subscriber.error(new ExtensionInvocationError('timeout', `${key} timed out after ${options.timeoutMs}ms`));
        }, options.timeoutMs);

      let source: Observable<unknown>;
      try {
        source = from(entry.handler(payload, controller.signal));
      } catch (err) {
        clearTimeout(timer);
        subscriber.error(ExtensionInvocationError.from(err));
        return;
      }

      const subscription = source.subscribe({
        next: (value) => subscriber.next(value),
        error: (err) => subscriber.error(ExtensionInvocationError.from(err)),
        complete: () => subscriber.complete(),
      });

      return () => {
        clearTimeout(timer);
        subscription.unsubscribe();
        controller.abort();
      };
    });
  }

  private _isAllowed(contribution: ExtensionContribution): boolean {
    const permission = CONTRIBUTION_PERMISSIONS[contribution.kind];
    return permission === null || this._permissionService.check(contribution.extensionId, permission) === 'granted';
  }

  private _publish(): void {
    const next = [...this._entries.values()]
      .map((entry) => entry.contribution)
      .filter((contribution) => this._isAllowed(contribution));
    const current = this._contributions$.getValue();
    if (next.length !== current.length || next.some((c, i) => c !== current[i])) {
      this._contributions$.next(next);
    }
  }
}
