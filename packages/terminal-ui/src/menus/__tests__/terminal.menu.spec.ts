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

import type { Dependency } from '@termlnk/core';
import type { IMenuItem, IMenuSchema } from '@termlnk/ui';
import type { ITerminalMenuContext } from '../../models/terminal-menu-context.model';
import { ConfigService, ICommandService, IConfigService, Injector, LocaleService } from '@termlnk/core';
import { ASK_AI_COMMAND_ID, IContextMenuService, IExternalLinkService, IMenuManagerService, MenuManagerService, REVEAL_IN_SFTP_COMMAND_ID } from '@termlnk/ui';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TERMINAL_MENU } from '../../services/terminal-context-menu/contextmenu-positions';
import { ITerminalContextMenuService, TerminalContextMenuService } from '../../services/terminal-context-menu/terminal-context-menu.service';
import { IWorkspaceService } from '../../services/workspace/workspace.service';
import { terminalMenuSchema } from '../terminal.menu';

const PREFIX = 'terminal-ui.terminal.context-menu.';
const block = { command: 'pnpm build', output: 'boom', exitCode: 1, cwd: '/app' };

async function openMenu(context: Partial<ITerminalMenuContext>, commands: string[] = [ASK_AI_COMMAND_ID, REVEAL_IN_SFTP_COMMAND_ID]) {
  const injector = new Injector([
    [IConfigService, { useClass: ConfigService }],
    [IMenuManagerService, { useClass: MenuManagerService }],
    [ITerminalContextMenuService, { useClass: TerminalContextMenuService }],
    [IContextMenuService, { useValue: { triggerContextMenu: vi.fn() } as never }],
    [ICommandService, { useValue: { hasCommand: (id: string) => commands.includes(id) } as never }],
    [IExternalLinkService, { useValue: { canShowItemInFolder: true } as never }],
    [IWorkspaceService, { useValue: { magnifyState: null } as never }],
    [LocaleService, { useValue: { t: (key: string, ...args: string[]) => [key, ...args].join(' ') } as never }],
  ] as Dependency[]);
  injector.get(IMenuManagerService).appendRootMenu(terminalMenuSchema);
  injector.get(ITerminalContextMenuService).open({} as MouseEvent, {
    sessionId: 's',
    sessionType: 'local',
    hostId: '',
    selection: '',
    target: null,
    isAtPrompt: true,
    terminal: { paste: vi.fn(), run: vi.fn(), clear: vi.fn() },
    ...context,
  });

  const items = new Map<string, IMenuItem>();
  const collect = async (schemas: IMenuSchema[]): Promise<void> => {
    for (const { item, children } of schemas) {
      if (item && !await firstValueFrom(item.hidden$ ?? of(false))) {
        items.set(item.id.replace(PREFIX, ''), item);
      }
      await collect(children ?? []);
    }
  };
  await collect(injector.get(IMenuManagerService).getMenuByPosition(TERMINAL_MENU));
  return items;
}

const COMMON = ['paste', 'find', 'clear', 'split', 'split-right', 'split-down', 'maximize', 'close'];

describe('terminal menu', () => {
  it('offers only the common items on empty space', async () => {
    expect([...(await openMenu({})).keys()]).toEqual(COMMON);
  });

  it('puts selection actions first', async () => {
    const items = await openMenu({ selection: 'hello', target: { kind: 'selection', text: 'hello' } });
    expect([...items.keys()]).toEqual(['copy', 'find-selection', 'search-web', 'send-to-ai', ...COMMON]);
    expect(items.get('copy')?.params).toEqual({ text: 'hello' });
    expect(items.get('send-to-ai')?.params).toMatchObject({ submit: false });
  });

  it('acts on the link under the pointer while the selection stays copyable', async () => {
    const items = await openMenu({ selection: 'hello', target: { kind: 'link', url: 'https://a.b' } });
    expect([...items.keys()]).toEqual(['copy', 'open-link', 'copy-link', ...COMMON]);
  });

  it('reveals local paths in the file manager and remote paths in SFTP', async () => {
    const target = { kind: 'path', path: '/app/a.ts', label: 'a.ts' } as const;
    const local = [...(await openMenu({ target })).keys()];
    expect(local[0]).toMatch(/^show-in-folder-/);
    expect(local.slice(1, 3)).toEqual(['copy-path', 'insert-path']);

    const terminal = { paste: vi.fn(), run: vi.fn(), clear: vi.fn(), reconnect: vi.fn() };
    const remote = await openMenu({ target, sessionType: 'ssh', hostId: 'h', terminal });
    expect([...remote.keys()].slice(0, 3)).toEqual(['reveal-in-sftp', 'copy-path', 'insert-path']);
    expect(remote.get('reveal-in-sftp')?.params).toEqual({ hostId: 'h', path: '/app/a.ts' });
    expect(remote.has('reconnect')).toBe(true);
  });

  it('offers to fix failed commands and explain successful ones', async () => {
    const failed = await openMenu({ target: { kind: 'command', block } });
    expect([...failed.keys()].slice(0, 4)).toEqual(['copy-command', 'copy-output', 'rerun-command', 'fix-with-ai']);
    expect(failed.get('fix-with-ai')?.params).toEqual({
      text: `${PREFIX}fix-with-ai-prompt 1\n\n\`\`\`\n# /app\n$ pnpm build\nboom\n\`\`\``,
      submit: true,
    });

    const succeeded = await openMenu({ target: { kind: 'command', block: { ...block, exitCode: 0 } } });
    expect(succeeded.has('explain-with-ai')).toBe(true);
  });

  it('blocks re-running while another command runs', async () => {
    const items = await openMenu({ target: { kind: 'command', block }, isAtPrompt: false });
    expect(await firstValueFrom(items.get('rerun-command')!.disabled$!)).toBe(true);
  });

  it('leaves out actions of plugins that are not installed', async () => {
    const items = await openMenu({ target: { kind: 'command', block } }, []);
    expect(items.has('fix-with-ai')).toBe(false);
  });
});
