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

import type { IAICustomModelEntityInsert, IAIProviderEntityInsert, IAIProviderModelEntityInsert, IMcpServerEntityInsert, ISkillEntityInsert } from '@termlnk/database';
import type { Observable } from 'rxjs';
import type { IResourceAdapter } from './resource-adapter';
import { Inject } from '@termlnk/core';
import { McpServerRepository, ProviderRepository, SkillRepository } from '@termlnk/database';
import { map } from 'rxjs';
import { omitFields, toRecordMap } from './resource-adapter';

// Three tables fold onto the `ai_provider` resource; the entityId prefix selects the table.
const PROVIDER_PREFIX = 'prov:';
const MODEL_CONFIG_PREFIX = 'pmod:';
const CUSTOM_MODEL_PREFIX = 'cmod:';

const CHANGE_PREFIX = {
  provider: PROVIDER_PREFIX,
  'model-config': MODEL_CONFIG_PREFIX,
  'custom-model': CUSTOM_MODEL_PREFIX,
} as const;

export class ProviderAdapter implements IResourceAdapter {
  readonly resource = 'ai_provider';
  readonly changed$: Observable<string>;

  constructor(@Inject(ProviderRepository) private readonly _repo: ProviderRepository) {
    this.changed$ = this._repo.changed$.pipe(map((e) => `${CHANGE_PREFIX[e.type]}${e.id}`));
  }

  async list(): Promise<Map<string, unknown>> {
    const [providers, modelConfigs, customModels] = await Promise.all([
      this._repo.getProviders(),
      this._repo.getAllModelConfigs(),
      this._repo.getAllCustomModels(),
    ]);
    const out = new Map<string, unknown>();
    for (const row of providers) {
      out.set(`${PROVIDER_PREFIX}${row.id}`, omitFields(row, ['updatedAt']));
    }
    for (const row of modelConfigs) {
      out.set(`${MODEL_CONFIG_PREFIX}${row.id}`, omitFields(row, ['updatedAt']));
    }
    for (const row of customModels) {
      out.set(`${CUSTOM_MODEL_PREFIX}${row.id}`, omitFields(row, ['updatedAt']));
    }
    return out;
  }

  async upsert(entityId: string, data: unknown): Promise<void> {
    if (entityId.startsWith(PROVIDER_PREFIX)) {
      const id = entityId.slice(PROVIDER_PREFIX.length);
      await this._repo.upsertProvider({ ...(data as IAIProviderEntityInsert), id });
    } else if (entityId.startsWith(MODEL_CONFIG_PREFIX)) {
      const id = entityId.slice(MODEL_CONFIG_PREFIX.length);
      await this._repo.upsertModelConfig({ ...(data as IAIProviderModelEntityInsert), id });
    } else if (entityId.startsWith(CUSTOM_MODEL_PREFIX)) {
      const id = entityId.slice(CUSTOM_MODEL_PREFIX.length);
      await this._repo.upsertCustomModel({ ...(data as IAICustomModelEntityInsert), id });
    }
  }

  async delete(entityId: string): Promise<void> {
    if (entityId.startsWith(PROVIDER_PREFIX)) {
      await this._repo.deleteProvider(entityId.slice(PROVIDER_PREFIX.length));
    } else if (entityId.startsWith(MODEL_CONFIG_PREFIX)) {
      await this._repo.deleteModelConfig(entityId.slice(MODEL_CONFIG_PREFIX.length));
    } else if (entityId.startsWith(CUSTOM_MODEL_PREFIX)) {
      await this._repo.deleteCustomModel(entityId.slice(CUSTOM_MODEL_PREFIX.length));
    }
  }
}

// Connection status and discovered capabilities are rewritten by MCPClientService on every
// connect, so they stay local.
const MCP_LOCAL_FIELDS = ['updatedAt', 'status', 'lastError', 'toolCount', 'resourceCount', 'capabilities'];

export class McpServerAdapter implements IResourceAdapter {
  readonly resource = 'mcp_server';
  readonly changed$: Observable<string>;

  constructor(@Inject(McpServerRepository) private readonly _repo: McpServerRepository) {
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  async list(): Promise<Map<string, unknown>> {
    return toRecordMap(await this._repo.getAll(), (row) => omitFields(row, MCP_LOCAL_FIELDS));
  }

  async upsert(entityId: string, data: unknown): Promise<void> {
    const row = data as Omit<IMcpServerEntityInsert, 'id'>;
    if (await this._repo.getById(entityId)) {
      await this._repo.update(entityId, row);
      return;
    }
    await this._repo.create({ ...row, id: entityId });
  }

  async delete(entityId: string): Promise<void> {
    await this._repo.delete(entityId);
  }
}

// Built-in skills are re-seeded from the app bundle on every boot and never synced.
const BUILTIN_SKILL_SOURCE = 'builtin';

export class SkillAdapter implements IResourceAdapter {
  readonly resource = 'skill';
  readonly changed$: Observable<string>;

  constructor(@Inject(SkillRepository) private readonly _repo: SkillRepository) {
    // Built-in rows are absent from list(), so their events only cost a no-op sync.
    this.changed$ = this._repo.changed$.pipe(map((e) => e.id));
  }

  async list(): Promise<Map<string, unknown>> {
    const rows = (await this._repo.getAll()).filter((row) => row.source !== BUILTIN_SKILL_SOURCE);
    return toRecordMap(rows, (row) => omitFields(row, ['updatedAt']));
  }

  async upsert(entityId: string, data: unknown): Promise<void> {
    const row = data as ISkillEntityInsert;
    const existing = await this._repo.getById(entityId);
    if (row.source === BUILTIN_SKILL_SOURCE || existing?.source === BUILTIN_SKILL_SOURCE) {
      return;
    }
    await this._repo.upsert({ ...row, id: entityId });
  }

  async delete(entityId: string): Promise<void> {
    const existing = await this._repo.getById(entityId);
    if (!existing || existing.source === BUILTIN_SKILL_SOURCE) {
      return;
    }
    await this._repo.delete(entityId);
  }
}
