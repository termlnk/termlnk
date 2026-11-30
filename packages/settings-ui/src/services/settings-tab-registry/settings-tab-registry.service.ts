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
import type { ComponentType } from 'react';
import type { Observable } from 'rxjs';
import { createIdentifier, Disposable, ILogService, toDisposable } from '@termlnk/core';
import { BehaviorSubject, combineLatest, distinctUntilChanged, map, of, switchMap } from 'rxjs';

export interface ISettingsTabDescriptor {
  /** Extensions/plugins may use any namespaced string (e.g. `my-extension.advanced`). */
  id: string;

  labelKey: string;

  descriptionKey?: string;

  icon: ComponentType<{ className?: string }>;

  component: ComponentType;

  /**
   * Ascending. Built-in: APPEARANCE=10, PLATFORM=15, INTERFACE=20, TERMINAL=30,
   * COLOR_SCHEME=40, NETWORK=50, MCP=60, AI_PROVIDER=70, CHAT=80, SKILL=90,
   * ACCOUNT=110, SHORTCUTS=120, ABOUT=130.
   */
  order: number;

  /** When omitted, the tab is always shown. */
  visible$?: Observable<boolean>;
}

export interface ISettingsTabRegistryService {
  /** Visible tabs sorted by `order`; late subscribers receive the current snapshot. */
  readonly tabs$: Observable<ISettingsTabDescriptor[]>;

  /** Duplicate ids are rejected with a no-op Disposable: the first registration wins. */
  register(descriptor: ISettingsTabDescriptor): IDisposable;
}

export const ISettingsTabRegistryService = createIdentifier<ISettingsTabRegistryService>(
  'settings-ui.settings-tab-registry-service'
);

export class SettingsTabRegistryService extends Disposable implements ISettingsTabRegistryService {
  private readonly _descriptors$ = new BehaviorSubject<ReadonlyMap<string, ISettingsTabDescriptor>>(new Map());

  readonly tabs$: Observable<ISettingsTabDescriptor[]> = this._descriptors$.pipe(
    switchMap((descriptors) => {
      const arr = Array.from(descriptors.values());
      if (arr.length === 0) {
        return of([] as ISettingsTabDescriptor[]);
      }
      const visibles = arr.map((d) => d.visible$ ?? of(true));
      return combineLatest(visibles).pipe(
        map((flags) =>
          arr
            .filter((_, i) => flags[i])
            .sort((a, b) => a.order - b.order)
        )
      );
    }),
    distinctUntilChanged((prev, next) =>
      prev.length === next.length && prev.every((d, i) => d.id === next[i].id)
    )
  );

  constructor(
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  override dispose(): void {
    super.dispose();
    this._descriptors$.complete();
  }

  register(descriptor: ISettingsTabDescriptor): IDisposable {
    const current = this._descriptors$.getValue();
    if (current.has(descriptor.id)) {
      this._logService.warn(
        `[SettingsTabRegistry] Tab id "${descriptor.id}" already registered — duplicate ignored.`
      );
      return toDisposable(() => { /* no-op for rejected registration */ });
    }

    const next = new Map(current);
    next.set(descriptor.id, descriptor);
    this._descriptors$.next(next);
    return toDisposable(() => {
      const cur = this._descriptors$.getValue();
      // Guard against the descriptor having been replaced/removed already.
      if (cur.get(descriptor.id) === descriptor) {
        const n = new Map(cur);
        n.delete(descriptor.id);
        this._descriptors$.next(n);
      }
    });
  }
}
