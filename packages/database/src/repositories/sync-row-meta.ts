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

import type { ISyncRowMetaEntity } from '../entities/sync-row-meta';
import { Disposable } from '@termlnk/core';
import { and, eq } from 'drizzle-orm';
import { syncRowMetaEntity } from '../entities/sync-row-meta';
import { IDBAdaptorService } from '../services/db-adaptor.service';

export interface ISyncRowMetaKey {
  readonly resource: string;
  readonly entityId: string;
}

export class SyncRowMetaRepository extends Disposable {
  constructor(
    @IDBAdaptorService private readonly _dbService: IDBAdaptorService
  ) {
    super();
  }

  private get _db() {
    return this._dbService.db;
  }

  async getAll(): Promise<ISyncRowMetaEntity[]> {
    return this._db.select().from(syncRowMetaEntity);
  }

  async upsertMany(metas: readonly ISyncRowMetaEntity[]): Promise<void> {
    if (metas.length === 0) {
      return;
    }
    this._db.transaction((tx) => {
      for (const meta of metas) {
        tx.insert(syncRowMetaEntity)
          .values(meta)
          .onConflictDoUpdate({
            target: [syncRowMetaEntity.resource, syncRowMetaEntity.entityId],
            set: { hash: meta.hash, updatedAt: meta.updatedAt, deviceId: meta.deviceId, deleted: meta.deleted },
          })
          .run();
      }
    });
  }

  async deleteMany(keys: readonly ISyncRowMetaKey[]): Promise<void> {
    if (keys.length === 0) {
      return;
    }
    this._db.transaction((tx) => {
      for (const key of keys) {
        tx.delete(syncRowMetaEntity)
          .where(and(eq(syncRowMetaEntity.resource, key.resource), eq(syncRowMetaEntity.entityId, key.entityId)))
          .run();
      }
    });
  }

  async clear(): Promise<void> {
    await this._db.delete(syncRowMetaEntity);
  }
}
