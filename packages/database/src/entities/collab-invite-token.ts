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

import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** The ephemeral X25519 private key is encrypted so losing the DB file does not leak invite secrets. */
export const collabInviteTokenEntity = sqliteTable('collab_invite_token', {
  /** Identical to the invite identifier on the relay/server side. */
  inviteId: text('invite_id').primaryKey().notNull(),
  sessionId: text('session_id').notNull(),
  /** SharedTerminalRole — kept as text to stay forward-compatible with new roles. */
  role: text('role').notNull(),
  /** sha256 of the canonical capability JSON; used by relay/server as opaque dedupe handle. */
  capabilityHash: text('capability_hash').notNull(),
  capabilityVersion: integer('capability_version').notNull(),
  capabilityNonce: text('capability_nonce').notNull(),
  ephPubB64: text('eph_pub_b64').notNull(),
  /** SecretCipher-encrypted base64url ephemeral X25519 private key (`tmenc1:` prefix). */
  ephPrivCipher: text('eph_priv_cipher').notNull(),
  /** ms epoch — capability.exp. */
  exp: integer('exp').notNull(),
  singleUse: integer('single_use', { mode: 'boolean' }).notNull(),
  /** 'active' | 'consumed' | 'revoked' | 'expired' */
  status: text('status').notNull(),
  note: text('note'),
  createdAt: integer('created_at').notNull(),
  consumedAt: integer('consumed_at'),
  revokedAt: integer('revoked_at'),
  /** When non-null, the create/revoke event has been confirmed by termlnk-server. */
  serverSyncedAt: integer('server_synced_at'),
}, (table) => [
  index('idx_collab_invite_token_status').on(table.status),
  index('idx_collab_invite_token_exp').on(table.exp),
  index('idx_collab_invite_token_session_id').on(table.sessionId),
]);

export type ICollabInviteTokenEntity = InferSelectModel<typeof collabInviteTokenEntity>;
export type ICollabInviteTokenEntityInsert = InferInsertModel<typeof collabInviteTokenEntity>;
