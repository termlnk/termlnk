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

import type { IPortForwardingRule } from '@termlnk/rpc';
import type { ReactNode } from 'react';
import { ICommandService, LocaleService } from '@termlnk/core';
import { Button, useDependency } from '@termlnk/design';
import { PortForwardingTunnelStatus, PortForwardingType } from '@termlnk/rpc';
import { ExplorerItem, IContextMenuService } from '@termlnk/ui';
import { Play, Square } from 'lucide-react';
import { StartRuleCommand } from '../../commands/start-rule.command';
import { StopRuleCommand } from '../../commands/stop-rule.command';
import { isRunning } from '../../common/tunnel-status';
import { PORT_FORWARDING_RULE_CONTEXT_MENU } from '../../controllers/rule-context.menu';
import { IRuleContextService } from '../../services/rule-context/rule-context.service';
import { useRuleState } from '../hooks/use-rule-list';
import { StatusBadge } from '../status/StatusBadge';
import { TrafficStats } from '../status/TrafficStats';

export interface IRuleListItemProps {
  rule: IPortForwardingRule;
  selected: boolean;
  onSelect: (ruleId: string) => void;
}

const LETTER_BY_TYPE: Record<PortForwardingType, string> = {
  [PortForwardingType.LOCAL]: 'L',
  [PortForwardingType.REMOTE]: 'R',
  [PortForwardingType.DYNAMIC]: 'D',
};

const FALLBACK_LABEL_BY_TYPE: Record<PortForwardingType, string> = {
  [PortForwardingType.LOCAL]: 'port-forwarding-ui.editor.typeLocal',
  [PortForwardingType.REMOTE]: 'port-forwarding-ui.editor.typeRemote',
  [PortForwardingType.DYNAMIC]: 'port-forwarding-ui.editor.typeDynamic',
};

function formatRuleFlow(rule: IPortForwardingRule): string {
  if (rule.type === PortForwardingType.DYNAMIC) {
    return `socks5://${rule.bindAddress}:${rule.bindPort}`;
  }
  const bind = `${rule.bindAddress}:${rule.bindPort}`;
  const dst = `${rule.destinationAddress ?? ''}:${rule.destinationPort ?? ''}`;
  return `${bind} → ${dst}`;
}

export function RuleListItem({ rule, selected, onSelect }: IRuleListItemProps) {
  const commandService = useDependency(ICommandService);
  const localeService = useDependency(LocaleService);
  const contextMenuService = useDependency(IContextMenuService);
  const ruleContextService = useDependency(IRuleContextService);
  const state = useRuleState(rule.id);
  const status = state?.status ?? PortForwardingTunnelStatus.IDLE;
  const running = isRunning(status);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    void commandService.executeCommand(running ? StopRuleCommand.id : StartRuleCommand.id, { ruleId: rule.id });
  };

  const handleContextMenu = (e: React.MouseEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    ruleContextService.setTarget({ rule, status });
    contextMenuService.triggerContextMenu(e.nativeEvent, PORT_FORWARDING_RULE_CONTEXT_MENU);
  };

  let subtitle: ReactNode = formatRuleFlow(rule);
  if (state?.error && status === PortForwardingTunnelStatus.FAILED) {
    subtitle = <span className="tm:text-red" title={state.error}>{state.error}</span>;
  } else if (state && status === PortForwardingTunnelStatus.ACTIVE) {
    subtitle = (
      <TrafficStats
        bytesIn={state.bytesIn}
        bytesOut={state.bytesOut}
        activeConnections={state.activeConnections}
      />
    );
  }

  return (
    <ExplorerItem
      icon={LETTER_BY_TYPE[rule.type]}
      title={rule.label || localeService.t(FALLBACK_LABEL_BY_TYPE[rule.type])}
      subtitle={subtitle}
      selected={selected}
      onClick={() => onSelect(rule.id)}
      onContextMenu={handleContextMenu}
    >
      <StatusBadge status={status} />
      <Button
        variant="ghost"
        size="icon-sm"
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={toggle}
        className="tm:text-fg-muted"
        title={localeService.t(running ? 'port-forwarding-ui.action.stop' : 'port-forwarding-ui.action.start')}
      >
        {running ? <Square className="tm:size-3.5" /> : <Play className="tm:size-3.5" />}
      </Button>
    </ExplorerItem>
  );
}
