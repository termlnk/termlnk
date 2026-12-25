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

export { DATABASE_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
export type { IDatabaseConfig } from './controllers/config.schema';
export { DEFAULT_SNIPPET_ROOT } from './entities';
export type { IAICustomModelEntity, IAICustomModelEntityInsert, IAIProviderEntity, IAIProviderEntityInsert, IAIProviderModelEntity, IAIProviderModelEntityInsert, IHostEntity, IIdentityEntity, IKnownHostEntity, IMcpServerEntityInsert, IPortForwardingRuleEntity, ISkillEntityInsert, ISnippetEntity, ISnippetEntityInsert, ISshKeyEntity, ISyncRowMetaEntity, PortForwardingType } from './entities';
export type { IChatMessageEntity, IChatMessageEntityInsert } from './entities/chat';
export { migrateLegacySafeStorageSecrets } from './migrations/runtime/legacy-safe-storage.runtime';
export type { IConfigChangeEvent, IConfigEntry } from './models/config';
export { DATABASE_PLUGIN_NAME, DatabasePlugin } from './plugin';
export { ChatRepository } from './repositories/chat';
export type { IChatSessionChangeEvent } from './repositories/chat';
export { ConfigRepository } from './repositories/config';
export { HostRepository } from './repositories/host';
export { IdentityRepository } from './repositories/identity';
export { KnownHostRepository } from './repositories/known-host';
export { McpServerRepository } from './repositories/mcp-server';
export { PortForwardingRuleRepository } from './repositories/port-forwarding-rule';
export { ProviderRepository } from './repositories/provider';
export { SkillRepository } from './repositories/skill';
export { SnippetRepository } from './repositories/snippet';
export { SshKeyRepository } from './repositories/ssh-key';
export { SyncRowMetaRepository } from './repositories/sync-row-meta';
export type { ISyncRowMetaKey } from './repositories/sync-row-meta';
export { TerminalSessionBackupRepository } from './repositories/terminal-session-backup';
export { IDBAdaptorService } from './services/db-adaptor.service';
export { SQLiteAdaptor } from './services/db-adaptor/sqlite.adaptor';
export { ISecretCipherService, isEncrypted } from './services/secret-cipher.service';
export type { SecretCipherScheme } from './services/secret-cipher.service';
export { AesGcmSecretCipher } from './services/secret-cipher/aes-gcm.cipher';
export { LocalDerivedSecretCipher } from './services/secret-cipher/local-derived.cipher';
export { encodeSecretPayload, LEGACY_SAFE_STORAGE_SCHEME, tryDecodeSecretPayload } from './services/secret-cipher/secret-payload';
