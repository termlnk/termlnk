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

// Chat, terminal session backups and MCP OAuth tokens are device-local and never synced.
export const SYNC_RESOURCES = [
  'host',
  'config',
  'ai_provider',
  'mcp_server',
  'skill',
  'snippet',
  'ssh_key',
  'identity',
  'known_host',
  'port_forwarding_rule',
] as const;
export type SyncResourceId = (typeof SYNC_RESOURCES)[number];

// Config keys holding device-specific runtime state.
export const NON_SYNCABLE_CONFIG_KEYS: ReadonlySet<string> = new Set([
  'sync.config',
  'electron.config',
  'electron-main.config',
  'web-server.config',
]);

// Individual `<key>::<subKey>` config fields that are device-specific (e.g. local paths).
export const NON_SYNCABLE_CONFIG_FIELDS: ReadonlySet<string> = new Set([
  'terminal.config::localTerminal',
  'terminal-ui.config::lastLocalCwd',
  'sftp-ui.config::transferHistory',
  // Sync itself goes through this proxy, so a proxy only reachable from another machine would cut this one off.
  'network.config::proxy',
  // The built-in MCP server binds a port on this machine.
  'agent.config::mcp',
  // Each entry points at a clone under this device's config directory.
  'agent.config::skillRepositories',
  // Records that this machine's agent CLI configs were already cleaned up.
  'agent-core.config::legacyAgentHookCleanupDone',
  // Ciphertext is bound to this device's key, so a synced copy would be undecryptable elsewhere.
  'extension.config::secrets',
  'extension.config::devPaths',
]);

export const SYNC_FILE_NAME = 'termlnk-sync.json';
export const SYNC_FILE_FORMAT = 'termlnk-sync';
export const SYNC_FILE_VERSION = 1;

export const LOCAL_CHANGE_DEBOUNCE_MS = 2000;
// Per S3 request; a stalled request would otherwise hold the serialized sync queue forever.
export const REQUEST_TIMEOUT_MS = 30_000;
export const POLL_INTERVAL_MS = 5 * 60 * 1000;
export const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

// Attempts per sync when the conditional PUT loses the race to another device.
export const MAX_WRITE_ATTEMPTS = 3;

// Stamp of rows that already existed when this device first joined a remote. Any real edit
// is stamped later, and ties go to the remote, so the remote wins on join.
export const SEED_TIMESTAMP = 0;
