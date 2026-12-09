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

import type { ExtensionBridgeRequest, ExtensionBridgeResponse, ExtensionContribution, IExtensionBridgeService, IExtensionContributionRef, IExtensionInvokeOptions, IExtensionRuntimeService } from '@termlnk/extension';
import type { Subscriber } from 'rxjs';
import { Disposable, generateRandomId, ILogService } from '@termlnk/core';
import { ExtensionInvocationError, getContributionKey, toContributionRef } from '@termlnk/extension';
import { BehaviorSubject, Observable } from 'rxjs';

interface IClientSession {
  readonly clientId: string;
  /** Connection order; the earliest connected client wins executor elections. */
  readonly order: number;
  readonly requests: Subscriber<ExtensionBridgeRequest>;
  contributions: ReadonlyMap<string, ExtensionContribution>;
}

interface IPendingCall {
  readonly clientId: string;
  readonly subscriber: Subscriber<unknown>;
}

/**
 * Main-process side of the extension bridge. Every renderer runs the same extensions, so each
 * contribution is invoked on exactly one executor client: per extension, the earliest connected
 * client that registered it stays the executor until it disconnects or drops the extension.
 */
export class ExtensionBridgeService extends Disposable implements IExtensionBridgeService, IExtensionRuntimeService {
  private readonly _clients = new Map<string, IClientSession>();
  private readonly _executors = new Map<string, string>();
  private readonly _pending = new Map<string, IPendingCall>();
  private _sequence = 0;

  private readonly _contributions$ = new BehaviorSubject<ReadonlyArray<ExtensionContribution>>([]);
  readonly contributions$: Observable<ReadonlyArray<ExtensionContribution>> = this._contributions$.asObservable();

  constructor(
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  override dispose(): void {
    super.dispose();
    for (const session of [...this._clients.values()]) {
      this._disconnect(session);
      session.requests.complete();
    }
    this._contributions$.complete();
  }

  connect(clientId: string): Observable<ExtensionBridgeRequest> {
    return new Observable<ExtensionBridgeRequest>((requests) => {
      const previous = this._clients.get(clientId);
      if (previous) {
        this._disconnect(previous);
        previous.requests.complete();
      }

      const session: IClientSession = { clientId, order: ++this._sequence, requests, contributions: new Map() };
      this._clients.set(clientId, session);
      this._logService.debug('[ExtensionBridgeService]', `Client connected: ${clientId}`);
      requests.next({ type: 'ready' });

      return () => {
        if (this._clients.get(clientId) === session) {
          this._disconnect(session);
        }
      };
    });
  }

  async setContributions(clientId: string, contributions: ReadonlyArray<ExtensionContribution>): Promise<void> {
    const session = this._clients.get(clientId);
    if (!session) {
      throw new Error(`Extension host client "${clientId}" is not connected`);
    }
    session.contributions = new Map(contributions.map((c) => [getContributionKey(c), c]));
    this._publish();
  }

  async respond(clientId: string, responses: ReadonlyArray<ExtensionBridgeResponse>): Promise<void> {
    for (const response of responses) {
      const call = this._pending.get(response.requestId);
      if (!call || call.clientId !== clientId) {
        continue;
      }
      if (response.type === 'next') {
        call.subscriber.next(response.value);
        continue;
      }
      this._pending.delete(response.requestId);
      if (response.type === 'complete') {
        call.subscriber.complete();
      } else {
        call.subscriber.error(new ExtensionInvocationError(response.code, response.message));
      }
    }
  }

  getContributions(): ReadonlyArray<ExtensionContribution> {
    return this._contributions$.getValue();
  }

  invoke(ref: IExtensionContributionRef, payload: unknown, options?: IExtensionInvokeOptions): Observable<unknown> {
    return new Observable<unknown>((subscriber) => {
      const session = this._resolveExecutor(ref);
      if (!session) {
        subscriber.error(new ExtensionInvocationError('not-found', `No connected extension host provides ${getContributionKey(ref)}`));
        return;
      }

      const requestId = generateRandomId();
      this._pending.set(requestId, { clientId: session.clientId, subscriber });
      session.requests.next({ type: 'invoke', requestId, ref: toContributionRef(ref), payload });

      const timer = options?.timeoutMs === undefined
        ? undefined
        : setTimeout(() => {
          if (this._pending.delete(requestId)) {
            this._sendCancel(session.clientId, requestId);
            subscriber.error(new ExtensionInvocationError('timeout', `${getContributionKey(ref)} timed out after ${options.timeoutMs}ms`));
          }
        }, options.timeoutMs);

      return () => {
        clearTimeout(timer);
        if (this._pending.delete(requestId)) {
          this._sendCancel(session.clientId, requestId);
        }
      };
    });
  }

  private _disconnect(session: IClientSession): void {
    this._clients.delete(session.clientId);
    this._logService.debug('[ExtensionBridgeService]', `Client disconnected: ${session.clientId}`);

    for (const [requestId, call] of [...this._pending]) {
      if (call.clientId === session.clientId) {
        this._pending.delete(requestId);
        call.subscriber.error(new ExtensionInvocationError('disconnected', `Extension host client "${session.clientId}" disconnected`));
      }
    }
    this._publish();
  }

  private _sendCancel(clientId: string, requestId: string): void {
    this._clients.get(clientId)?.requests.next({ type: 'cancel', requestId });
  }

  private _resolveExecutor(ref: IExtensionContributionRef): IClientSession | undefined {
    const key = getContributionKey(ref);
    const executorId = this._executors.get(ref.extensionId);
    const executor = executorId ? this._clients.get(executorId) : undefined;
    if (executor?.contributions.has(key)) {
      return executor;
    }
    return this._sortedClients().find((session) => session.contributions.has(key));
  }

  private _electExecutors(): void {
    const sessions = this._sortedClients();
    const extensionIds = new Set<string>();
    for (const session of sessions) {
      for (const contribution of session.contributions.values()) {
        extensionIds.add(contribution.extensionId);
      }
    }

    for (const extensionId of [...this._executors.keys()]) {
      if (!extensionIds.has(extensionId)) {
        this._executors.delete(extensionId);
      }
    }

    for (const extensionId of extensionIds) {
      const current = this._clients.get(this._executors.get(extensionId) ?? '');
      if (current && providesExtension(current, extensionId)) {
        continue;
      }
      const elected = sessions.find((session) => providesExtension(session, extensionId));
      if (elected) {
        this._executors.set(extensionId, elected.clientId);
      }
    }
  }

  private _publish(): void {
    this._electExecutors();

    const merged = new Map<string, ExtensionContribution>();
    for (const session of this._sortedClients()) {
      for (const [key, contribution] of session.contributions) {
        if (!merged.has(key)) {
          merged.set(key, this._resolveExecutor(contribution)?.contributions.get(key) ?? contribution);
        }
      }
    }

    const next = [...merged.values()];
    if (JSON.stringify(next) !== JSON.stringify(this._contributions$.getValue())) {
      this._contributions$.next(next);
    }
  }

  private _sortedClients(): IClientSession[] {
    return [...this._clients.values()].sort((a, b) => a.order - b.order);
  }
}

function providesExtension(session: IClientSession, extensionId: string): boolean {
  for (const contribution of session.contributions.values()) {
    if (contribution.extensionId === extensionId) {
      return true;
    }
  }
  return false;
}
