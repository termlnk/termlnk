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

import { LocaleService } from '@termlnk/core';
import { Button, useDependency, useObservable } from '@termlnk/design';
import { ExplorerEmpty, ExplorerHeader, IContextMenuService } from '@termlnk/ui';
import { ArrowRightLeft, CirclePlus } from 'lucide-react';
import { useCallback } from 'react';
import { PORT_FORWARDING_NEW_RULE_MENU } from '../controllers/new-rule.menu';
import { IRuleDialogService } from '../services/rule-dialog/rule-dialog.service';
import { useRuleList } from './hooks/use-rule-list';
import { RuleListItem } from './rule-list/RuleListItem';

export function PortForwardingExplorer() {
  const localeService = useDependency(LocaleService);
  const contextMenuService = useDependency(IContextMenuService);
  const ruleDialog = useDependency(IRuleDialogService);
  const dialogState = useObservable(ruleDialog.state$, ruleDialog.getState());
  const rules = useRuleList();
  const t = useCallback((k: string) => localeService.t(k), [localeService]);

  const openAddMenu = (e: React.MouseEvent): void => {
    contextMenuService.triggerContextMenu(e.nativeEvent, PORT_FORWARDING_NEW_RULE_MENU);
  };

  const handleSelect = (ruleId: string): void => {
    ruleDialog.openEdit(ruleId);
  };

  const highlightedId = dialogState.open && dialogState.mode === 'edit' ? dialogState.ruleId : null;

  return (
    <div className="tm:flex tm:size-full tm:flex-col tm:bg-chrome tm:text-fg-muted">
      <ExplorerHeader title={t('port-forwarding-ui.menu.title')}>
        <Button variant="ghost" size="icon-sm" onClick={openAddMenu}>
          <CirclePlus strokeWidth={1.5} />
        </Button>
      </ExplorerHeader>

      {rules.length === 0
        ? <ExplorerEmpty icon={<ArrowRightLeft size={26} strokeWidth={1.4} />} text={t('port-forwarding-ui.list.empty')} />
        : (
          <div className="tm:min-h-0 tm:flex-1 tm:overflow-y-auto">
            {rules.map((rule) => (
              <RuleListItem
                key={rule.id}
                rule={rule}
                selected={rule.id === highlightedId}
                onSelect={handleSelect}
              />
            ))}
          </div>
        )}
    </div>
  );
}
