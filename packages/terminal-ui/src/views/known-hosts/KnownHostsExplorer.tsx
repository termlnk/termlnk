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

import type { IKnownHost } from '@termlnk/terminal';
import { IConfirmService, LocaleService } from '@termlnk/core';
import { Button, useDependency } from '@termlnk/design';
import { IKeychainManagerService } from '@termlnk/rpc-client';
import { ExplorerEmpty, ExplorerHeader, ExplorerItem, TooltipWrapper } from '@termlnk/ui';
import { Eraser, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { IKnownHostDetailDialogService } from '../../services/known-hosts/known-host-detail-dialog.service';

export function KnownHostsExplorer() {
  const localeService = useDependency(LocaleService);
  const keychain = useDependency(IKeychainManagerService);
  const confirmService = useDependency(IConfirmService);
  const detailDialogService = useDependency(IKnownHostDetailDialogService);
  const t = useCallback((k: string) => localeService.t(k), [localeService]);

  const [rows, setRows] = useState<IKnownHost[]>([]);

  const reload = useCallback(() => {
    keychain.listKnownHosts().then(setRows).catch(() => {});
  }, [keychain]);

  useEffect(() => {
    reload();
    const sub = keychain.onKnownHostsChanged$().subscribe(reload);
    return () => sub.unsubscribe();
  }, [keychain, reload]);

  const remove = useCallback((id: string) => {
    keychain.deleteKnownHost(id).catch(() => {});
  }, [keychain]);

  const clearAll = useCallback(async () => {
    if (rows.length === 0) {
      return;
    }
    const confirmed = await confirmService.confirm({
      id: 'clear-all-known-hosts',
      title: { title: 'terminal-ui.knownHosts.confirm.clearAllTitle' },
      description: { title: localeService.t('terminal-ui.knownHosts.confirm.clearAllDesc', String(rows.length)) },
      confirmText: localeService.t('terminal-ui.knownHosts.confirm.delete'),
      confirmVariant: 'destructive',
    });
    if (!confirmed) {
      return;
    }
    keychain.deleteKnownHosts(rows.map((r) => r.id)).catch(() => {});
  }, [keychain, rows, confirmService, localeService]);

  return (
    <div className="tm:flex tm:size-full tm:flex-col tm:bg-chrome tm:text-fg-muted">
      <ExplorerHeader title={t('terminal-ui.knownHosts.title')}>
        {rows.length > 0 && (
          <TooltipWrapper side="bottom" labelKey="terminal-ui.knownHosts.action.clearAll">
            <Button variant="ghost" size="icon-sm" onClick={clearAll}>
              <Eraser strokeWidth={1.5} />
            </Button>
          </TooltipWrapper>
        )}
      </ExplorerHeader>

      {rows.length === 0
        ? <ExplorerEmpty icon={<ShieldCheck size={26} strokeWidth={1.4} />} text={t('terminal-ui.knownHosts.empty')} />
        : (
          <div className="tm:min-h-0 tm:flex-1 tm:overflow-y-auto">
            {rows.map((row) => (
              <ExplorerItem
                key={row.id}
                title={`${row.host}:${row.port}`}
                subtitle={(
                  <>
                    <span className="tm:mr-1.5 tm:text-fg-muted">{row.keyType}</span>
                    {row.fingerprint}
                  </>
                )}
                onClick={() => detailDialogService.open(row)}
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="
                    tm:hidden
                    tm:group-hover:flex
                    tm:hover:bg-red/10 tm:hover:text-red
                  "
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(row.id);
                  }}
                >
                  <Trash2 className="tm:size-3.5" />
                </Button>
              </ExplorerItem>
            ))}
          </div>
        )}
    </div>
  );
}
