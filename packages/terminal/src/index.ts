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

export type { CursorStyle, IEncodingGroup, IEncodingItem, ILocalTerminalConfig, ILocalTerminalShellOption, ITerminalAppearanceConfig, IWindowTransparencyConfig, LocalTerminalShell, TerminalRendererEngine } from './config/config';
export { createMissingShellOption, DEFAULT_CONNECT_HEARTBEAT, DEFAULT_CONNECT_TIMEOUT, DEFAULT_CTRL_OR_META_OPEN_TERMINAL_LINK, DEFAULT_CURSOR_BLINK, DEFAULT_CURSOR_STYLE, DEFAULT_ENCODE, DEFAULT_FONT_FAMILY, DEFAULT_FONT_SIZE, DEFAULT_HOST_ROOT, DEFAULT_LETTER_SPACING, DEFAULT_LOCAL_TERMINAL_SHELL, DEFAULT_PERSISTENCE_SCROLLBACK, DEFAULT_TERM_TYPE, DEFAULT_TERMINAL_RENDERER_ENGINE, DEFAULT_TERMINAL_WORD_SEPARATOR, DEFAULT_WINDOW_TRANSPARENCY_OPACITY, DEFAULT_WINDOWS_LOCAL_TERMINAL_SHELL, ENCODING_GROUPS, PERSISTENCE_SCROLLBACK_MAX, PERSISTENCE_SCROLLBACK_MIN, TERMINAL_FONT_SIZE_MAX, TERMINAL_FONT_SIZE_MIN, TERMINAL_LETTER_SPACING_MAX, TERMINAL_LETTER_SPACING_MIN, WINDOW_TRANSPARENCY_OPACITY_MIN } from './config/config';
export type { ITerminalConnectionConfig } from './config/connection-config';
export type { ITerminalInputConfig, RightClickBehavior, ShiftEnterBehavior } from './config/input-config';
export type { IShellIntegrationConfig, ISSHShellIntegrationConfig } from './config/shell-integration-config';
export { DEFAULT_TERMINAL_CONFIG, normalizeTerminalConfigField } from './config/terminal-config';
export type { ITerminalConfigFields, TerminalConfigField } from './config/terminal-config';
export { resolveTerminalIdentityEnv, resolveXtVersionText, TERMINAL_IDENTITIES, TERMINAL_IDENTITY_ENV_KEYS } from './config/terminal-identity-config';
export type { ITerminalIdentityConfig, TerminalIdentity } from './config/terminal-identity-config';
export type { ITerminalConfig } from './controllers/config.schema';
export { TERMINAL_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
export { getCredentialUsername, getSavedPassword, HOST_CHAIN_MAX_DEPTH, HostType } from './models/host';
export type { HostItem, HostTree, IAlwaysCredential, ICredential, IHost, IHostChangeEvent, IHostGroup, IHostItemBase, IHostSchema, IHostSettings, IIdentityCredential, IKeyCredential, IPasswordCredential, IProxy, IRSACredential } from './models/host';
export type { IIdentity, IIdentityChangeEvent, IPublicIdentity, IPublicSshKey, ISshKey, ISshKeyChangeEvent, SshKeyAlgorithm, SshKeyCipher, SshKeySource } from './models/keychain';
export type { IKnownHost, IKnownHostChangeEvent, IKnownHostMatch, KnownHostVerdict } from './models/known-host';
export { PTYSessionStatus } from './models/pty';
export type { ITerminalCommand } from './models/shell-integration';
export { decodeTerminalOutputFrame, encodeTerminalOutputFrame, isTerminalOutputAckMessage, isTerminalOutputOpenRequest, parseTerminalOutputServerMessage, TERMINAL_OUTPUT_ACK_BATCH_BYTES, TERMINAL_OUTPUT_ACK_INTERVAL_MS, TERMINAL_OUTPUT_CREDIT_BYTES, TERMINAL_OUTPUT_CREDIT_FRAMES, TERMINAL_OUTPUT_ELECTRON_CANCEL_CHANNEL, TERMINAL_OUTPUT_ELECTRON_OPEN_CHANNEL, TERMINAL_OUTPUT_ELECTRON_PORT_CHANNEL, TERMINAL_OUTPUT_FRAME_INTERVAL_MS, TERMINAL_OUTPUT_MAX_FRAME_BYTES, TERMINAL_OUTPUT_WEB_SOCKET_PATH } from './models/terminal-output';
export type { ITerminalOutputAckMessage, ITerminalOutputCloseMessage, ITerminalOutputDataMessage, ITerminalOutputErrorMessage, ITerminalOutputOpenRequest, TerminalOutputClientMessage, TerminalOutputServerMessage, TerminalOutputSourceType } from './models/terminal-output';
export { decodeOsc633CommandLine, parseOsc633 } from './parsers/osc-633-parser';
export type { ICommandEndEvent, ICommandLineEvent, ICommandStartEvent, IOsc633Event, IPromptEndEvent, IPromptStartEvent, IPropertyEvent, Osc633Event, Osc633EventType } from './parsers/osc-633-parser';
export { registerOscNotificationHandlers } from './parsers/osc-notification-parser';
export { formatXtVersionResponse } from './parsers/response-formatter';
export { TERMINAL_PLUGIN_NAME, TerminalPlugin } from './plugin';
export { IPTYSessionService } from './services/pty-session';
export type { IPTYCreateSessionOptions } from './services/pty.service';
export { IPTYService } from './services/pty.service';
export { ITerminalConfigService } from './services/terminal-config.service';
export { TerminalOutputAckBuffer } from './services/terminal-output-ack-buffer';
export { ITerminalOutputTransportService } from './services/terminal-output-transport.service';
export type { ITerminalOutputChunk } from './services/terminal-output-transport.service';
