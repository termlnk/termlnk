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

import type { ExtensionBridgeRequest, ExtensionBridgeResponse } from '@termlnk/extension';
import { generateRandomId, ILogService, Inject, RxDisposable } from '@termlnk/core';
import { ExtensionInvocationError, IExtensionBridgeService } from '@termlnk/extension';
import { concatMap, defer, Observable, repeat, retry, Subscription, takeUntil } from 'rxjs';
import { ExtensionRuntimeService } from '../services/extension-runtime.service';

const RECONNECT_DELAY_MS = 1000;

/**
 * Connects this renderer's extension runtime to the main process: publishes the contribution
 * snapshot after every `ready` and runs the invocations main routes to this client.
 */
export class ExtensionBridgeController extends RxDisposable {
  private readonly _clientId = generateRandomId();
  private _outbox: ExtensionBridgeResponse[] = [];
  private _flushTimer: ReturnType<typeof setTimeout> | null = null;
  private _sending: Promise<void> = Promise.resolve();

  constructor(
    @IExtensionBridgeService private readonly _bridgeService: IExtensionBridgeService,
    @Inject(ExtensionRuntimeService) private readonly _runtimeService: ExtensionRuntimeService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();

    defer(() => this._session()).pipe(
      retry({ delay: RECONNECT_DELAY_MS }),
      repeat({ delay: RECONNECT_DELAY_MS }),
      takeUntil(this.dispose$)
    ).subscribe();
  }

  override dispose(): void {
    super.dispose();
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
    }
    this._outbox = [];
  }

  private _session(): Observable<never> {
    return new Observable<never>((observer) => {
      const running = new Map<string, Subscription>();
      let snapshot: Subscription | null = null;

      const requests = this._bridgeService.connect(this._clientId).subscribe({
        next: (request) => {
          if (request.type === 'ready') {
            snapshot?.unsubscribe();
            snapshot = this._runtimeService.contributions$.pipe(
              concatMap((contributions) => this._bridgeService.setContributions(this._clientId, contributions))
            ).subscribe({ error: (err) => observer.error(err) });
          } else if (request.type === 'invoke') {
            const execution = this._execute(request, () => running.delete(request.requestId));
            if (!execution.closed) {
              running.set(request.requestId, execution);
            }
          } else {
            running.get(request.requestId)?.unsubscribe();
            running.delete(request.requestId);
          }
        },
        error: (err) => {
          this._logService.warn('[ExtensionBridgeController]', 'Bridge connection lost, reconnecting', err);
          observer.error(err);
        },
        complete: () => observer.complete(),
      });

      return () => {
        requests.unsubscribe();
        snapshot?.unsubscribe();
        for (const subscription of running.values()) {
          subscription.unsubscribe();
        }
        running.clear();
      };
    });
  }

  private _execute(request: Extract<ExtensionBridgeRequest, { type: 'invoke' }>, onSettled: () => void): Subscription {
    const { requestId } = request;
    const subscription = new Subscription(onSettled);
    subscription.add(this._runtimeService.invoke(request.ref, request.payload).subscribe({
      next: (value) => this._send({ type: 'next', requestId, value }),
      error: (err) => {
        const error = ExtensionInvocationError.from(err);
        this._send({ type: 'error', requestId, code: error.code, message: error.message });
        subscription.unsubscribe();
      },
      complete: () => {
        this._send({ type: 'complete', requestId });
        subscription.unsubscribe();
      },
    }));
    return subscription;
  }

  /** Batches responses per macrotask so streamed deltas share one round trip. */
  private _send(response: ExtensionBridgeResponse): void {
    this._outbox.push(response);
    this._flushTimer ??= setTimeout(() => this._flush(), 0);
  }

  private _flush(): void {
    this._flushTimer = null;
    const batch = this._outbox;
    this._outbox = [];
    this._sending = this._sending
      .then(() => this._bridgeService.respond(this._clientId, batch))
      .catch((err) => this._logService.warn('[ExtensionBridgeController]', 'Failed to deliver extension responses', err));
  }
}
