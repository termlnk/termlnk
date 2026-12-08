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

export { RPC_SERVER_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
export type { IRPCServerConfig } from './controllers/config.schema';
export { RPC_SERVER_PLUGIN_NAME, RPCServerPlugin } from './plugin';
export { IFileDialogService } from './services/file-transfer/file-dialog.service';
export { FileTransferService } from './services/file-transfer/file-transfer.service';
export { PortForwardingService } from './services/port-forwarding/port-forwarding.service';
export { PTYSessionService } from './services/pty/pty-session.service';
export { ISFTPSessionService, SFTPSessionService } from './services/sftp/sftp-session.service';
export { SSHSessionService } from './services/ssh-session/ssh-session.service';
export { SSHToolService } from './services/ssh-tool.service';
export { ISSHSocketService, SSHSocketService } from './services/ssh/ssh-socket.service';
export { ITerminalOutputStreamService, TerminalOutputStreamService } from './services/terminal-output/terminal-output-stream.service';
export type { ITerminalOutputSink, ITerminalOutputStreamHandle } from './services/terminal-output/terminal-output-stream.service';
export { appRouter } from './trpc/router';
export type { AppRouter } from './trpc/router';
export { mergeRouters, publicProcedure, router } from './trpc/trpc';
export type { IConfigChangeEvent, IConfigEntry } from '@termlnk/database';
export type { AnyRouter } from '@trpc/server';
