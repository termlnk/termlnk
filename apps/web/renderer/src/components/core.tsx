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

import type { IBootThemeConfig, ICoreConfig } from '@termlnk/core';
import type { ITerminalUIConfig } from '@termlnk/terminal-ui';
import { AgentUIPlugin } from '@termlnk/agent-ui';
import { Core, LocaleType, LogLevel, merge } from '@termlnk/core';
import { ExtensionPlugin } from '@termlnk/extension';
import { ExtensionUIPlugin } from '@termlnk/extension-ui';
import { NetworkPlugin } from '@termlnk/network';
import { PortForwardingUIPlugin } from '@termlnk/port-forwarding-ui';
import { RPCPlugin, WEB_BOOT_UI_CONFIG_PATH } from '@termlnk/rpc';
import { RPCClientPlugin } from '@termlnk/rpc-client';
import { SettingsUIPlugin } from '@termlnk/settings-ui';
import { SFTPUIPlugin } from '@termlnk/sftp-ui';
import { SnippetUIPlugin } from '@termlnk/snippet-ui';
import { TerminalPlugin } from '@termlnk/terminal';
import { TerminalUIPlugin } from '@termlnk/terminal-ui';
import { resolveBootTheme, UIPlugin } from '@termlnk/ui';
import { WebRendererPlugin } from '@termlnk/web-renderer';
import { enUS, jaJP, koKR, zhCN, zhTW } from './locales';
import '@termlnk/design/global.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import '@xterm/xterm/css/xterm.css';
import '@termlnk/ui/global.css';
import '@termlnk/terminal-ui/global.css';
import '@termlnk/sftp-ui/global.css';
import '@termlnk/port-forwarding-ui/global.css';
import '@termlnk/settings-ui/global.css';
import '@termlnk/extension-ui/global.css';
import '@termlnk/agent-ui/global.css';
import '@termlnk/web-renderer/global.css';

export interface ICreateTermlnkConfig extends ICoreConfig {
  terminalUIConfig?: ITerminalUIConfig;
}

// Web counterpart of the Electron boot IPC.
async function fetchBootConfig(): Promise<IBootThemeConfig | null> {
  try {
    const resp = await fetch(WEB_BOOT_UI_CONFIG_PATH, {
      method: 'GET',
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    });
    if (!resp.ok) {
      return null;
    }
    return await resp.json() as IBootThemeConfig | null;
  } catch {
    return null;
  }
}

export async function createCore(ref: string | HTMLElement, options?: Partial<ICreateTermlnkConfig>): Promise<Core> {
  const {
    terminalUIConfig,
    ...restOptions
  } = options || {};

  const initialTheme = resolveBootTheme(await fetchBootConfig());

  const defaultOptions: Partial<ICoreConfig> = merge(
    {
      theme: initialTheme,
      logLevel: LogLevel.INFO,
      locale: LocaleType.EN_US,
      locales: { enUS, zhCN, jaJP, koKR, zhTW },
    },
    restOptions
  );
  const core = new Core(defaultOptions);
  core.registerPlugin(RPCPlugin);
  core.registerPlugin(RPCClientPlugin);
  core.registerPlugin(UIPlugin, {
    container: ref,
  });
  core.registerPlugin(NetworkPlugin);
  core.registerPlugin(WebRendererPlugin);
  core.registerPlugin(TerminalPlugin);
  core.registerPlugin(TerminalUIPlugin, terminalUIConfig);
  core.registerPlugin(SFTPUIPlugin);
  core.registerPlugin(PortForwardingUIPlugin);
  core.registerPlugin(SnippetUIPlugin);
  core.registerPlugin(SettingsUIPlugin);
  core.registerPlugin(ExtensionPlugin);
  core.registerPlugin(ExtensionUIPlugin);
  core.registerPlugin(AgentUIPlugin);
  core.start();
  return core;
}
