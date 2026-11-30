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

import type { ISharedKey } from '../models/keypair';
import { createIdentifier } from '@termlnk/core';

/**
 * Owner-side bridge between PtyMultiplexer and the relay transport.
 *
 * One transport per attached sessionId (the relay couples a WebSocket to a
 * single sessionId). The transport key tracks `mux.sessionKey$(sessionId)` so
 * daemon → joiner traffic uses the key the joiner was rekeyed onto; inbound
 * `client_join` frames call mux.attachClient, which triggers the rekey flow.
 */
export interface IShareDaemonService {
  /** Idempotent per sessionId. */
  attachSession(sessionId: string, sharedKey: ISharedKey): Promise<void>;

  detachSession(sessionId: string): Promise<void>;

  isAttached(sessionId: string): boolean;

  /**
   * Extra sharedKey for a later invite on an attached session; joiners of that
   * invite encrypt `client_join` with it. Idempotent on (sessionId, inviteId).
   * MUST be called before the invite URL is exposed, or a fast joiner's frame
   * can't be decrypted.
   */
  registerCandidateKey(sessionId: string, inviteId: string, sharedKey: ISharedKey): void;

  /** Remove a candidate sharedKey on invite revoke / consume / expire. */
  removeCandidateKey(sessionId: string, inviteId: string): void;

  /**
   * Broadcast session_metadata to attached clients; no-op (unbuffered) when not
   * attached. `null` clears a field, `undefined` leaves it unchanged.
   */
  pushSessionMetadata(sessionId: string, metadata: { ownerLabel?: string | null; title?: string | null }): void;
}

export const IShareDaemonService = createIdentifier<IShareDaemonService>(
  'shared-terminal.share-daemon-service'
);
