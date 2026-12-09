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
import type { IResourceAdapter } from './resource-adapter';
import { Inject } from '@termlnk/core';
import { ConfigRepository } from '@termlnk/database';
import { filter, map } from 'rxjs';
import { NON_SYNCABLE_CONFIG_FIELDS, NON_SYNCABLE_CONFIG_KEYS } from '../common/constants';

// `<key>::<subKey>`; an empty subKey stands for a non-object value stored under the whole key.
const DELIMITER = '::';

function toEntityId(key: string, subKey: string): string {
  return `${key}${DELIMITER}${subKey}`;
}

function parseEntityId(entityId: string): { key: string; subKey: string } {
  const index = entityId.indexOf(DELIMITER);
  if (index < 0) {
    return { key: entityId, subKey: '' };
  }
  return { key: entityId.slice(0, index), subKey: entityId.slice(index + DELIMITER.length) };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// Config values are nested JSON per plugin key; syncing per top-level subKey keeps two devices
// that edit different settings of the same plugin from overwriting each other.
export class ConfigAdapter implements IResourceAdapter {
  readonly resource = 'config';
  readonly changed$: Observable<string>;

  constructor(@Inject(ConfigRepository) private readonly _repo: ConfigRepository) {
    this.changed$ = this._repo.changed$.pipe(
      filter((e) => !NON_SYNCABLE_CONFIG_KEYS.has(e.key)),
      map((e) => toEntityId(e.key, e.subKey ?? '')),
      filter((entityId) => !NON_SYNCABLE_CONFIG_FIELDS.has(entityId))
    );
  }

  async list(): Promise<Map<string, unknown>> {
    const out = new Map<string, unknown>();
    for (const entry of await this._repo.getAll()) {
      if (NON_SYNCABLE_CONFIG_KEYS.has(entry.key)) {
        continue;
      }
      if (!isPlainObject(entry.value)) {
        out.set(toEntityId(entry.key, ''), entry.value);
        continue;
      }
      for (const [subKey, value] of Object.entries(entry.value)) {
        const entityId = toEntityId(entry.key, subKey);
        if (!NON_SYNCABLE_CONFIG_FIELDS.has(entityId)) {
          out.set(entityId, value);
        }
      }
    }
    return out;
  }

  async upsert(entityId: string, data: unknown): Promise<void> {
    const { key, subKey } = parseEntityId(entityId);
    if (NON_SYNCABLE_CONFIG_KEYS.has(key) || NON_SYNCABLE_CONFIG_FIELDS.has(entityId)) {
      return;
    }
    if (subKey === '') {
      await this._repo.set(key, data);
      return;
    }
    await this._repo.setField(key, subKey, data);
  }

  async delete(entityId: string): Promise<void> {
    const { key, subKey } = parseEntityId(entityId);
    if (NON_SYNCABLE_CONFIG_KEYS.has(key) || NON_SYNCABLE_CONFIG_FIELDS.has(entityId)) {
      return;
    }
    if (subKey === '') {
      await this._repo.delete(key);
      return;
    }
    await this._repo.deleteField(key, subKey);
  }
}
