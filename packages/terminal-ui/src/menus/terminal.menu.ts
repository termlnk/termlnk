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

import type { IAccessor, Nullable } from '@termlnk/core';
import type { IAskAICommandParams, IMenuButtonItem, IMenuItem, IRevealInSFTPCommandParams, MenuSchemaType } from '@termlnk/ui';
import type { Observable } from 'rxjs';
import type { ITerminalCommandBlock, ITerminalMenuContext, TerminalMenuTarget } from '../models/terminal-menu-context.model';
import { ICommandService, isMacintosh, isWindows, LocaleService } from '@termlnk/core';
import { ASK_AI_COMMAND_ID, IExternalLinkService, MenuItemType, REVEAL_IN_SFTP_COMMAND_ID } from '@termlnk/ui';
import { map, of } from 'rxjs';
import { CloseActiveTabCommand } from '../commands/close-active-tab.command';
import { MaximizeSessionCommand } from '../commands/maximize-session.command';
import { SplitSessionCommand } from '../commands/split-session.command';
import { ClearTerminalCommand, CopyTextCommand, FindTextCommand, InsertPathCommand, OpenLinkCommand, PasteToTerminalCommand, ReconnectSessionCommand, RerunCommandCommand, SearchWebCommand, ShowInFolderCommand } from '../commands/terminal-context-menu.command';
import { ToggleTerminalSearchCommand } from '../commands/toggle-terminal-search.command';
import { TERMINAL_MENU } from '../services/terminal-context-menu/contextmenu-positions';
import { ITerminalContextMenuService } from '../services/terminal-context-menu/terminal-context-menu.service';
import { IWorkspaceService } from '../services/workspace/workspace.service';

const LABEL_MAX_LENGTH = 16;
const AI_OUTPUT_MAX_LENGTH = 8000;

type TargetOf<K extends TerminalMenuTarget['kind']> = Extract<TerminalMenuTarget, { kind: K }>;

function item(name: string, commandId: string, rest: Partial<IMenuButtonItem> = {}): IMenuButtonItem {
  return {
    id: `terminal-ui.terminal.context-menu.${name}`,
    title: `terminal-ui.terminal.context-menu.${name}`,
    type: MenuItemType.BUTTON,
    commandId,
    ...rest,
  };
}

function hiddenUnless(accessor: IAccessor, predicate: (context: ITerminalMenuContext) => boolean): Observable<boolean> {
  return accessor.get(ITerminalContextMenuService).context$.pipe(map((context) => !context || !predicate(context)));
}

/** Menu items are built each time the menu opens, so params can be taken from the current target. */
function targetOf<K extends TerminalMenuTarget['kind']>(accessor: IAccessor, kind: K): Nullable<TargetOf<K>> {
  const target = accessor.get(ITerminalContextMenuService).context?.target;
  return target?.kind === kind ? target as TargetOf<K> : null;
}

function whenTarget(accessor: IAccessor, kind: TerminalMenuTarget['kind'], commandId?: string): Observable<boolean> {
  if (commandId && !accessor.get(ICommandService).hasCommand(commandId)) {
    return of(true);
  }
  return hiddenUnless(accessor, ({ target }) => target?.kind === kind);
}

function toLabel(text: string): string {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > LABEL_MAX_LENGTH ? `${line.slice(0, LABEL_MAX_LENGTH)}…` : line;
}

function toCodeBlock(text: string): string {
  const longestFence = Math.max(2, ...Array.from(text.matchAll(/`{3,}/g), ([fence]) => fence.length));
  const fence = '`'.repeat(longestFence + 1);
  return `${fence}\n${text}\n${fence}`;
}

function describeCommand({ command, output, cwd }: ITerminalCommandBlock): string {
  const tail = output.length > AI_OUTPUT_MAX_LENGTH ? `…${output.slice(-AI_OUTPUT_MAX_LENGTH)}` : output;
  return toCodeBlock([cwd && `# ${cwd}`, `$ ${command}`, tail].filter(Boolean).join('\n'));
}

function CopyFactory(accessor: IAccessor): IMenuItem {
  return item('copy', CopyTextCommand.id, {
    params: { text: accessor.get(ITerminalContextMenuService).context?.selection },
    shortcutHint: isMacintosh ? '⌘+C' : undefined,
    hidden$: hiddenUnless(accessor, ({ selection }) => selection.length > 0),
  });
}

function FindSelectionFactory(accessor: IAccessor): IMenuItem {
  const text = targetOf(accessor, 'selection')?.text ?? '';
  return item('find-selection', FindTextCommand.id, {
    params: { text },
    titleArgs: [toLabel(text)],
    hidden$: hiddenUnless(accessor, ({ target }) => target?.kind === 'selection' && !target.text.includes('\n')),
  });
}

function SearchWebFactory(accessor: IAccessor): IMenuItem {
  return item('search-web', SearchWebCommand.id, {
    params: { text: targetOf(accessor, 'selection')?.text },
    hidden$: whenTarget(accessor, 'selection'),
  });
}

function SendToAIFactory(accessor: IAccessor): IMenuItem {
  const params: IAskAICommandParams = { text: toCodeBlock(targetOf(accessor, 'selection')?.text ?? ''), submit: false };
  return item('send-to-ai', ASK_AI_COMMAND_ID, { params, hidden$: whenTarget(accessor, 'selection', ASK_AI_COMMAND_ID) });
}

function OpenLinkFactory(accessor: IAccessor): IMenuItem {
  return item('open-link', OpenLinkCommand.id, { params: { url: targetOf(accessor, 'link')?.url }, hidden$: whenTarget(accessor, 'link') });
}

function CopyLinkFactory(accessor: IAccessor): IMenuItem {
  return item('copy-link', CopyTextCommand.id, { params: { text: targetOf(accessor, 'link')?.url }, hidden$: whenTarget(accessor, 'link') });
}

function ShowInFolderFactory(accessor: IAccessor): IMenuItem {
  const canShow = accessor.get(IExternalLinkService).canShowItemInFolder;
  const platform = isMacintosh ? 'mac' : isWindows ? 'windows' : 'linux';
  return item(`show-in-folder-${platform}`, ShowInFolderCommand.id, {
    params: { path: targetOf(accessor, 'path')?.path },
    hidden$: hiddenUnless(accessor, ({ target, sessionType }) => canShow && target?.kind === 'path' && sessionType === 'local'),
  });
}

function RevealInSFTPFactory(accessor: IAccessor): IMenuItem {
  const available = accessor.get(ICommandService).hasCommand(REVEAL_IN_SFTP_COMMAND_ID);
  const params: IRevealInSFTPCommandParams = {
    hostId: accessor.get(ITerminalContextMenuService).context?.hostId ?? '',
    path: targetOf(accessor, 'path')?.path ?? '',
  };
  return item('reveal-in-sftp', REVEAL_IN_SFTP_COMMAND_ID, {
    params,
    hidden$: hiddenUnless(accessor, ({ target, sessionType }) => available && target?.kind === 'path' && sessionType === 'ssh'),
  });
}

function CopyPathFactory(accessor: IAccessor): IMenuItem {
  return item('copy-path', CopyTextCommand.id, { params: { text: targetOf(accessor, 'path')?.path }, hidden$: whenTarget(accessor, 'path') });
}

function InsertPathFactory(accessor: IAccessor): IMenuItem {
  return item('insert-path', InsertPathCommand.id, { params: { path: targetOf(accessor, 'path')?.label }, hidden$: whenTarget(accessor, 'path') });
}

function CopyCommandFactory(accessor: IAccessor): IMenuItem {
  return item('copy-command', CopyTextCommand.id, {
    params: { text: targetOf(accessor, 'command')?.block.command },
    hidden$: whenTarget(accessor, 'command'),
  });
}

function CopyOutputFactory(accessor: IAccessor): IMenuItem {
  const text = targetOf(accessor, 'command')?.block.output;
  return item('copy-output', CopyTextCommand.id, { params: { text }, disabled$: of(!text), hidden$: whenTarget(accessor, 'command') });
}

function RerunCommandFactory(accessor: IAccessor): IMenuItem {
  return item('rerun-command', RerunCommandCommand.id, {
    params: { text: targetOf(accessor, 'command')?.block.command },
    disabled$: hiddenUnless(accessor, ({ isAtPrompt }) => isAtPrompt),
    hidden$: whenTarget(accessor, 'command'),
  });
}

function AskAIAboutCommandFactory(accessor: IAccessor): IMenuItem {
  const localeService = accessor.get(LocaleService);
  const block = targetOf(accessor, 'command')?.block;
  const name = block && block.exitCode !== 0 ? 'fix-with-ai' : 'explain-with-ai';
  const prompt = localeService.t(`terminal-ui.terminal.context-menu.${name}-prompt`, String(block?.exitCode ?? 0));
  const params: IAskAICommandParams = { text: block ? `${prompt}\n\n${describeCommand(block)}` : '', submit: true };
  return item(name, ASK_AI_COMMAND_ID, { params, hidden$: whenTarget(accessor, 'command', ASK_AI_COMMAND_ID) });
}

function PasteFactory(): IMenuItem {
  return item('paste', PasteToTerminalCommand.id, { shortcutHint: isMacintosh ? '⌘+V' : undefined });
}

function FindFactory(): IMenuItem {
  return item('find', ToggleTerminalSearchCommand.id);
}

function ClearFactory(): IMenuItem {
  return item('clear', ClearTerminalCommand.id);
}

function SplitFactory(): IMenuItem {
  return item('split', '');
}

function SplitRightFactory(): IMenuItem {
  return item('split-right', SplitSessionCommand.id, { title: 'terminal-ui.pane.split-right', params: { direction: 'horizontal' } });
}

function SplitDownFactory(): IMenuItem {
  return item('split-down', SplitSessionCommand.id, { title: 'terminal-ui.pane.split-down', params: { direction: 'vertical' } });
}

function MaximizeFactory(accessor: IAccessor): IMenuItem {
  const isMagnified = accessor.get(IWorkspaceService).magnifyState !== null;
  return item(isMagnified ? 'restore' : 'maximize', MaximizeSessionCommand.id);
}

function ReconnectFactory(accessor: IAccessor): IMenuItem {
  return item('reconnect', ReconnectSessionCommand.id, { hidden$: hiddenUnless(accessor, ({ terminal }) => terminal.reconnect !== undefined) });
}

function CloseFactory(): IMenuItem {
  return item('close', CloseActiveTabCommand.id, { destructive: true });
}

export const terminalMenuSchema: MenuSchemaType = {
  [TERMINAL_MENU]: {
    target: {
      order: 0,
      copy: { order: 0, menuItemFactory: CopyFactory },
      'find-selection': { order: 1, menuItemFactory: FindSelectionFactory },
      'search-web': { order: 2, menuItemFactory: SearchWebFactory },
      'send-to-ai': { order: 3, menuItemFactory: SendToAIFactory },
      'open-link': { order: 10, menuItemFactory: OpenLinkFactory },
      'copy-link': { order: 11, menuItemFactory: CopyLinkFactory },
      'show-in-folder': { order: 20, menuItemFactory: ShowInFolderFactory },
      'reveal-in-sftp': { order: 21, menuItemFactory: RevealInSFTPFactory },
      'copy-path': { order: 22, menuItemFactory: CopyPathFactory },
      'insert-path': { order: 23, menuItemFactory: InsertPathFactory },
      'copy-command': { order: 30, menuItemFactory: CopyCommandFactory },
      'copy-output': { order: 31, menuItemFactory: CopyOutputFactory },
      'rerun-command': { order: 32, menuItemFactory: RerunCommandFactory },
      'ask-ai': { order: 33, menuItemFactory: AskAIAboutCommandFactory },
    },
    edit: {
      order: 1,
      paste: { order: 0, menuItemFactory: PasteFactory },
      find: { order: 1, menuItemFactory: FindFactory },
      clear: { order: 2, menuItemFactory: ClearFactory },
    },
    pane: {
      order: 2,
      split: {
        order: 0,
        menuItemFactory: SplitFactory,
        right: { order: 0, menuItemFactory: SplitRightFactory },
        down: { order: 1, menuItemFactory: SplitDownFactory },
      },
      maximize: { order: 1, menuItemFactory: MaximizeFactory },
      reconnect: { order: 2, menuItemFactory: ReconnectFactory },
    },
    close: {
      order: 3,
      close: { order: 0, menuItemFactory: CloseFactory },
    },
  },
};
