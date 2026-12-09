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
import { defer, filter, from, map, merge, of, share, switchMap } from 'rxjs';
import { Disposable } from '../../common/lifecycle';

/** Typed, normalized access to the persisted sub-keys of one plugin config key. */
export interface IConfigFieldService<TFields extends object> {
  /** Never rejects: read failures resolve with the field default. */
  get<K extends keyof TFields & string>(field: K): Promise<TFields[K]>;
  /** Normalizes before persisting and resolves with the stored value. */
  set<K extends keyof TFields & string>(field: K, value: TFields[K]): Promise<TFields[K]>;
  /** Emits the current value, then again after every change to the field. */
  watch<K extends keyof TFields & string>(field: K): Observable<TFields[K]>;
}

export interface IConfigFieldStorage {
  getField(key: string, field: string): Promise<unknown>;
  setField(key: string, field: string, value: unknown): Promise<void>;
  readonly changed$: Observable<{ key: string; subKey?: string }>;
}

export type ConfigFieldNormalizer<TFields extends object> = <K extends keyof TFields & string>(field: K, value: unknown) => TFields[K];

export abstract class ConfigFieldService<TFields extends object> extends Disposable implements IConfigFieldService<TFields> {
  private readonly _changedSubKey$: Observable<string | undefined>;

  constructor(
    private readonly _storage: IConfigFieldStorage,
    private readonly _key: string,
    private readonly _normalize: ConfigFieldNormalizer<TFields>,
    private readonly _onReadError: (error: unknown) => void
  ) {
    super();

    this._changedSubKey$ = defer(() => this._storage.changed$).pipe(
      filter((event) => event.key === this._key),
      map((event) => event.subKey),
      share()
    );
  }

  async get<K extends keyof TFields & string>(field: K): Promise<TFields[K]> {
    try {
      return this._normalize(field, await this._storage.getField(this._key, field));
    } catch (error) {
      this._onReadError(error);
      return this._normalize(field, null);
    }
  }

  async set<K extends keyof TFields & string>(field: K, value: TFields[K]): Promise<TFields[K]> {
    const normalized = this._normalize(field, value);
    await this._storage.setField(this._key, field, normalized);
    return normalized;
  }

  watch<K extends keyof TFields & string>(field: K): Observable<TFields[K]> {
    const changed$ = this._changedSubKey$.pipe(filter((subKey) => subKey === undefined || subKey === field));
    return merge(of(field), changed$).pipe(switchMap(() => from(this.get(field))));
  }
}
