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

/**
 * terminfo has no graphics capabilities, so CLIs detect inline-image support by
 * sniffing env vars (TERM_PROGRAM, KITTY_WINDOW_ID, ITERM_SESSION_ID, ...);
 * announcing a graphics-capable identity is what lets them emit images.
 * Persisted under TERMINAL_PLUGIN_CONFIG_KEY / subKey 'identity'.
 */

export type TerminalIdentity = 'termlnk' | 'ghostty' | 'kitty' | 'iterm2';

export interface ITerminalIdentityConfig {
  /**
   * - 'termlnk': most CLIs then assume no inline-image support.
   * - 'ghostty' / 'kitty': CLIs pick the Kitty graphics protocol.
   * - 'iterm2': CLIs pick the iTerm2 inline image protocol.
   */
  identity: TerminalIdentity;
}

export const TERMINAL_IDENTITIES: readonly TerminalIdentity[] = ['termlnk', 'ghostty', 'kitty', 'iterm2'];

export const DEFAULT_TERMINAL_IDENTITY_CONFIG: ITerminalIdentityConfig = {
  identity: 'termlnk',
};

/** Impersonated versions only need to parse as plausible; no consumer compares them against real releases. */
const IMPERSONATED_VERSIONS: Record<Exclude<TerminalIdentity, 'termlnk'>, string> = {
  ghostty: '1.2.0',
  kitty: '0.42.0',
  iterm2: '3.5.0',
};

/** Detectors only test for presence; a stable value keeps PTY environments reproducible. */
const ITERM_SESSION_ID = 'w0t0p0:5C8A1F2E-3B4D-4E5F-8A9B-0C1D2E3F4A5B';

export function normalizeTerminalIdentityConfig(
  value: Partial<ITerminalIdentityConfig> | null | undefined
): ITerminalIdentityConfig {
  if (!value) {
    return { ...DEFAULT_TERMINAL_IDENTITY_CONFIG };
  }

  const identity = value.identity;
  if (typeof identity !== 'string' || !TERMINAL_IDENTITIES.includes(identity as TerminalIdentity)) {
    return { ...DEFAULT_TERMINAL_IDENTITY_CONFIG };
  }

  return { identity: identity as TerminalIdentity };
}

/**
 * Never returns TERM: overriding it (e.g. 'xterm-kitty') breaks remote sessions
 * whose terminfo lacks that entry. Values are restricted to [A-Za-z0-9._:-] so
 * they stay safe in the single-quoted `export` lines of the SSH bootstrap script.
 */
export function resolveTerminalIdentityEnv(identity: TerminalIdentity, appVersion: string): Record<string, string> {
  switch (identity) {
    case 'ghostty':
      return { TERM_PROGRAM: 'ghostty', TERM_PROGRAM_VERSION: IMPERSONATED_VERSIONS.ghostty };
    case 'kitty':
      return { TERM_PROGRAM: 'kitty', TERM_PROGRAM_VERSION: IMPERSONATED_VERSIONS.kitty, KITTY_WINDOW_ID: '1' };
    case 'iterm2':
      return { TERM_PROGRAM: 'iTerm.app', TERM_PROGRAM_VERSION: IMPERSONATED_VERSIONS.iterm2, ITERM_SESSION_ID };
    case 'termlnk':
    default:
      return { TERM_PROGRAM: 'termlnk', TERM_PROGRAM_VERSION: appVersion };
  }
}

/**
 * XTVERSION text, in the format each real terminal answers with, so in-band detection
 * (which also works over SSH where env vars are dropped) agrees with the announced identity.
 */
export function resolveXtVersionText(identity: TerminalIdentity, appVersion: string): string {
  switch (identity) {
    case 'ghostty':
      return `ghostty ${IMPERSONATED_VERSIONS.ghostty}`;
    case 'kitty':
      return `kitty(${IMPERSONATED_VERSIONS.kitty})`;
    case 'iterm2':
      return `iTerm2 ${IMPERSONATED_VERSIONS.iterm2}`;
    case 'termlnk':
    default:
      return `Termlnk(${appVersion})`;
  }
}

/**
 * Callers that mutate `process.env` in place must clear all of these first, or
 * switching identities leaves markers like KITTY_WINDOW_ID behind.
 */
export const TERMINAL_IDENTITY_ENV_KEYS: readonly string[] = [
  'TERM_PROGRAM',
  'TERM_PROGRAM_VERSION',
  'KITTY_WINDOW_ID',
  'ITERM_SESSION_ID',
];
