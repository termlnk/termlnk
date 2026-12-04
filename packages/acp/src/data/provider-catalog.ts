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
 * Claude Code and Codex have no ACP mode, so Termlnk drives their own CLIs
 * directly (the user's copy on PATH, else a managed install of the official
 * package). Every `acp` entry is verified to speak ACP; unverified candidates
 * belong in ACP_PROVIDER_REGISTRY.
 */
export const ACP_PROVIDER_CATALOG: readonly IACPProviderDescriptor[] = [
  {
    id: 'claude-code',
    title: 'Claude Code',
    description: "Anthropic's agentic coding tool",
    protocol: 'claude-code',
    distribution: {
      type: 'npm',
      package: '@anthropic-ai/claude-code',
      version: '2.1.336',
      bin: 'claude',
    },
    // The Agent SDK passes MCP servers over stdin, which older CLIs reject at startup.
    minVersion: '2.1.326',
    loginArgs: ['auth', 'login'],
    installLink: 'https://github.com/anthropics/claude-code',
  },
  {
    id: 'codex',
    title: 'Codex',
    description: "OpenAI's coding agent",
    protocol: 'codex-app-server',
    distribution: {
      type: 'npm',
      package: '@openai/codex',
      version: '0.174.0',
      bin: 'codex',
      args: ['app-server'],
    },
    // The app-server protocol types under acp-core were generated from this version.
    minVersion: '0.172.0',
    loginArgs: ['login'],
    installLink: 'https://github.com/openai/codex',
  },
  {
    id: 'gemini',
    title: 'Gemini CLI',
    description: "Google's official CLI for Gemini",
    protocol: 'acp',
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
    protocol: 'acp',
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
    protocol: 'acp',
    distribution: { type: 'command', command: ['cursor-agent', 'acp'] },
    installLink: 'https://cursor.com/docs/cli/acp',
  },
];
