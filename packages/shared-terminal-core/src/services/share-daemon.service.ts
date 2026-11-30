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

import type { Nullable } from '@termlnk/core';
import type { IFrame, IPtyMultiplexerService, IShareDaemonService, ISharedKey, ISharedTerminalPluginConfig, SharedTerminalRole } from '@termlnk/shared-terminal';
import type { Subscription } from 'rxjs';
import { ITokenManager } from '@termlnk/auth';
import { Disposable, IConfigService, ILogService, Optional } from '@termlnk/core';
import { FrameChannel, FrameFlag, IFrameCodecService, IPtyMultiplexerService as IPtyMultiplexerServiceId, SHARED_TERMINAL_PLUGIN_CONFIG_KEY } from '@termlnk/shared-terminal';
import { RelayTransportService } from './relay-transport.service';

interface IAttachedSession {
  readonly transport: RelayTransportService;
  readonly subscriptions: Subscription[];
  /**
   * Seq for daemon-originated frames; a SEPARATE namespace from the mux's seq,
   * so joiners see two non-globally-ordered seq streams per channel. Any
   * joiner-side replay protection must scope dedup by emitter.
   */
  daemonSeq: number;
  /**
   * One ECDH sharedKey per active invite, tried in turn on inbound frames. The
   * initial invite's key is seeded under `'<initial>'`.
   */
  readonly candidateKeys: Map<string, ISharedKey>;
}

/**
 * The rekey frame produced by `client_join` still goes out under the invite
 * sharedKey because mux emits sessionKey$ only AFTER pushing it; the transport
 * key is swapped on that emission.
 */
export class ShareDaemonService extends Disposable implements IShareDaemonService {
  private readonly _attached = new Map<string, IAttachedSession>();
  /** Unicast to new joiners, whose attach may post-date the original broadcast. */
  private readonly _metadataCache = new Map<string, { ownerLabel?: string; title?: string }>();

  constructor(
    @ILogService private readonly _logService: ILogService,
    @IConfigService private readonly _configService: IConfigService,
    @IPtyMultiplexerServiceId private readonly _mux: IPtyMultiplexerService,
    @IFrameCodecService private readonly _codec: IFrameCodecService,
    @Optional(ITokenManager) private readonly _tokenManager?: ITokenManager
  ) {
    super();
  }

  override dispose(): void {
    super.dispose();
    for (const sid of [...this._attached.keys()]) {
      void this.detachSession(sid).catch((err) => {
        this._logService.warn(`[ShareDaemonService] detach during dispose failed for ${sid}:`, err);
      });
    }
  }

  isAttached(sessionId: string): boolean {
    return this._attached.has(sessionId);
  }

  registerCandidateKey(sessionId: string, inviteId: string, sharedKey: ISharedKey): void {
    const att = this._attached.get(sessionId);
    if (!att) {
      // attachSession() will seed the initial key.
      return;
    }
    att.candidateKeys.set(inviteId, sharedKey);
  }

  removeCandidateKey(sessionId: string, inviteId: string): void {
    const att = this._attached.get(sessionId);
    if (!att) {
      return;
    }
    att.candidateKeys.delete(inviteId);
  }

  async attachSession(sessionId: string, sharedKey: ISharedKey): Promise<void> {
    if (this._attached.has(sessionId)) {
      return;
    }

    const config = this._configService.getConfig<ISharedTerminalPluginConfig>(SHARED_TERMINAL_PLUGIN_CONFIG_KEY);
    const relayBaseUrl = config?.relayBaseUrl?.replace(/\/+$/, '');
    if (!relayBaseUrl) {
      throw new Error('[ShareDaemonService] relayBaseUrl not configured; cannot attach session');
    }

    const accountToken = await this._tokenManager?.getAccessToken();
    if (!accountToken) {
      throw new Error('[ShareDaemonService] sign-in required before sharing a session');
    }

    const transport = new RelayTransportService(this._codec, this._logService);
    try {
      await transport.connect({
        relayBaseUrl,
        sessionId,
        accountToken,
        mode: 'daemon',
      }, sharedKey);
    } catch (err) {
      this._logService.error(`[ShareDaemonService] transport.connect failed for ${sessionId}:`, err);
      throw err;
    }

    const subscriptions: Subscription[] = [];
    const candidateKeys = new Map<string, ISharedKey>();
    // Covers a joiner connecting before PairingService's registerCandidateKey arrives.
    candidateKeys.set('<initial>', sharedKey);

    // The transport falls back to its own session key once candidates are exhausted.
    transport.setKeyResolver(() => candidateKeys.values());

    subscriptions.push(this._mux.outbound$.subscribe(({ sessionId: sid, target, frame }) => {
      if (sid !== sessionId) {
        return;
      }
      try {
        transport.send(frame, { target });
      } catch (err) {
        this._logService.warn(`[ShareDaemonService] transport.send failed for ${sessionId}:`, err);
      }
    }));

    // rekey() requires 32 bytes, so skip null (no key yet).
    subscriptions.push(this._mux.sessionKey$(sessionId).subscribe((key) => {
      if (!key) {
        return;
      }
      void transport.rekey(key).catch((err) => {
        this._logService.warn(`[ShareDaemonService] transport.rekey failed for ${sessionId}:`, err);
      });
    }));

    subscriptions.push(transport.frames$.subscribe((inbound) => {
      this._handleInboundFrame(sessionId, inbound.source, inbound.frame);
    }));

    // The relay is authoritative for joiner liveness, so don't wait for the heartbeat
    // reaper; detachClient is idempotent, so a later reap is harmless.
    subscriptions.push(transport.peerLeft$.subscribe((connectionId) => {
      try {
        this._mux.detachClient(sessionId, connectionId);
      } catch (err) {
        this._logService.warn(`[ShareDaemonService] detachClient on peer_left failed for ${sessionId}/${connectionId}:`, err);
      }
    }));

    this._attached.set(sessionId, { transport, subscriptions, daemonSeq: 0, candidateKeys });
  }

  async detachSession(sessionId: string): Promise<void> {
    const att = this._attached.get(sessionId);
    if (!att) {
      return;
    }
    for (const sub of att.subscriptions) {
      sub.unsubscribe();
    }
    try {
      await att.transport.disconnect();
    } catch (err) {
      this._logService.warn(`[ShareDaemonService] transport.disconnect failed for ${sessionId}:`, err);
    }
    this._attached.delete(sessionId);
    this._metadataCache.delete(sessionId);
  }

  private _handleInboundFrame(sessionId: string, source: string, frame: IFrame): void {
    if (frame.channel === FrameChannel.Control) {
      // mux.handleInbound ignores unknown clientIds, so joiners register here.
      const parsed = tryDecodeControl(frame.payload);
      if (parsed?.type === 'client_join') {
        const role = parsed.role as SharedTerminalRole;
        const pubB64 = parsed.userPublicKey;
        if (typeof pubB64 !== 'string') {
          this._logService.warn('[ShareDaemonService] client_join missing userPublicKey');
          this._sendErrorToClient(sessionId, source, 'invalid_client_join');
          return;
        }
        const publicKey = base64UrlToBytes(pubB64);
        const displayName = typeof parsed.displayName === 'string' ? parsed.displayName : undefined;
        try {
          this._mux.attachClient(sessionId, source, role, displayName, publicKey);
          this._sendMetadataToClient(sessionId, source);
        } catch (err) {
          // mux throws `unknown session` when the PTY hasn't been registered.
          this._logService.error('[ShareDaemonService] mux.attachClient failed:', err);
          const reason = err instanceof Error ? err.message : String(err);
          this._sendErrorToClient(sessionId, source, reason);
        }
        return;
      }
    }
    try {
      this._mux.handleInbound(sessionId, source, frame);
    } catch (err) {
      this._logService.warn('[ShareDaemonService] mux.handleInbound threw:', err);
    }
  }

  /** Without this the joiner's UI hangs in Connecting when attachClient fails. */
  private _sendErrorToClient(sessionId: string, clientId: string, reason: string): void {
    const att = this._attached.get(sessionId);
    if (!att) {
      return;
    }
    const seq = att.daemonSeq;
    att.daemonSeq = (seq + 1) >>> 0;
    const payload = new TextEncoder().encode(JSON.stringify({ type: 'error', reason }));
    try {
      att.transport.send(
        { channel: FrameChannel.Control, flags: FrameFlag.None, seq, payload },
        { target: clientId }
      );
    } catch (err) {
      this._logService.warn('[ShareDaemonService] failed to send error frame:', err);
    }
  }

  pushSessionMetadata(sessionId: string, metadata: { ownerLabel?: string | null; title?: string | null }): void {
    // `undefined` = leave alone, `null` = explicitly cleared; both must reach the
    // wire (JSON drops `undefined`) so joiners can clear a shown label/title.
    const ownerLabelTouched = metadata.ownerLabel !== undefined;
    const titleTouched = metadata.title !== undefined;

    // Prime the cache even for an empty payload so callers can seed an entry at attach time.
    const cached = this._metadataCache.get(sessionId) ?? {};
    const merged: { ownerLabel?: string; title?: string } = { ...cached };
    if (ownerLabelTouched) {
      if (metadata.ownerLabel === null) {
        delete merged.ownerLabel;
      } else {
        merged.ownerLabel = metadata.ownerLabel;
      }
    }
    if (titleTouched) {
      if (metadata.title === null) {
        delete merged.title;
      } else {
        merged.title = metadata.title;
      }
    }
    this._metadataCache.set(sessionId, merged);

    if (!ownerLabelTouched && !titleTouched) {
      return;
    }

    const att = this._attached.get(sessionId);
    if (!att) {
      return;
    }
    const seq = att.daemonSeq;
    att.daemonSeq = (seq + 1) >>> 0;
    const payload = this._encodeMetadataPayload(sessionId, {
      ownerLabel: ownerLabelTouched ? (metadata.ownerLabel ?? null) : undefined,
      title: titleTouched ? (metadata.title ?? null) : undefined,
    });
    try {
      att.transport.send(
        { channel: FrameChannel.SessionEvent, flags: FrameFlag.None, seq, payload },
        { target: 'broadcast' }
      );
    } catch (err) {
      this._logService.warn(`[ShareDaemonService] pushSessionMetadata failed for ${sessionId}:`, err);
    }
  }

  private _sendMetadataToClient(sessionId: string, clientId: string): void {
    const cached = this._metadataCache.get(sessionId);
    if (!cached || (cached.ownerLabel === undefined && cached.title === undefined)) {
      return;
    }
    const att = this._attached.get(sessionId);
    if (!att) {
      return;
    }
    const seq = att.daemonSeq;
    att.daemonSeq = (seq + 1) >>> 0;
    const payload = this._encodeMetadataPayload(sessionId, cached);
    try {
      att.transport.send(
        { channel: FrameChannel.SessionEvent, flags: FrameFlag.None, seq, payload },
        { target: clientId }
      );
    } catch (err) {
      this._logService.warn(`[ShareDaemonService] _sendMetadataToClient failed for ${sessionId}/${clientId}:`, err);
    }
  }

  private _encodeMetadataPayload(sessionId: string, metadata: { ownerLabel?: string | null; title?: string | null }): Uint8Array {
    const event: Record<string, unknown> = {
      type: 'session_metadata',
      sessionId,
    };
    if (metadata.ownerLabel !== undefined) {
      event.ownerLabel = metadata.ownerLabel;
    }
    if (metadata.title !== undefined) {
      event.title = metadata.title;
    }
    return new TextEncoder().encode(JSON.stringify(event));
  }
}

function tryDecodeControl(payload: Uint8Array): Nullable<Record<string, unknown>> {
  try {
    return JSON.parse(new TextDecoder().decode(payload)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? padded : padded + '='.repeat(4 - (padded.length % 4));
  const binary = globalThis.atob(pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
