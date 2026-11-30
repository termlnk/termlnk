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

export const ACP_PLUGIN_NAME = 'ACP_PLUGIN';
export const ACP_CORE_PLUGIN_NAME = 'ACP_CORE_PLUGIN';

/** Identity of this ACP client in the `initialize` handshake; versioned independently of the desktop app. */
export const ACP_CLIENT_NAME = 'termlnk';
export const ACP_CLIENT_VERSION = '1.0.0';

/** Session type registered with ITerminalViewRegistry. */
export const ACP_SESSION_TYPE = 'acp';

/** Default timeout for binary --version probes. */
export const DEFAULT_PROBE_TIMEOUT_MS = 3000;

/**
 * Without it, a binary on PATH that does not speak ACP leaves the handshake pending forever.
 * Covers agent startup only; installs have DEFAULT_INSTALL_TIMEOUT_MS.
 */
export const DEFAULT_HANDSHAKE_TIMEOUT_MS = 15000;

/** Upper bound for installing an agent package (npm / uv download + extract). */
export const DEFAULT_INSTALL_TIMEOUT_MS = 10 * 60 * 1000;

/** Grace period before SIGKILL when terminating an agent process tree. */
export const AGENT_TERMINATE_GRACE_MS = 2000;
