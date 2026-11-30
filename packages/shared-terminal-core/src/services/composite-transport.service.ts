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
import type { Observable, Subscription } from 'rxjs';
import { Disposable, ILogService, Inject } from '@termlnk/core';
import { TransportState } from '@termlnk/shared-terminal';
import { BehaviorSubject, filter, Subject, take } from 'rxjs';
import { RelayTransportService } from './relay-transport.service';
import { WebRTCTransportService } from './webrtc-transport.service';

/** Active transport path, exposed for UI badge ("P2P" / "Relay"). */
export type TransportPath = 'webrtc' | 'relay' | null;

/** Short so users don't stare at a blank UI while ICE collects. */
const WEBRTC_INITIAL_TIMEOUT_MS = 5_000;

/**
 * WebRTC-first, relay fallback: relay is opened only when the WebRTC probe
 * fails or times out, or when WebRTC drops mid-session. Once relay is chosen
 * it stays primary until the next connect.
 */
export class CompositeTransportService extends Disposable implements ISharedTerminalTransportService {
  private readonly _state$ = new BehaviorSubject<TransportState>(TransportState.Idle);
  readonly state$: Observable<TransportState> = this._state$.asObservable();

  private readonly _frames$ = new Subject<IInboundFrame>();
  readonly frames$: Observable<IInboundFrame> = this._frames$.asObservable();

  private readonly _activePath$ = new BehaviorSubject<TransportPath>(null);
  readonly activePath$: Observable<TransportPath> = this._activePath$.asObservable();

  private _relaySub: Nullable<Subscription> = null;
  private _webrtcSub: Nullable<Subscription> = null;
  private _dropWatcherSub: Nullable<Subscription> = null;

  constructor(
    @Inject(WebRTCTransportService) private readonly _webrtcService: WebRTCTransportService,
    @Inject(RelayTransportService) private readonly _relayService: RelayTransportService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  override dispose(): void {
    super.dispose();
    this._teardownSubs();
    this._state$.complete();
    this._frames$.complete();
    this._activePath$.complete();
  }

  async connect(options: ITransportConnectOptions, sharedKey: ISharedKey): Promise<void> {
    this._state$.next(TransportState.Connecting);

    if (this._webrtcService.isSupported()) {
      const webrtcConnected = await this._raceWebrtc(options, sharedKey);
      if (webrtcConnected) {
        this._wireWebrtc();
        this._activePath$.next('webrtc');
        this._state$.next(TransportState.Connected);
        this._installWebrtcDropWatcher(options, sharedKey);
        return;
      }
    } else {
      this._logService.log('[CompositeTransportService] WebRTC unsupported in this runtime; using relay');
    }

    try {
      await this._relayService.connect(options, sharedKey);
      this._wireRelay();
      this._activePath$.next('relay');
      this._state$.next(TransportState.Connected);
    } catch (err) {
      this._state$.next(TransportState.Error);
      this._logService.error('[CompositeTransportService] relay fallback failed:', err);
      throw err;
    }
  }

  async disconnect(): Promise<void> {
    // Tear down the drop watcher and clear the active path BEFORE disconnecting:
    // the transports' synchronous Disconnected emission must not trigger failover.
    this._teardownSubs();
    this._activePath$.next(null);
    try {
      await this._webrtcService.disconnect();
    } catch (err) {
      this._logService.error('[CompositeTransportService] webrtc disconnect threw:', err);
    }
    try {
      await this._relayService.disconnect();
    } catch (err) {
      this._logService.error('[CompositeTransportService] relay disconnect threw:', err);
    }
    this._state$.next(TransportState.Disconnected);
  }

  send(frame: IFrame, options: ITransportSendOptions): void {
    const path = this._activePath$.getValue();
    if (path === 'webrtc') {
      this._webrtcService.send(frame, options);
      return;
    }
    if (path === 'relay') {
      this._relayService.send(frame, options);
      return;
    }
    throw new Error('[CompositeTransportService] not connected — no active transport');
  }

  async rekey(newSessionKey: Uint8Array): Promise<void> {
    // Apply to BOTH transports so a path swap mid-session inherits the new
    // key without renegotiation. Per-transport errors are swallowed so a
    // dormant transport's failure doesn't break the active path.
    await this._relayService.rekey(newSessionKey).catch((err) => {
      this._logService.warn('[CompositeTransportService] relay rekey failed:', err);
    });
    await this._webrtcService.rekey(newSessionKey).catch((err) => {
      this._logService.warn('[CompositeTransportService] webrtc rekey failed:', err);
    });
  }

  async revokeConnection(connectionId: string): Promise<void> {
    await this._relayService.revokeConnection(connectionId).catch((err) => {
      this._logService.warn('[CompositeTransportService] relay revoke failed:', err);
    });
    await this._webrtcService.revokeConnection(connectionId).catch((err) => {
      this._logService.warn('[CompositeTransportService] webrtc revoke failed:', err);
    });
  }

  private async _raceWebrtc(options: ITransportConnectOptions, sharedKey: ISharedKey): Promise<boolean> {
    try {
      await Promise.race([
        this._webrtcService.connect(options, sharedKey),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('webrtc-timeout')), WEBRTC_INITIAL_TIMEOUT_MS)),
      ]);
      this._logService.log('[CompositeTransportService] WebRTC primary path established');
      return true;
    } catch (err) {
      this._logService.log(`[CompositeTransportService] WebRTC probe failed, falling back to relay (${err instanceof Error ? err.message : err})`);
      // Tear down the partial WebRTC state so the next attempt starts clean.
      try {
        await this._webrtcService.disconnect();
      } catch {
        // ignore
      }
      return false;
    }
  }

  private _installWebrtcDropWatcher(options: ITransportConnectOptions, sharedKey: ISharedKey): void {
    // Replaced (not accumulated) on reconnect; torn down by disconnect() before transports emit.
    this._dropWatcherSub?.unsubscribe();
    this._dropWatcherSub = this._webrtcService.state$.pipe(
      filter((state) => state === TransportState.Disconnected || state === TransportState.Error),
      take(1)
    ).subscribe(() => {
      this._dropWatcherSub = null;
      if (this._activePath$.getValue() !== 'webrtc') {
        return;
      }
      this._logService.log('[CompositeTransportService] WebRTC dropped — opening relay fallback');
      void this._failoverToRelay(options, sharedKey);
    });
  }

  private async _failoverToRelay(options: ITransportConnectOptions, sharedKey: ISharedKey): Promise<void> {
    this._webrtcSub?.unsubscribe();
    this._webrtcSub = null;
    try {
      await this._relayService.connect(options, sharedKey);
      this._wireRelay();
      this._activePath$.next('relay');
      // Keep state$ at Connected — from the caller's point of view we're still
      // connected, just via a different path.
    } catch (err) {
      this._logService.error('[CompositeTransportService] failover to relay failed:', err);
      this._activePath$.next(null);
      this._state$.next(TransportState.Error);
    }
  }

  private _wireRelay(): void {
    this._relaySub?.unsubscribe();
    this._relaySub = this._relayService.frames$.subscribe((frame) => {
      // Only forward when relay is the active path — otherwise we'd duplicate frames.
      if (this._activePath$.getValue() === 'relay') {
        this._frames$.next(frame);
      }
    });
  }

  private _wireWebrtc(): void {
    this._webrtcSub?.unsubscribe();
    this._webrtcSub = this._webrtcService.frames$.subscribe((frame) => {
      if (this._activePath$.getValue() === 'webrtc') {
        this._frames$.next(frame);
      }
    });
  }

  private _teardownSubs(): void {
    this._relaySub?.unsubscribe();
    this._relaySub = null;
    this._webrtcSub?.unsubscribe();
    this._webrtcSub = null;
    this._dropWatcherSub?.unsubscribe();
    this._dropWatcherSub = null;
  }
}
