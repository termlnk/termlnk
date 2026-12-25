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
import { Button, cn, useDependency } from '@termlnk/design';
import { ArrowUpDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ITransferHistoryService } from '../../services/transfer/transfer-history.service';

export function TransferHistoryButton() {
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

  const activeCount = transfers.filter(
    (t) => t.status === 'pending' || t.status === 'transferring'
  ).length;

  return (
    <Button
      variant="ghost"
      size="sm"
      aria-pressed={visible}
      className={cn('tm:text-fg-muted', { 'tm:bg-selected tm:text-fg': visible })}
      onClick={() => historyService.toggleOverlay()}
    >
      <ArrowUpDown size={14} strokeWidth={1.6} />
      <span>{localeService.t('sftp-ui.transfer.title')}</span>
      {activeCount > 0 && <span className="tm:text-fg-subtle tm:tabular-nums">{activeCount}</span>}
    </Button>
  );
}
