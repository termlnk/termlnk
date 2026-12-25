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
import type { IRPCServerConfig } from './controllers/config.schema';
import { ITerminalSessionEnvService, ITerminalSuggestService } from '@termlnk/agent';
import { DependentOn, IConfigService, Inject, Injector, IUIConfigService, LocaleService, LocaleType, merge, mergeOverrideWithDependencies, Plugin, registerDependencies, touchDependencies } from '@termlnk/core';
import { DatabasePlugin } from '@termlnk/database';
import { INetworkConfigService } from '@termlnk/network';
import { IFileTransferService, INotifyService, IPortForwardingService, ISSHSessionService, ISSHToolService, ITerminalSessionNotifyService } from '@termlnk/rpc';
import { ISnippetService } from '@termlnk/snippet';
import { IPTYSessionService, ITerminalConfigService } from '@termlnk/terminal';
import { defaultPluginConfig, RPC_SERVER_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
import { McpToolsController } from './controllers/mcp-tools.controller';
import { TerminalSessionHookController } from './controllers/terminal-session-hook.controller';
import { TerminalSessionPromptController } from './controllers/terminal-session-prompt.controller';
import enUS from './locale/en-US';
import jaJP from './locale/ja-JP';
import koKR from './locale/ko-KR';
import zhCN from './locale/zh-CN';
import zhTW from './locale/zh-TW';
import { IFileDialogService, NoopFileDialogService } from './services/file-transfer/file-dialog.service';
import { FileTransferService } from './services/file-transfer/file-transfer.service';
import { ISshKeygenService, SshKeygenService } from './services/keychain/ssh-keygen.service';
import { NetworkConfigService } from './services/network-config/network-config.service';
import { NotifyService } from './services/notify/notify.service';
import { PortForwardingService } from './services/port-forwarding/port-forwarding.service';
import { PTYSessionService } from './services/pty/pty-session.service';
import { ISFTPSessionService, SFTPSessionService } from './services/sftp/sftp-session.service';
import { CommandBlockService, ICommandBlockService } from './services/shell-integration/command-block.service';
import { TerminalSessionEnvService } from './services/shell-integration/terminal-session-env.service';
import { SnippetService } from './services/snippet/snippet.service';
import { SSHSessionService } from './services/ssh-session/ssh-session.service';
import { SSHToolService } from './services/ssh-tool.service';
import { ISSHHostChainService, SSHHostChainService } from './services/ssh/ssh-host-chain.service';
import { ISSHSocketService, SSHSocketService } from './services/ssh/ssh-socket.service';
import { TerminalConfigService } from './services/terminal-config/terminal-config.service';
import { ITerminalOutputStreamService, TerminalOutputStreamService } from './services/terminal-output/terminal-output-stream.service';
import { TerminalSessionNotifyService } from './services/terminal-session-notify.service';
import { TerminalSuggestService } from './services/terminal-suggest/terminal-suggest.service';
import { UIConfigService } from './services/ui-config/ui-config.service';

export const RPC_SERVER_PLUGIN_NAME = 'RPC_SERVER_PLUGIN';

@DependentOn(DatabasePlugin)
export class RPCServerPlugin extends Plugin {
  static override pluginName = RPC_SERVER_PLUGIN_NAME;

  constructor(
    private readonly _config: IRPCServerConfig = defaultPluginConfig,
    @Inject(Injector) protected override _injector: Injector,
    @IConfigService private readonly _configService: IConfigService
  ) {
    super();

    const config = merge(
      {},
      defaultPluginConfig,
      this._config
    );
    this._configService.setConfig(RPC_SERVER_PLUGIN_CONFIG_KEY, config);
  }

  override onStarting() {
    this._injector.get(LocaleService).load({
      [LocaleType.EN_US]: enUS,
      [LocaleType.ZH_CN]: zhCN,
      [LocaleType.JA_JP]: jaJP,
      [LocaleType.KO_KR]: koKR,
      [LocaleType.ZH_TW]: zhTW,
    });
    this._initDependencies();
  }

  private _initDependencies() {
    const dependencies: Dependency[] = [
      [IUIConfigService, { useClass: UIConfigService }],
      [INetworkConfigService, { useClass: NetworkConfigService }],
      [IFileDialogService, { useClass: NoopFileDialogService }],
      [IFileTransferService, { useClass: FileTransferService }],
      [INotifyService, { useClass: NotifyService }],
      [ISSHSocketService, { useClass: SSHSocketService }],
      [ISSHHostChainService, { useClass: SSHHostChainService }],
      [ISSHSessionService, { useClass: SSHSessionService }],
      [ISFTPSessionService, { useClass: SFTPSessionService }],
      [ITerminalSessionNotifyService, { useClass: TerminalSessionNotifyService }],
      [ISSHToolService, { useClass: SSHToolService }],
      [ISshKeygenService, { useClass: SshKeygenService }],
      [IPortForwardingService, { useClass: PortForwardingService }],
      [ICommandBlockService, { useClass: CommandBlockService }],
      [ITerminalSessionEnvService, { useClass: TerminalSessionEnvService }],
      [ITerminalConfigService, { useClass: TerminalConfigService }],
      [IPTYSessionService, { useClass: PTYSessionService }],
      [ITerminalOutputStreamService, { useClass: TerminalOutputStreamService }],
      [ITerminalSuggestService, { useClass: TerminalSuggestService }],
      [ISnippetService, { useClass: SnippetService }],
      [McpToolsController],
      [TerminalSessionPromptController],
      [TerminalSessionHookController],
    ];
    registerDependencies(this._injector, mergeOverrideWithDependencies(dependencies, this._config?.override));
  }

  override onReady(): void {
    touchDependencies(this._injector, [
      [McpToolsController],
      [TerminalSessionPromptController],
      [TerminalSessionHookController],
      // Touched eagerly so its constructor wires up the OSC 633;Q and
      // blockFinished$ subscriptions before any session is created.
      [ITerminalSuggestService],
    ]);

    this._followPersistedLocale();
  }

  private _followPersistedLocale(): void {
    const localeService = this._injector.get(LocaleService);
    this.disposeWithMe(
      this._injector.get(IUIConfigService).watch('locale').subscribe((locale) => {
        if (locale) {
          localeService.setLocale(locale);
        }
      })
    );
  }
}
