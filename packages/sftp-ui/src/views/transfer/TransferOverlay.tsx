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
import { LocaleService } from '@termlnk/core';
import { cn, useDependency } from '@termlnk/design';
import { ArrowDownToLine, ArrowUpFromLine, Check, Loader2, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ITransferHistoryService } from '../../services/transfer/transfer-history.service';

interface ITransferOverlayProps {
  onCancel: (transferId: string) => void;
}

export function TransferOverlay({ onCancel }: ITransferOverlayProps) {
  const localeService = useDependency(LocaleService);
  const historyService = useDependency(ITransferHistoryService);
  const [transfers, setTransfers] = useState<ISFTPTransferTask[]>([]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sub = historyService.transfers$.subscribe(setTransfers);
    return () => sub.unsubscribe();
  }, [historyService]);

  useEffect(() => {
    const sub = historyService.overlayVisible$.subscribe(setVisible);
    return () => sub.unsubscribe();
  }, [historyService]);

  if (!visible || transfers.length === 0) {
    return null;
  }

  const hasCompleted = transfers.some(
    (t) => t.status === 'completed' || t.status === 'failed' || t.status === 'cancelled'
  );

  const activeCount = transfers.filter(
    (t) => t.status === 'pending' || t.status === 'transferring'
  ).length;

  return (
    <div
      className={cn(
        'tm:absolute tm:right-4 tm:bottom-4 tm:z-50',
        'tm:flex tm:w-80 tm:flex-col tm:rounded-lg tm:bg-popover tm:shadow-popover',
        'tm:animate-in tm:fade-in tm:slide-in-from-bottom-2'
      )}
    >
      <div className="tm:flex tm:h-subbar tm:items-center tm:justify-between tm:border-b tm:border-divider tm:px-3">
        <div className="tm:flex tm:items-center tm:gap-2 tm:text-small tm:font-medium tm:text-fg-muted">
          <span>{localeService.t('sftp-ui.transfer.title')}</span>
          {activeCount > 0 && (
            <span className="tm:rounded-full tm:bg-fill tm:px-1.5 tm:text-caption tm:text-fg-muted">
              {localeService.t('sftp-ui.transfer.active', String(activeCount))}
            </span>
          )}
        </div>
        <div className="tm:flex tm:items-center tm:gap-1">
          {hasCompleted && (
            <button
              type="button"
              className="
                tm:text-fg-subtle
                tm:hover:text-fg-muted
              "
              onClick={() => historyService.clearCompleted()}
              title={localeService.t('sftp-ui.transfer.clearCompleted')}
            >
              <Trash2 size={13} />
            </button>
          )}
          <button
            type="button"
            className="
              tm:text-fg-subtle
              tm:hover:text-fg-muted
            "
            onClick={() => historyService.hideOverlay()}
            title={localeService.t('sftp-ui.connection.action.close')}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="tm:max-h-64 tm:overflow-y-auto">
        {transfers.map((task) => (
          <TransferItem key={task.id} task={task} onCancel={onCancel} />
        ))}
      </div>
    </div>
  );
}

function TransferItem({ task, onCancel }: { task: ISFTPTransferTask; onCancel: (id: string) => void }) {
  const progress = task.totalBytes > 0
    ? Math.round((task.transferredBytes / task.totalBytes) * 100)
    : 0;

  const Icon = task.direction === 'upload' ? ArrowUpFromLine : ArrowDownToLine;

  return (
    <div className="tm:flex tm:items-center tm:gap-2 tm:px-3 tm:py-1.5 tm:text-small">
      <Icon size={14} className="tm:shrink-0 tm:text-fg-subtle" />
      <div className="tm:min-w-0 tm:flex-1">
        <div className="tm:flex tm:items-center tm:gap-2">
          <span className="tm:truncate tm:text-fg-muted">{task.filename}</span>
          <StatusBadge status={task.status} />
        </div>
        {task.status === 'transferring' && (
          <div className="tm:mt-0.5 tm:h-1 tm:rounded-full tm:bg-track">
            <div
              className="tm:h-1 tm:rounded-full tm:bg-accent tm:transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
      <span className="tm:shrink-0 tm:text-caption tm:text-fg-subtle tm:tabular-nums">
        {task.status === 'transferring' ? `${progress}%` : ''}
      </span>
      {(task.status === 'pending' || task.status === 'transferring') && (
        <button
          type="button"
          className="
            tm:shrink-0 tm:text-fg-subtle
            tm:hover:text-red
          "
          onClick={() => onCancel(task.id)}
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const localeService = useDependency(LocaleService);

  switch (status) {
    case 'transferring':
      return <Loader2 size={12} className="tm:shrink-0 tm:animate-spin tm:text-accent" />;
    case 'completed':
      return <Check size={12} className="tm:shrink-0 tm:text-green" />;
    case 'failed':
      return <X size={12} className="tm:shrink-0 tm:text-red" />;
    case 'cancelled':
      return <span className="tm:text-caption tm:text-fg-subtle">{localeService.t('sftp-ui.transfer.cancelled')}</span>;
    default:
      return null;
  }
}
