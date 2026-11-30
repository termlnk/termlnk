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

import type { IACPProviderDescriptor } from '../models/acp-provider';

/**
 * Providers offered out of the box. Product names must not be localized.
 *
 * Every entry is verified to speak ACP. `claude` and `codex` have no ACP flag, so both go through
 * the agentclientprotocol bridge packages. Unverified candidates belong in ACP_PROVIDER_REGISTRY.
 */
export const ACP_PROVIDER_CATALOG: readonly IACPProviderDescriptor[] = [
  {
    id: 'claude-code',
    title: 'Claude Code',
    description: 'Anthropic Claude Code via the ACP bridge',
    distribution: {
      type: 'npm',
      package: '@agentclientprotocol/claude-agent-acp',
      version: '0.113.0',
      bin: 'claude-agent-acp',
    },
    installLink: 'https://github.com/agentclientprotocol/claude-agent-acp',
  },
  {
    id: 'codex',
    title: 'Codex',
    description: 'OpenAI Codex via the ACP bridge',
    distribution: {
      type: 'npm',
      package: '@agentclientprotocol/codex-acp',
      version: '2.12.1',
      bin: 'codex-acp',
    },
    installLink: 'https://github.com/agentclientprotocol/codex-acp',
  },
  {
    id: 'gemini',
    title: 'Gemini CLI',
    description: "Google's official CLI for Gemini",
    distribution: {
      type: 'npm',
      package: '@google/gemini-cli',
      version: '0.71.1',
      bin: 'gemini',
      args: ['--acp'],
    },
    installLink: 'https://geminicli.com',
  },
  {
    id: 'kimi',
    title: 'Kimi Code CLI',
    description: "Moonshot AI's open-source terminal coding agent",
    distribution: {
      type: 'npm',
      package: '@moonshot-ai/kimi-code',
      version: '2.8.1',
      bin: 'kimi',
      args: ['acp'],
    },
    installLink: 'https://github.com/MoonshotAI/kimi-code',
  },
  {
    id: 'cursor',
    title: 'Cursor',
    description: "Cursor's coding agent",
    distribution: { type: 'command', command: ['cursor-agent', 'acp'] },
    installLink: 'https://cursor.com/docs/cli/acp',
  },
];
