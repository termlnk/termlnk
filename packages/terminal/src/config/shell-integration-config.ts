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

/** Persisted under TERMINAL_PLUGIN_CONFIG_KEY / subKey 'shellIntegration'. */

export interface ISSHShellIntegrationConfig {
  /** Auto-inject OSC 633 hooks into remote bash/zsh on SSH session ready. */
  autoInject: boolean;

  /**
   * When shell integration is inactive, `termlnk_terminal_run` falls back to a
   * timeout-based heuristic (write + wait + ANSI-strip) with a null exit code.
   */
  fallbackHeuristic: boolean;
}

export interface IShellIntegrationConfig {
  /**
   * 'disabled': never inject, never attach command tracker. AI tools fall back
   * to the byte-stream drain of `termlnk_terminal_execute` + `termlnk_terminal_get_output`.
   */
  mode: 'auto' | 'disabled';

  ssh: ISSHShellIntegrationConfig;

  /** Per command block, applied inside CommandBlockTracker. */
  maxCommandOutputBytes: number;

  /** Retain raw ANSI output alongside cleaned output; costs roughly 2–3x memory per block. */
  keepRawAnsi: boolean;
}

export const DEFAULT_SHELL_INTEGRATION_CONFIG: IShellIntegrationConfig = {
  mode: 'auto',
  ssh: {
    autoInject: true,
    fallbackHeuristic: true,
  },
  maxCommandOutputBytes: 524288,
  keepRawAnsi: false,
};

export function normalizeShellIntegrationConfig(value: Partial<IShellIntegrationConfig> | null | undefined): IShellIntegrationConfig {
  if (!value) {
    return { ...DEFAULT_SHELL_INTEGRATION_CONFIG, ssh: { ...DEFAULT_SHELL_INTEGRATION_CONFIG.ssh } };
  }
  return {
    mode: value.mode === 'disabled' ? 'disabled' : 'auto',
    ssh: {
      autoInject: typeof value.ssh?.autoInject === 'boolean' ? value.ssh.autoInject : DEFAULT_SHELL_INTEGRATION_CONFIG.ssh.autoInject,
      fallbackHeuristic: typeof value.ssh?.fallbackHeuristic === 'boolean' ? value.ssh.fallbackHeuristic : DEFAULT_SHELL_INTEGRATION_CONFIG.ssh.fallbackHeuristic,
    },
    maxCommandOutputBytes: Number.isFinite(value.maxCommandOutputBytes) && (value.maxCommandOutputBytes ?? 0) > 0
      ? Number(value.maxCommandOutputBytes)
      : DEFAULT_SHELL_INTEGRATION_CONFIG.maxCommandOutputBytes,
    keepRawAnsi: typeof value.keepRawAnsi === 'boolean' ? value.keepRawAnsi : DEFAULT_SHELL_INTEGRATION_CONFIG.keepRawAnsi,
  };
}
