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

import type { IDaemonKeypairService, ISharedTerminalCryptoService, RekeyReason } from '@termlnk/shared-terminal';
import type { Observable } from 'rxjs';
import { Disposable, ILogService, Optional } from '@termlnk/core';
import { IDaemonKeypairService as IDaemonKeypairServiceId, ISharedTerminalCryptoService as ISharedTerminalCryptoServiceId } from '@termlnk/shared-terminal';
import { BehaviorSubject } from 'rxjs';
import { bytesToBase64Url } from '../utils/encoding';

/** Per-recipient wrap result + the unicast control payload to push to that client. */
export interface ISessionKeyWrap {
  readonly clientId: string;
  readonly wrappedKey: Uint8Array;
  readonly senderPublicKey: Uint8Array;
  readonly reason: RekeyReason;
}

export interface ISessionKeyBroadcast {
  readonly sessionId: string;
  readonly reason: RekeyReason;
  readonly wraps: readonly ISessionKeyWrap[];
  readonly unwrappedClientIds: readonly string[];
}

/**
 * Per-session symmetric key lifecycle and per-recipient wrapping.
 *
 * Ordering contract: `rotate()` returns wraps without touching `key$`; only
 * `commitRotation()` publishes the new key, after the caller has flushed the
 * wrapped-rekey frames under the OLD key.
 */
export class SessionKeyService extends Disposable {
  private readonly _keys = new Map<string, Uint8Array>();
  private readonly _keySubjects = new Map<string, BehaviorSubject<Uint8Array | null>>();

  constructor(
    @ISharedTerminalCryptoServiceId private readonly _crypto: ISharedTerminalCryptoService,
    @ILogService private readonly _logService: ILogService,
    @Optional(IDaemonKeypairServiceId) private readonly _daemonKeypair?: IDaemonKeypairService
  ) {
    super();
  }

  override dispose(): void {
    super.dispose();
    for (const [, subject] of this._keySubjects) {
      subject.next(null);
      subject.complete();
    }
    this._keySubjects.clear();
    this._keys.clear();
  }

  isAvailable(): boolean {
    return this._daemonKeypair !== undefined;
  }

  getKey(sessionId: string): Uint8Array | null {
    return this._keys.get(sessionId) ?? null;
  }

  key$(sessionId: string): Observable<Uint8Array | null> {
    return this._getOrCreateSubject(sessionId).asObservable();
  }

  /** Allocates the key subject so subscribers arriving before the first key still receive it. */
  registerSession(sessionId: string): void {
    this._getOrCreateSubject(sessionId);
  }

  unregisterSession(sessionId: string): void {
    const subject = this._keySubjects.get(sessionId);
    if (subject) {
      subject.next(null);
      subject.complete();
      this._keySubjects.delete(sessionId);
    }
    this._keys.delete(sessionId);
  }

  /**
   * Does NOT publish on `key$`; the caller must `commitRotation` once the wrapped
   * frames are queued under the old key, else joiners can't decrypt the rekey frame.
   */
  async rotate(
    sessionId: string,
    recipients: Iterable<{ clientId: string; publicKey: Uint8Array | null }>,
    reason: RekeyReason
  ): Promise<ISessionKeyBroadcast> {
    if (!this._daemonKeypair) {
      return {
        sessionId,
        reason,
        wraps: [],
        unwrappedClientIds: [...recipients].map((r) => r.clientId),
      };
    }

    const newKey = this._crypto.generateSessionKey();
    this._keys.set(sessionId, newKey);
    const daemon = await this._daemonKeypair.getOrCreate();
    const wraps: ISessionKeyWrap[] = [];
    const unwrappedClientIds: string[] = [];
    for (const { clientId, publicKey } of recipients) {
      if (!publicKey) {
        unwrappedClientIds.push(clientId);
        continue;
      }
      const wrapped = this._crypto.wrapSessionKey(newKey, publicKey, daemon.secretKey);
      wraps.push({ clientId, wrappedKey: wrapped, senderPublicKey: daemon.publicKey, reason });
    }
    return { sessionId, reason, wraps, unwrappedClientIds };
  }

  /** Wrap the EXISTING key for a joiner attaching mid-session, without rotating. */
  async wrapForClient(
    sessionId: string,
    clientId: string,
    publicKey: Uint8Array,
    reason: RekeyReason
  ): Promise<ISessionKeyWrap | null> {
    if (!this._daemonKeypair) {
      return null;
    }
    const key = this._keys.get(sessionId);
    if (!key) {
      return null;
    }
    const daemon = await this._daemonKeypair.getOrCreate();
    const wrapped = this._crypto.wrapSessionKey(key, publicKey, daemon.secretKey);
    return { clientId, wrappedKey: wrapped, senderPublicKey: daemon.publicKey, reason };
  }

  /** Publish the freshly-rotated key. Callers MUST have flushed wrap frames first. */
  commitRotation(sessionId: string): void {
    const key = this._keys.get(sessionId);
    if (!key) {
      return;
    }
    this._getOrCreateSubject(sessionId).next(key);
  }

  clear(sessionId: string): void {
    this._keys.delete(sessionId);
    this._keySubjects.get(sessionId)?.next(null);
  }

  static toControlPayload(wrap: ISessionKeyWrap): Record<string, unknown> {
    return {
      type: 'rekey',
      wrappedKey: bytesToBase64Url(wrap.wrappedKey),
      senderPublicKey: bytesToBase64Url(wrap.senderPublicKey),
      reason: wrap.reason,
    };
  }

  private _getOrCreateSubject(sessionId: string): BehaviorSubject<Uint8Array | null> {
    let subject = this._keySubjects.get(sessionId);
    if (!subject) {
      subject = new BehaviorSubject<Uint8Array | null>(null);
      this._keySubjects.set(sessionId, subject);
    }
    return subject;
  }
}
