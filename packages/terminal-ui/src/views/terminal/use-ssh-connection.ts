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

import type { ISSHConnectionLoss, SSHHopProgressStatus, SSHSessionEvent } from '@termlnk/rpc';
import type { ISSHService } from '@termlnk/rpc-client';
import type { RefObject } from 'react';
import type { ITerminalUIService, TerminalSessionStatus } from '../../services/terminal/terminal-ui.service';
import type { useSubscriptionManager } from '../hooks';
import { SSHSessionStatus } from '@termlnk/rpc';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface IHopState {
  hopId: string;
  hopLabel: string;
  hopIndex: number;
  hopCount: number;
  status: SSHHopProgressStatus;
  message?: string;
}

const DISCONNECTED_STATUSES = new Set([SSHSessionStatus.CLOSED, SSHSessionStatus.ERROR, SSHSessionStatus.AUTH_FAILED]);

const sshStatusToTerminalStatus = (status: SSHSessionStatus): TerminalSessionStatus => status as TerminalSessionStatus;

export interface IUseSSHConnectionOptions {
  sessionId: string;
  hostId: string;
  sshService: ISSHService;
  terminalUIService: ITerminalUIService;
  subscriptions: ReturnType<typeof useSubscriptionManager>;
  connectedRef: RefObject<boolean>;
  onData: (data: string | Uint8Array, callback?: () => void) => void;
  getSize: () => { cols: number; rows: number };
}

export function useSSHConnection(options: IUseSSHConnectionOptions) {
  const {
    sessionId,
    sshService,
    terminalUIService,
    subscriptions,
    connectedRef,
    onData,
    getSize,
  } = options;

  const connectRequestedRef = useRef(false);

  const [error, setError] = useState('');
  const [loss, setLoss] = useState<ISSHConnectionLoss | null>(null);
  /** Whether a reconnect was tried since the loss, i.e. `error` belongs to that attempt. */
  const [hasRetried, setHasRetried] = useState(false);
  const [status, setStatus] = useState<TerminalSessionStatus>('connecting');
  const [pendingEvent, setPendingEvent] = useState<SSHSessionEvent | null>(null);
  const [hopStates, setHopStates] = useState<IHopState[]>([]);

  const subscribeToSession = useCallback((backendId: string) => {
    subscriptions.setSub('status', sshService.status$(backendId).subscribe((s) => {
      const mapped = sshStatusToTerminalStatus(s);
      setStatus(mapped);
      if (s === SSHSessionStatus.CONNECTING) {
        setHasRetried(true);
      }
      if (s === SSHSessionStatus.CONNECTING || s === SSHSessionStatus.READY) {
        // Resizes are only forwarded once the shell is up, so the shell opens and starts with the current size.
        const { cols, rows } = getSize();
        sshService.resize(backendId, rows, cols).catch(console.error);
      }
      connectedRef.current = s === SSHSessionStatus.READY;
      if (DISCONNECTED_STATUSES.has(s)) {
        setPendingEvent(null);
      }
    }));

    subscriptions.setSub('event', sshService.event$(backendId).subscribe((event) => {
      if (event.type === 'log') {
        return;
      }
      if (event.type === 'keyboard_interactive' || event.type === 'change_password' || event.type === 'host_key_verify') {
        setPendingEvent(event);
      }
      if (event.type === 'banner') {
        onData(`\r\n${event.message}\r\n`);
      }
      if (event.type === 'hop_progress') {
        setHopStates((prev) => {
          const next = prev.filter((h) => h.hopId !== event.hopId);
          next.push({
            hopId: event.hopId,
            hopLabel: event.hopLabel,
            hopIndex: event.hopIndex,
            hopCount: event.hopCount,
            status: event.status,
            message: event.message,
          });
          return next.sort((a, b) => a.hopIndex - b.hopIndex);
        });
      }
    }));

    subscriptions.setSub('error', sshService.error$(backendId).subscribe((err) => {
      setError(err);
    }));

    let isLost = false;
    subscriptions.setSub('loss', sshService.connectionLoss$(backendId).subscribe((next) => {
      if (next && !isLost) {
        setHasRetried(false);
      }
      isLost = next !== null;
      setLoss(next);
    }));

    subscriptions.setSub('output', sshService.data$(backendId).subscribe((chunk) => {
      if (chunk.data.byteLength === 0) {
        chunk.acknowledge();
        return;
      }
      onData(chunk.data, chunk.acknowledge);
    }));
  }, [sshService, subscriptions, connectedRef, onData, getSize]);

  const isReconnectScheduled = status === 'error' && loss?.reconnect != null;
  const tabStatus = isReconnectScheduled ? 'connecting' : status;
  useEffect(() => {
    terminalUIService.updateSessionStatus(sessionId, tabStatus);
  }, [terminalUIService, sessionId, tabStatus]);

  const retry = useCallback(async (password: string) => {
    setError('');
    setPendingEvent(null);
    setHopStates([]);
    setStatus('connecting');
    try {
      await sshService.retrySession(sessionId, password);
    } catch (err) {
      console.error('[Terminal] Retry failed:', err);
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      setStatus('error');
    }
  }, [sshService, sessionId]);

  const cancelReconnect = useCallback(() => {
    sshService.cancelReconnect(sessionId).catch((err) => console.error('[Terminal] Cancel reconnect failed:', err));
  }, [sshService, sessionId]);

  const respondKeyboardInteractive = useCallback(async (responses: string[], viaHopId?: string) => {
    try {
      await sshService.respondKeyboardInteractive(sessionId, responses, viaHopId);
      setPendingEvent(null);
    } catch (err) {
      console.error('[Terminal] Keyboard-interactive response failed:', err);
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  }, [sshService, sessionId]);

  const respondHostKeyVerify = useCallback(async (action: 'accept_save' | 'accept_once' | 'reject') => {
    try {
      await sshService.respondHostKeyVerify(sessionId, action);
      setPendingEvent(null);
    } catch (err) {
      console.error('[Terminal] Host-key verify response failed:', err);
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
    }
  }, [sshService, sessionId]);

  const disconnect = useCallback(() => {
    connectedRef.current = false;
    subscriptions.unsubscribeAll();
    sshService.closeSession(sessionId).catch(console.error);
  }, [sshService, sessionId, connectedRef, subscriptions]);

  const attachToExisting = useCallback((backendId: string) => {
    if (connectRequestedRef.current) {
      return;
    }
    connectRequestedRef.current = true;
    setError('');
    setPendingEvent(null);
    setHopStates([]);
    setStatus('connecting');

    subscribeToSession(backendId);

    // The initial fit() runs before the onResize listener is wired, so push its geometry explicitly.
    const { cols, rows } = getSize();
    sshService.resize(backendId, rows, cols).catch(console.error);
  }, [getSize, sshService, subscribeToSession]);

  return {
    status,
    error,
    loss,
    hasRetried,
    pendingEvent,
    hopStates,
    connectRequestedRef,
    retry,
    cancelReconnect,
    respondKeyboardInteractive,
    respondHostKeyVerify,
    disconnect,
    attachToExisting,
  };
}
