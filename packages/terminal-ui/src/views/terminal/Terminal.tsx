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

import type { IHost } from '@termlnk/terminal';
import type { ITerminalViewProps } from '../../services/terminal/terminal-view-registry.service';
import { ILogService, LocaleService } from '@termlnk/core';
import { cn, useDependency } from '@termlnk/design';
import { IFileTransferService } from '@termlnk/rpc';
import { IHostManagerService, ISSHService } from '@termlnk/rpc-client';
import { getCredentialUsername, HostType } from '@termlnk/terminal';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ITerminalUIService } from '../../services/terminal/terminal-ui.service';
import { quotePathForShell } from '../../utils/shell-path-escape';
import { useSubscriptionManager } from '../hooks';
import { useTerminalSession } from '../use-terminal-session';
import { FileTransferOverlay } from './FileTransferOverlay';
import { SSHConnectionOverlay } from './SSHConnectionOverlay';
import { SSHDisconnectBar, SSHRecoveryBar } from './SSHDisconnectBar';
import { TerminalSessionOverlays } from './TerminalSessionOverlays';
import { useFileTransfer } from './use-file-transfer';
import { useSessionRecovery } from './use-session-recovery';
import { useSSHConnection } from './use-ssh-connection';
import { useTerminalDrop } from './use-terminal-drop';

export function TerminalView(props: ITerminalViewProps) {
  const { sessionId, hostId, hostName, theme, allowTransparency } = props;
  const localeService = useDependency(LocaleService);
  const logService = useDependency(ILogService);
  const sshService = useDependency(ISSHService);
  const hostManagerService = useDependency(IHostManagerService);
  const terminalUIService = useDependency(ITerminalUIService);
  const fileTransferService = useDependency(IFileTransferService);
  const connectedRef = useRef(false);
  const reconnectRef = useRef<() => void>(() => {});
  const canReconnectRef = useRef(false);
  const disconnectBarRef = useRef<HTMLDivElement>(null);
  const dismissRecoveryRef = useRef<() => void>(() => {});
  const [isUserRetry, setIsUserRetry] = useState(false);
  const [hostInfo, setHostInfo] = useState<IHost | null>(null);

  const hostLabel = hostInfo?.label ?? hostName;
  const hostAddress = hostInfo?.addr ? `${hostInfo.addr}:${hostInfo.port || 22}` : '';

  const subscriptions = useSubscriptionManager();

  const session = useTerminalSession({
    sessionId,
    io: sshService,
    connectedRef,
    theme,
    allowTransparency,
    fontFamily: hostInfo?.settings?.fontFamily,
    fontSize: hostInfo?.settings?.fontSize,
    reconnect: () => reconnectRef.current(),
    onUserInput: () => dismissRecoveryRef.current(),
    onDisconnectedInput: (data) => {
      if (data === '\r' && canReconnectRef.current) {
        reconnectRef.current();
        return;
      }
      disconnectBarRef.current?.animate(
        [{ transform: 'none' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }],
        { duration: 280 }
      );
    },
  });
  const { isReady, terminalRef, write, getSize, resetProgress, commandTrackerRef, writeInput, focus } = session;

  const connection = useSSHConnection({
    sessionId,
    hostId,
    sshService,
    terminalUIService,
    subscriptions,
    connectedRef,
    onData: write,
    getSize,
  });
  const reconnect = (password: string): void => {
    setIsUserRetry(true);
    void connection.retry(password);
  };
  reconnectRef.current = () => reconnect('');

  const { loss } = connection;
  const isLost = loss !== null;
  useEffect(() => {
    if (!isLost) {
      setIsUserRetry(false);
    }
  }, [isLost]);

  const { recovery, dismiss: dismissRecovery, markCwdRestored } = useSessionRecovery({
    isLost,
    isReady: connection.status === 'ready',
    commandTrackerRef,
  });
  dismissRecoveryRef.current = dismissRecovery;

  const handleRestoreCwd = (): void => {
    if (recovery) {
      markCwdRestored();
      writeInput(`cd ${quotePathForShell(recovery.cwd, 'posix')}\r`);
      focus();
    }
  };

  const handleInsertCommand = (): void => {
    if (recovery) {
      dismissRecovery();
      writeInput(recovery.command);
      focus();
    }
  };

  // Retrying reuses this xterm instance, so the progress addon would still hold
  // its pre-disconnect state and swallow the next identical report.
  useEffect(() => {
    if (connection.status === 'connecting') {
      resetProgress();
    }
  }, [connection.status, resetProgress]);

  const { transferEvent, cancelTransfer } = useFileTransfer({
    backendSessionId: sessionId,
    fileTransferService,
  });

  const { isDragOver, dropHandlers } = useTerminalDrop({
    enabled: connection.status === 'ready',
    shellPath: null,
    onWriteInput: session.writeInput,
  });

  useEffect(() => {
    if (!isReady) {
      return;
    }
    let disposed = false;

    hostManagerService.getInfo(hostId)
      .then((host) => {
        if (disposed) {
          return;
        }
        if (host?.type === HostType.HOST) {
          setHostInfo(host as IHost);
        }
      })
      .catch((err) => {
        logService.error('[Terminal]', 'Failed to load host info:', err);
      });

    return () => {
      disposed = true;
    };
  }, [isReady, hostId, hostManagerService, logService]);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    if (connection.connectRequestedRef.current) {
      return;
    }

    connection.attachToExisting(sessionId);
  }, [isReady, connection.attachToExisting, sessionId]);

  const keyboardPromptEvent = connection.pendingEvent?.type === 'keyboard_interactive'
    ? connection.pendingEvent
    : null;
  const hasKeyboardPrompt = keyboardPromptEvent !== null;

  const hostKeyEvent = connection.pendingEvent?.type === 'host_key_verify'
    ? connection.pendingEvent
    : null;

  const handlePasswordSubmit = useCallback(async (password: string, shouldSavePassword: boolean) => {
    if (keyboardPromptEvent) {
      const responses = keyboardPromptEvent.prompts.map(() => password);
      await connection.respondKeyboardInteractive(responses, keyboardPromptEvent.viaHopId);
      return;
    }

    // Only persist when the credential carries its own username (password/rsa/key). An
    // identity credential resolves its username elsewhere, so converting it here would drop
    // the reference and save an empty username — leave it session-only.
    const username = getCredentialUsername(hostInfo?.credential);
    if (shouldSavePassword && hostInfo && username) {
      const updatedHost: IHost = {
        ...hostInfo,
        credential: {
          type: 'password',
          username,
          password,
        },
      };
      try {
        await hostManagerService.update(updatedHost);
        setHostInfo(updatedHost);
      } catch (err) {
        logService.error('[Terminal]', 'Failed to save password:', err);
      }
    }

    await connection.retry(password);
  }, [keyboardPromptEvent, connection, hostInfo, hostManagerService, logService]);

  const handleClose = useCallback(() => {
    terminalUIService.removeSession(sessionId);
    connection.disconnect();
  }, [sessionId, terminalUIService, connection]);

  useEffect(() => {
    return () => {
      connection.disconnect();
    };
  }, [connection.disconnect]);

  const isDisconnected = connection.status !== 'ready';
  const needsPrompt = hostKeyEvent !== null || hasKeyboardPrompt;
  const showConnectionPanel = isDisconnected && (!loss || needsPrompt);
  const acceptsPassword = hostInfo?.credential?.type === 'password' || hostInfo?.credential?.type === 'identity';
  canReconnectRef.current = connection.status === 'error' || (connection.status === 'auth_failed' && !acceptsPassword);

  const hopFailed = connection.hopStates.some((hop) => hop.status === 'failed');
  const overlayMode = useMemo(() => {
    if (hostKeyEvent) {
      return 'fingerprint';
    }
    if (hasKeyboardPrompt) {
      return 'password';
    }
    if (connection.status === 'auth_failed') {
      return acceptsPassword ? 'password' : 'error';
    }
    if (connection.status === 'error' || connection.status === 'closed' || hopFailed) {
      return 'error';
    }
    return 'progress';
  }, [hostKeyEvent, hasKeyboardPrompt, acceptsPassword, connection.status, hopFailed]);

  const fingerprintProps = useMemo(() => {
    if (!hostKeyEvent) {
      return undefined;
    }
    const prefix = hostKeyEvent.changed
      ? 'terminal-ui.connection.fingerprint.changed'
      : 'terminal-ui.connection.fingerprint.unknown';
    return {
      changed: hostKeyEvent.changed,
      title: localeService.t(`${prefix}.title`),
      subtitle: localeService.t(`${prefix}.subtitle`),
      label: `${hostKeyEvent.algorithm}`,
      value: hostKeyEvent.fingerprint,
    };
  }, [hostKeyEvent, localeService]);

  const statusText = useMemo(() => {
    if (hasKeyboardPrompt) {
      const prompt = keyboardPromptEvent?.prompts[0]?.prompt;
      const instruction = keyboardPromptEvent?.instructions;
      return instruction || prompt || localeService.t('terminal-ui.connection.status.auth');
    }
    if (overlayMode === 'password' && connection.status !== 'auth_failed') {
      return localeService.t('terminal-ui.connection.status.auth');
    }
    if (connection.status === 'auth_failed') {
      return connection.error || localeService.t('terminal-ui.connection.status.authFailed');
    }
    if (connection.status === 'error' || connection.status === 'closed') {
      return connection.error
        ? `${localeService.t('terminal-ui.connection.status.error')}: ${connection.error}`
        : localeService.t('terminal-ui.connection.status.error');
    }
    if (connection.status === 'authenticating') {
      return localeService.t('terminal-ui.connection.status.authenticating');
    }
    if (connection.status === 'opening_shell') {
      return localeService.t('terminal-ui.connection.status.openingShell');
    }
    return localeService.t('terminal-ui.connection.status.connecting');
  }, [hasKeyboardPrompt, keyboardPromptEvent, connection.error, localeService, overlayMode, connection.status]);

  return (
    <div ref={session.scopeRef} className="tm:flex tm:size-full tm:flex-col tm:overflow-hidden">
      <div className="tm:relative tm:flex-1 tm:overflow-hidden" {...dropHandlers}>
        <div
          ref={terminalRef}
          className={cn('tm-terminal-view tm:absolute tm:inset-0 tm:size-full tm:overflow-hidden', {
            'tm:pointer-events-none tm:opacity-0': showConnectionPanel,
          })}
        />
        {showConnectionPanel && (
          <div className="tm:relative tm:z-10 tm:flex tm:size-full tm:items-center tm:justify-center tm:p-6">
            <SSHConnectionOverlay
              hostName={hostLabel}
              hostAddress={hostAddress}
              mode={overlayMode}
              sessionStatus={connection.status}
              statusText={statusText}
              viaHopLabel={keyboardPromptEvent?.viaHopLabel}
              hopStates={connection.hopStates}
              onClose={handleClose}
              onRetry={() => connection.retry('')}
              onPasswordSubmit={handlePasswordSubmit}
              fingerprint={fingerprintProps}
              onFingerprintTrust={() => connection.respondHostKeyVerify('accept_save')}
              onFingerprintAcceptOnce={() => connection.respondHostKeyVerify('accept_once')}
              onFingerprintReject={() => connection.respondHostKeyVerify('reject')}
            />
          </div>
        )}
        {transferEvent && (
          <FileTransferOverlay event={transferEvent} onCancel={cancelTransfer} />
        )}
        <TerminalSessionOverlays
          session={session}
          isDragOver={isDragOver}
          theme={theme}
          showSessionUI={!showConnectionPanel}
          progressClassName={transferEvent ? 'tm:bottom-28' : undefined}
        />
      </div>
      {isDisconnected && loss && !needsPrompt && (
        <SSHDisconnectBar
          barRef={disconnectBarRef}
          loss={loss}
          status={connection.status}
          attemptError={connection.hasRetried ? connection.error : ''}
          acceptsPassword={acceptsPassword}
          shouldFocusPassword={isUserRetry}
          onReconnect={reconnect}
          onCancel={connection.cancelReconnect}
          onClose={handleClose}
        />
      )}
      {recovery && (
        <SSHRecoveryBar
          recovery={recovery}
          onRestoreCwd={handleRestoreCwd}
          onInsertCommand={handleInsertCommand}
          onDismiss={dismissRecovery}
        />
      )}
    </div>
  );
}
