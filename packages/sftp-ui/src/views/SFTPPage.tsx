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

import type { ISFTPTransferTask } from '@termlnk/rpc';
import type { IHost } from '@termlnk/terminal';
import { ILogService, LocaleService, Quantity } from '@termlnk/core';
import { Button, useDependency, useObservable } from '@termlnk/design';
import { IHostManagerService } from '@termlnk/rpc-client';
import { HostType } from '@termlnk/terminal';
import { FolderSync, Unplug } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ISFTPRevealService } from '../services/reveal/sftp-reveal.service';
import { IBrowserFileTransferService } from '../services/transfer/browser-file-transfer.service';
import { DualPaneLayout } from './dual-pane/DualPaneLayout';
import { RemoteFilePane } from './dual-pane/RemoteFilePane';
import { useSFTPPageConnection } from './hooks/use-sftp-page-connection';
import { useTransferQueue } from './hooks/use-transfer-queue';
import { HostSelector } from './host-selector/HostSelector';
import { SFTPConnectionOverlay } from './SFTPConnectionOverlay';
import { TransferHistoryButton } from './transfer/TransferHistoryButton';
import { TransferOverlay } from './transfer/TransferOverlay';

interface ISelectedHost {
  id: string;
  name: string;
  address: string;
}

export function SFTPPage() {
  // Web shell registers IBrowserFileTransferService; desktop leaves it unbound.
  const browserTransfer = useDependency(IBrowserFileTransferService, Quantity.OPTIONAL);
  const isWebShell = browserTransfer !== null;

  const [selectedHost, setSelectedHost] = useState<ISelectedHost | null>(null);
  const connection = useSFTPPageConnection(selectedHost?.id ?? null);

  const localeService = useDependency(LocaleService);
  const logService = useDependency(ILogService);
  const hostManagerService = useDependency(IHostManagerService);
  const revealService = useDependency(ISFTPRevealService);
  const revealHostId = useObservable(revealService.request$, null)?.hostId;

  useEffect(() => {
    if (!revealHostId) {
      return;
    }
    let cancelled = false;
    hostManagerService.getInfo(revealHostId).then((host) => {
      if (!cancelled && host.type === HostType.HOST) {
        const { id, label, addr } = host as IHost;
        setSelectedHost((prev) => (prev?.id === id ? prev : { id, name: label, address: addr }));
      }
    }).catch((err) => {
      revealService.clear();
      logService.error('[SFTPPage]', 'Failed to load the host to reveal:', err);
    });
    return () => {
      cancelled = true;
    };
  }, [revealHostId, hostManagerService, revealService, logService]);

  const [completedTransfers, setCompletedTransfers] = useState({ upload: 0, download: 0 });
  const handleTransferComplete = useCallback((task: ISFTPTransferTask) => {
    setCompletedTransfers((prev) => ({ ...prev, [task.direction]: prev[task.direction] + 1 }));
  }, []);

  const transfers = useTransferQueue(connection.backendSessionId, {
    onTransferComplete: handleTransferComplete,
  });

  const handleHostSelect = useCallback((hostId: string, hostName: string, hostAddress: string) => {
    setSelectedHost({ id: hostId, name: hostName, address: hostAddress });
  }, []);

  const handleDisconnect = useCallback(() => {
    connection.disconnect();
    setSelectedHost(null);
  }, [connection]);

  const handlePasswordSubmit = useCallback((password: string) => {
    connection.respondKeyboardInteractive([password]);
  }, [connection]);

  const handleRetry = useCallback((password: string) => {
    connection.retry(password);
  }, [connection]);

  const { uploadFiles, downloadFiles } = transfers;

  const isConnected = connection.state.phase === 'ready';
  const connectedHostId = connection.state.phase === 'ready' ? connection.state.hostId : null;
  const isConnecting = connection.state.phase !== 'idle' && connection.state.phase !== 'ready';

  return (
    <div className="tm:relative tm:flex tm:size-full tm:flex-col tm:overflow-hidden tm:bg-surface">
      <div
        className="
          tm:flex tm:h-subbar tm:shrink-0 tm:items-center tm:gap-1.5 tm:border-b tm:border-divider tm:bg-chrome
          tm:pr-1.5 tm:pl-gutter
        "
      >
        <FolderSync size={16} strokeWidth={1.6} className="tm:text-fg-muted" />
        <span className="tm:text-small tm:font-medium tm:text-fg-muted tm:select-none">SFTP</span>
        <div className="tm:mx-0.5 tm:h-3.5 tm:w-px tm:bg-divider" />
        <HostSelector
          selectedHostId={selectedHost?.id ?? null}
          selectedHostName={selectedHost?.name ?? ''}
          onSelect={handleHostSelect}
        />
        {isConnected && (
          <>
            <div className="tm:flex-1" />
            <TransferHistoryButton />
            <Button
              variant="ghost"
              size="sm"
              className="tm:text-fg-muted"
              onClick={handleDisconnect}
            >
              <Unplug size={14} strokeWidth={1.6} />
              {localeService.t('sftp-ui.page.disconnect')}
            </Button>
          </>
        )}
      </div>

      <div className="tm:flex-1 tm:overflow-hidden">
        {!selectedHost && (
          <div className="tm:flex tm:h-full tm:items-center tm:justify-center">
            <div className="tm:text-center">
              <FolderSync size={40} strokeWidth={1} className="tm:mx-auto tm:text-fg-subtle" />
              <div className="tm:mt-3 tm:text-body tm:text-fg-muted tm:select-none">
                {localeService.t('sftp-ui.page.selectHostHint')}
              </div>
            </div>
          </div>
        )}

        {isConnecting && (
          <SFTPConnectionOverlay
            hostName={selectedHost?.name ?? ''}
            hostAddress={selectedHost?.address ?? ''}
            state={connection.state}
            onClose={handleDisconnect}
            onPasswordSubmit={handlePasswordSubmit}
            onRetry={handleRetry}
          />
        )}

        {isConnected && (
          <div className="tm:h-full tm:overflow-hidden">
            {isWebShell
              ? (
                <RemoteFilePane
                  sessionId={connection.backendSessionId}
                  hostId={connectedHostId}
                  onUpload={uploadFiles}
                  refreshTrigger={completedTransfers.upload}
                />
              )
              : (
                <DualPaneLayout
                  sessionId={connection.backendSessionId}
                  hostId={connectedHostId}
                  onUpload={uploadFiles}
                  onDownload={downloadFiles}
                  remoteRefreshTrigger={completedTransfers.upload}
                  localRefreshTrigger={completedTransfers.download}
                />
              )}
          </div>
        )}
      </div>

      <TransferOverlay onCancel={transfers.cancel} />
    </div>
  );
}
