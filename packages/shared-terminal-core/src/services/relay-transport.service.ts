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
import type { IFrame, IInboundFrame, ISharedKey, ISharedTerminalTransportService, ITransportConnectOptions, ITransportSendOptions } from '@termlnk/shared-terminal';
import type { Observable } from 'rxjs';
import { Disposable, ILogService } from '@termlnk/core';
import { IFrameCodecService, SHARED_TERMINAL_HEARTBEAT_MS, SHARED_TERMINAL_RECONNECT_INITIAL_MS, SHARED_TERMINAL_RECONNECT_MAX_MS, TransportState } from '@termlnk/shared-terminal';
import { BehaviorSubject, Subject } from 'rxjs';

export interface IRelayWebSocket {
  readonly readyState?: number;
  send: (data: string | Uint8Array) => void;
  close: (code?: number, reason?: string) => void;
  addEventListener: (type: 'open' | 'close' | 'error' | 'message', listener: (event: any) => void) => void;
}

export type RelayWebSocketCtor = new (url: string, protocols?: string[]) => IRelayWebSocket;

export interface IRelayTransportServiceConfig {
  readonly webSocketCtor?: RelayWebSocketCtor;
}

interface IRelayEnvelope {
  readonly type?: string;
  readonly source?: string;
  readonly target?: string;
  readonly payload?: string;
  readonly connectionId?: string;
  readonly reason?: string;
}

const DEFAULT_WEBSOCKET_CTOR: RelayWebSocketCtor = globalThis.WebSocket as unknown as RelayWebSocketCtor;

export type KeyResolver = (
  sourceConnectionId: string,
  ciphertext: Uint8Array
) => Iterable<ISharedKey>;

/** Relay close code for owner-ended shares; joiners must stop reconnecting. */
export const RELAY_CLOSE_OWNER_LEFT = 4002;

export class RelayTransportService extends Disposable implements ISharedTerminalTransportService {
  private readonly _state$ = new BehaviorSubject<TransportState>(TransportState.Idle);
  readonly state$ = this._state$.asObservable();

  private readonly _frames$ = new Subject<IInboundFrame>();
  readonly frames$ = this._frames$.asObservable();

  /**
   * Relay-assigned connection id (the daemon's `envelope.source`). Compare it,
   * not the invite id, against driver/participant ids. Null before `ready` or
   * after disconnect.
   */
  private readonly _connectionId$ = new BehaviorSubject<string | null>(null);
  readonly connectionId$: Observable<string | null> = this._connectionId$.asObservable();

  /**
   * Terminal relay tear-down (4xxx close or a relay `error` envelope). Without
   * it the reconnect loop would spin against a bucket with no daemon.
   */
  private readonly _terminalError$ = new Subject<{ code: number; reason: string }>();
  readonly terminalError$: Observable<{ code: number; reason: string }> = this._terminalError$.asObservable();

  /** Relay-assigned connectionId of a departed participant. Daemon mode only. */
  private readonly _peerLeft$ = new Subject<string>();
  readonly peerLeft$: Observable<string> = this._peerLeft$.asObservable();

  private readonly _webSocketCtor: RelayWebSocketCtor;
  private _ws: Nullable<IRelayWebSocket> = null;
  private _options: Nullable<ITransportConnectOptions> = null;
  private _sharedKey: Nullable<ISharedKey> = null;
  private _stopped = true;
  private _reconnectBackoff = SHARED_TERMINAL_RECONNECT_INITIAL_MS;
  private _reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private _heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private _sessionKey: Nullable<ISharedKey> = null;
  private _keyResolver: KeyResolver | null = null;

  constructor(
    @IFrameCodecService private readonly _codecService: IFrameCodecService,
    @ILogService private readonly _logService: ILogService,
    config: IRelayTransportServiceConfig = {}
  ) {
    super();
    this._webSocketCtor = config.webSocketCtor ?? DEFAULT_WEBSOCKET_CTOR;
  }

  override dispose(): void {
    super.dispose();
    this._stopped = true;
    this._closeSocket();
    this._clearReconnectTimer();
    this._clearHeartbeat();
    this._state$.complete();
    this._connectionId$.complete();
    this._frames$.complete();
    this._terminalError$.complete();
    this._peerLeft$.complete();
  }

  async connect(options: ITransportConnectOptions, sharedKey: ISharedKey): Promise<void> {
    if (options.mode === 'daemon' && !options.accountToken) {
      // The relay routes daemon sockets to the owner's bucket by Bearer JWT only.
      throw new Error('[RelayTransportService] daemon mode requires accountToken');
    }
    if (!options.accountToken && !options.relayClaimToken) {
      // Fail fast instead of surfacing an opaque WS upgrade rejection later.
      throw new Error('[RelayTransportService] connect requires accountToken or relayClaimToken');
    }
    this._options = options;
    this._sharedKey = sharedKey;
    this._sessionKey = null;
    this._connectionId$.next(options.connectionId ?? null);
    this._stopped = false;
    this._reconnectBackoff = SHARED_TERMINAL_RECONNECT_INITIAL_MS;
    await this._openSocket();
  }

  async disconnect(): Promise<void> {
    // A bare close looks like a network blip to the relay, which would keep
    // joiners waiting for a daemon reconnect that never comes.
    if (this._options?.mode === 'daemon' && this._ws) {
      try {
        this._ws.send(JSON.stringify({ type: 'shutdown' }));
      } catch (err) {
        this._logService.warn('[RelayTransportService] shutdown signal send failed:', err);
      }
    }
    this._stopped = true;
    this._clearReconnectTimer();
    this._clearHeartbeat();
    this._closeSocket();
    this._state$.next(TransportState.Disconnected);
    this._connectionId$.next(null);
  }

  send(frame: IFrame, options: ITransportSendOptions): void {
    if (!this._ws || !this._currentKey()) {
      throw new Error('[RelayTransportService] cannot send before connected');
    }
    const wire = this._codecService.encrypt(frame, this._currentKey()!);
    this._ws.send(JSON.stringify({
      type: 'frame',
      target: options.target,
      payload: this._bytesToBase64(wire),
    }));
  }

  async rekey(newSessionKey: Uint8Array): Promise<void> {
    // Local-only key swap; the mux delivers the wrapped 'rekey' Control frame,
    // and clients feed the unwrapped key back through here.
    this._sessionKey = { bytes: new Uint8Array(newSessionKey) };
  }

  async revokeConnection(connectionId: string): Promise<void> {
    if (this._options?.mode !== 'daemon') {
      throw new Error('[RelayTransportService] revokeConnection is only available in daemon mode');
    }
    this._ws?.send(JSON.stringify({ type: 'revoke', connectionId }));
  }

  /**
   * Candidate decryption keys for multi-invite daemon sessions, tried in order
   * before the transport's current key.
   */
  setKeyResolver(resolver: KeyResolver | null): void {
    this._keyResolver = resolver;
  }

  private _openSocket(): Promise<void> {
    if (!this._options || !this._sharedKey || this._ws) {
      return Promise.resolve();
    }
    this._state$.next(
      this._state$.getValue() === TransportState.Disconnected
        ? TransportState.Reconnecting
        : TransportState.Connecting
    );

    // Rejects if 'close' fires before 'open' (upgrade rejection, e.g. 401); a
    // 'close' after open feeds _scheduleReconnect.
    return new Promise<void>((resolve, reject) => {
      // Anonymous joiners present ONLY the RelayToken; the server routes them by it alone.
      const subprotocols: string[] = [];
      if (this._options!.accountToken) {
        subprotocols.push(`Bearer.${this._options!.accountToken}`);
      }
      if (this._options!.relayClaimToken) {
        subprotocols.push(`RelayToken.${this._options!.relayClaimToken}`);
      }
      const ws = new this._webSocketCtor(this._buildUrl(this._options!), subprotocols);
      let settled = false;

      ws.addEventListener('open', () => {
        this._reconnectBackoff = SHARED_TERMINAL_RECONNECT_INITIAL_MS;
        this._state$.next(TransportState.Connected);
        this._startHeartbeat();
        if (!settled) {
          settled = true;
          resolve();
        }
      });
      ws.addEventListener('message', (event) => this._handleSocketMessage(event.data));
      ws.addEventListener('close', (event) => {
        this._clearHeartbeat();
        this._ws = null;
        const code = typeof event?.code === 'number' ? event.code : 1006;
        const reason = typeof event?.reason === 'string' ? event.reason : '';
        // Any 4xxx close is terminal. Classify BEFORE the !settled branch so a
        // 4xxx during the initial upgrade (cached URL after the owner left)
        // still surfaces a structured terminalError$.
        const isTerminal = code >= 4000 && code < 5000;
        if (isTerminal) {
          this._stopped = true;
          this._state$.next(TransportState.Error);
          this._terminalError$.next({ code, reason: reason || 'relay closed connection' });
        } else {
          this._state$.next(TransportState.Disconnected);
        }
        if (!settled) {
          settled = true;
          const detail = isTerminal
            ? `code=${code}${reason ? `, reason=${reason}` : ''}`
            : 'server rejected upgrade';
          reject(new Error(`[RelayTransportService] WebSocket closed before open (${detail})`));
          return;
        }
        if (isTerminal) {
          return;
        }
        if (!this._stopped) {
          this._scheduleReconnect();
        }
      });
      // 'error' is followed by 'close' on every runtime we target; leave settlement
      // to the close handler so we don't double-settle on the (error, close) pair.
      ws.addEventListener('error', (event) => {
        this._logService.warn('[RelayTransportService] WebSocket error:', event);
        this._state$.next(TransportState.Error);
      });
      this._ws = ws;
    });
  }

  private _handleSocketMessage(data: unknown): void {
    let envelope: IRelayEnvelope;
    try {
      const text = typeof data === 'string' ? data : new TextDecoder().decode(data as ArrayBuffer);
      envelope = JSON.parse(text) as IRelayEnvelope;
    } catch (err) {
      this._logService.warn('[RelayTransportService] failed to parse relay envelope:', err);
      return;
    }

    if (envelope.type === 'ready' && envelope.connectionId) {
      this._connectionId$.next(envelope.connectionId);
      return;
    }
    if (envelope.type === 'peer_left' && envelope.connectionId) {
      this._peerLeft$.next(envelope.connectionId);
      return;
    }
    if (envelope.type === 'pong') {
      return;
    }
    if (envelope.type === 'error') {
      // Plaintext relay error (e.g. daemon_unavailable). The 4002 close may not
      // follow, so surface it either way.
      this._terminalError$.next({ code: 0, reason: envelope.reason ?? 'relay error' });
      return;
    }
    if (envelope.type !== 'frame' || !envelope.payload) {
      return;
    }

    const cipher = this._base64ToBytes(envelope.payload);
    const sourceId = envelope.source ?? (this._options?.mode === 'daemon' ? 'client' : 'daemon');
    // A client_join is encrypted with the joiner's invite sharedKey, not the sessionKey.
    const candidates: ISharedKey[] = [];
    if (this._keyResolver) {
      for (const key of this._keyResolver(sourceId, cipher)) {
        candidates.push(key);
      }
    }
    const currentKey = this._sessionKey ?? this._sharedKey;
    if (currentKey) {
      candidates.push(currentKey);
    }
    let frame: IFrame | null = null;
    let lastErr: unknown = null;
    for (const key of candidates) {
      try {
        frame = this._codecService.decrypt(cipher, key);
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!frame) {
      this._logService.warn('[RelayTransportService] failed to decrypt relay frame (tried %d key(s)):', candidates.length, lastErr);
      return;
    }
    this._frames$.next({ source: sourceId, frame });
  }

  private _buildUrl(options: ITransportConnectOptions): string {
    const url = new URL(`${options.relayBaseUrl.replace(/\/+$/, '')}/shared-terminal`);
    url.searchParams.set('v', '1');
    url.searchParams.set('mode', options.mode);
    url.searchParams.set('sessionId', options.sessionId);
    const cachedConnectionId = this._connectionId$.getValue();
    if (options.connectionId ?? cachedConnectionId) {
      url.searchParams.set('connectionId', options.connectionId ?? cachedConnectionId!);
    }
    return url.toString();
  }

  private _currentKey(): ISharedKey {
    if (this._sessionKey) {
      return this._sessionKey;
    }
    if (!this._sharedKey) {
      throw new Error('[RelayTransportService] sharedKey is unavailable');
    }
    return this._sharedKey;
  }

  private _startHeartbeat(): void {
    this._clearHeartbeat();
    this._heartbeatTimer = setInterval(() => {
      try {
        this._ws?.send(JSON.stringify({ type: 'ping' }));
      } catch (err) {
        this._logService.warn('[RelayTransportService] heartbeat send failed:', err);
      }
    }, SHARED_TERMINAL_HEARTBEAT_MS);
  }

  private _scheduleReconnect(): void {
    if (this._reconnectTimer || this._stopped) {
      return;
    }
    const delay = this._reconnectBackoff;
    this._reconnectBackoff = Math.min(
      this._reconnectBackoff * 2,
      SHARED_TERMINAL_RECONNECT_MAX_MS
    );
    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      // Retries are scheduled by the 'close' listener; avoid an unhandled rejection.
      this._openSocket().catch(() => undefined);
    }, delay);
  }

  private _clearReconnectTimer(): void {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  private _clearHeartbeat(): void {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  private _closeSocket(): void {
    if (!this._ws) {
      return;
    }
    try {
      this._ws.close(1000, 'client disconnect');
    } catch (err) {
      this._logService.warn('[RelayTransportService] WebSocket close failed:', err);
    }
    this._ws = null;
  }

  private _bytesToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]!);
    }
    return btoa(binary);
  }

  private _base64ToBytes(value: string): Uint8Array {
    const binary = atob(value);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
}
