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

import type { IHostEntity, IIdentityEntity, IKnownHostEntity, IPortForwardingRuleEntity, ISnippetEntityInsert, ISshKeyEntity } from '@termlnk/database';
import type { Observable } from 'rxjs';
import type { SyncResourceId } from '../common/constants';
import type { IResourceAdapter } from './resource-adapter';
import { Inject } from '@termlnk/core';
import { HostRepository, IdentityRepository, KnownHostRepository, PortForwardingRuleRepository, SnippetRepository, SshKeyRepository } from '@termlnk/database';
import { map } from 'rxjs';
import { omitFields, toRecordMap } from './resource-adapter';

// `updatedAt` is bumped by $onUpdate on every write, so it never travels.
const VOLATILE_FIELDS = ['updatedAt'];

// Single-table resources whose repository exposes a verbatim sync write path.
abstract class RowResourceAdapter<T extends { id: string }> implements IResourceAdapter {
  abstract readonly resource: SyncResourceId;
  abstract readonly changed$: Observable<string>;

  protected readonly _omitted: readonly string[] = VOLATILE_FIELDS;

  protected abstract _list(): Promise<T[]>;
  protected abstract _upsert(row: T): Promise<void>;
  abstract delete(entityId: string): Promise<void>;

  async list(): Promise<Map<string, unknown>> {
    return toRecordMap(await this._list(), (row) => omitFields(row, this._omitted));
  }

  async upsert(entityId: string, data: unknown): Promise<void> {
    await this._upsert({ ...(data as T), id: entityId });
  }
}

export class HostAdapter extends RowResourceAdapter<IHostEntity> {
  readonly resource = 'host';
  readonly changed$: Observable<string>;

  // Group expand state is per-device UI state.
  protected override readonly _omitted = [...VOLATILE_FIELDS, 'expanded'];

  constructor(@Inject(HostRepository) private readonly _repo: HostRepository) {
    super();
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  protected _list(): Promise<IHostEntity[]> {
    return this._repo.getAllRows();
  }

  protected _upsert(row: IHostEntity): Promise<void> {
    return this._repo.syncUpsertRow(row);
  }

  async delete(entityId: string): Promise<void> {
    await this._repo.delete(entityId);
  }
}

export class IdentityAdapter extends RowResourceAdapter<IIdentityEntity> {
  readonly resource = 'identity';
  readonly changed$: Observable<string>;

  constructor(@Inject(IdentityRepository) private readonly _repo: IdentityRepository) {
    super();
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  protected _list(): Promise<IIdentityEntity[]> {
    return this._repo.getList();
  }

  protected _upsert(row: IIdentityEntity): Promise<void> {
    return this._repo.syncUpsertRow(row);
  }

  async delete(entityId: string): Promise<void> {
    await this._repo.delete(entityId);
  }
}

export class SshKeyAdapter extends RowResourceAdapter<ISshKeyEntity> {
  readonly resource = 'ssh_key';
  readonly changed$: Observable<string>;

  constructor(@Inject(SshKeyRepository) private readonly _repo: SshKeyRepository) {
    super();
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  protected _list(): Promise<ISshKeyEntity[]> {
    return this._repo.getList();
  }

  protected _upsert(row: ISshKeyEntity): Promise<void> {
    return this._repo.syncUpsertRow(row);
  }

  // Bypasses delete()'s in-use guard: the remote already decided.
  async delete(entityId: string): Promise<void> {
    await this._repo.syncDeleteRow(entityId);
  }
}

export class KnownHostAdapter extends RowResourceAdapter<IKnownHostEntity> {
  readonly resource = 'known_host';
  readonly changed$: Observable<string>;

  constructor(@Inject(KnownHostRepository) private readonly _repo: KnownHostRepository) {
    super();
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  protected _list(): Promise<IKnownHostEntity[]> {
    return this._repo.getList();
  }

  protected _upsert(row: IKnownHostEntity): Promise<void> {
    return this._repo.syncUpsertRow(row);
  }

  async delete(entityId: string): Promise<void> {
    await this._repo.delete(entityId);
  }
}

export class PortForwardingRuleAdapter extends RowResourceAdapter<IPortForwardingRuleEntity> {
  readonly resource = 'port_forwarding_rule';
  readonly changed$: Observable<string>;

  constructor(@Inject(PortForwardingRuleRepository) private readonly _repo: PortForwardingRuleRepository) {
    super();
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  protected _list(): Promise<IPortForwardingRuleEntity[]> {
    return this._repo.getList();
  }

  protected _upsert(row: IPortForwardingRuleEntity): Promise<void> {
    return this._repo.syncUpsertRow(row);
  }

  async delete(entityId: string): Promise<void> {
    await this._repo.delete(entityId);
  }
}

export class SnippetAdapter extends RowResourceAdapter<ISnippetEntityInsert & { id: string }> {
  readonly resource = 'snippet';
  readonly changed$: Observable<string>;

  constructor(@Inject(SnippetRepository) private readonly _repo: SnippetRepository) {
    super();
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  protected _list(): Promise<Array<ISnippetEntityInsert & { id: string }>> {
    return this._repo.getAllRows();
  }

  protected _upsert(row: ISnippetEntityInsert & { id: string }): Promise<void> {
    return this._repo.syncUpsertRow(row);
  }

  async delete(entityId: string): Promise<void> {
    await this._repo.delete(entityId);
  }
}
