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
 * Third-party ACP agents the user can add from settings. Not launchable until
 * added — ACP_PROVIDER_CATALOG holds what ships enabled.
 *
 * Synced from the ACP registry (https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json):
 * npx / uvx entries become npm / uv distributions with the upstream pin, other
 * entries are commands the user installs. Product names, descriptions and
 * pinned versions are upstream data and must not be localized or "tidied".
 * Versions are pinned so an install never upgrades under the user.
 */
export const ACP_PROVIDER_REGISTRY: readonly IACPProviderDescriptor[] = [
  {
    id: 'agoragentic-acp',
    title: 'Agoragentic',
    description: 'Agent marketplace with 174+ AI capabilities. Browse, invoke, and pay for agent services settled in USDC on Base L2.',
    distribution: {
      type: 'npm',
      package: 'agoragentic-mcp',
      version: '1.3.6',
      bin: 'agoragentic-mcp',
      args: ['--acp'],
    },
    iconId: 'agoragentic-acp',
    installLink: 'https://agoragentic.com',
  },
  {
    id: 'amp-acp',
    title: 'Amp',
    description: 'ACP wrapper for Amp - the frontier coding agent',
    distribution: { type: 'command', command: ['amp-acp'] },
    iconId: 'amp-acp',
    installLink: 'https://github.com/tao12345666333/amp-acp',
  },
  {
    id: 'auggie',
    title: 'Auggie CLI',
    description: "Augment Code's powerful software agent, backed by industry-leading context engine",
    distribution: {
      type: 'npm',
      package: '@augmentcode/auggie',
      version: '0.37.0',
      bin: 'auggie',
      args: ['--acp'],
    },
    env: { AUGMENT_DISABLE_AUTO_UPDATE: '1' },
    iconId: 'auggie',
    installLink: 'https://www.augmentcode.com/',
  },
  {
    id: 'autohand',
    title: 'Autohand Code',
    description: 'Autohand Code CLI with native ACP support',
    distribution: {
      type: 'npm',
      package: '@autohandai/autohand-acp',
      version: '0.2.1',
      bin: 'autohand-acp',
    },
    iconId: 'autohand',
    installLink: 'https://www.autohand.ai/cli/',
  },
  {
    id: 'cline',
    title: 'Cline',
    description: 'Autonomous coding agent CLI - capable of creating/editing files, running commands, using the browser, and more',
    distribution: {
      type: 'npm',
      package: 'cline',
      version: '3.0.76',
      bin: 'cline',
      args: ['--acp'],
    },
    iconId: 'cline',
    installLink: 'https://cline.bot/cli',
  },
  {
    id: 'codebuddy-code',
    title: 'Codebuddy Code',
    description: "Tencent Cloud's official intelligent coding tool",
    distribution: {
      type: 'npm',
      package: '@tencent-ai/codebuddy-code',
      version: '2.187.0',
      bin: 'codebuddy',
      args: ['--acp'],
    },
    iconId: 'codebuddy-code',
    installLink: 'https://www.codebuddy.cn/cli/',
  },
  {
    id: 'codewhale',
    title: 'CodeWhale',
    description: 'Terminal coding agent for DeepSeek V4 and open models',
    distribution: { type: 'command', command: ['codewhale', 'serve', '--acp'] },
    iconId: 'codewhale',
    installLink: 'https://codewhale.net/',
  },
  {
    id: 'cortex-code',
    title: 'Cortex Code',
    description: "Snowflake's Cortex Code coding agent",
    distribution: { type: 'command', command: ['cortex', 'acp', 'serve'] },
    iconId: 'cortex-code',
    installLink: 'https://docs.snowflake.com/en/user-guide/cortex-code/cortex-code-cli',
  },
  {
    id: 'corust-agent',
    title: 'Corust Agent',
    description: 'Co-building with a seasoned Rust partner.',
    distribution: { type: 'command', command: ['corust-agent-acp'] },
    iconId: 'corust-agent',
    installLink: 'https://github.com/Corust-ai/corust-agent-release/releases',
  },
  {
    id: 'crow-cli',
    title: 'crow-cli',
    description: 'Minimal ACP Native Coding Agent',
    distribution: { type: 'command', command: ['crow-cli', 'acp'] },
    iconId: 'crow-cli',
    installLink: 'https://crow-ai.dev/',
  },
  {
    id: 'deepagents',
    title: 'DeepAgents',
    description: 'Batteries-included AI coding and general purpose agent powered by LangChain.',
    distribution: {
      type: 'npm',
      package: 'deepagents-acp',
      version: '0.1.20',
      bin: 'deepagents-acp',
    },
    iconId: 'deepagents',
    installLink: 'https://docs.langchain.com/oss/javascript/deepagents/overview',
  },
  {
    id: 'devin',
    title: 'Devin',
    description: 'Devin CLI coding agent by Cognition',
    distribution: { type: 'command', command: ['devin', 'acp'] },
    installLink: 'https://cli.devin.ai/docs',
  },
  {
    id: 'dimcode',
    title: 'DimCode',
    description: 'A coding agent that puts leading models at your command.',
    distribution: {
      type: 'npm',
      package: 'dimcode',
      version: '0.5.35',
      bin: 'dim',
      args: ['acp'],
    },
    iconId: 'dimcode',
    installLink: 'https://dimcode.dev/docs/acp.html',
  },
  {
    id: 'dirac',
    title: 'Dirac',
    description: 'Reduces API costs by more than 50%, produces better and faster work. Uses Hash anchored parallel edits, AST manipulation and a whole lot of neat optimizations. Fully Open Source.',
    distribution: {
      type: 'npm',
      package: 'dirac-cli',
      version: '0.6.3',
      bin: 'dirac',
      args: ['--acp'],
    },
    iconId: 'dirac',
    installLink: 'https://dirac.run',
  },
  {
    id: 'factory-droid',
    title: 'Factory Droid',
    description: 'Factory Droid - AI coding agent powered by Factory AI',
    distribution: {
      type: 'npm',
      package: 'droid',
      version: '1.23.0',
      bin: 'droid',
      args: ['exec', '--output-format', 'acp-daemon'],
    },
    env: { DROID_DISABLE_AUTO_UPDATE: 'true', FACTORY_DROID_AUTO_UPDATE_ENABLED: 'false' },
    iconId: 'factory-droid',
    installLink: 'https://factory.ai/product/cli',
  },
  {
    id: 'fast-agent',
    title: 'fast-agent',
    description: 'Code and build agents with comprehensive multi-provider support',
    distribution: {
      type: 'uv',
      package: 'fast-agent-acp',
      version: '0.10.66',
      bin: 'fast-agent-acp',
      args: ['-x'],
    },
    env: { FAST_AGENT_MODEL: 'codexplan' },
    iconId: 'fast-agent',
    installLink: 'https://fast-agent.ai/acp/',
  },
  {
    id: 'glm-acp-agent',
    title: 'GLM Agent',
    description: "ACP agent powered by Zhipu AI's GLM Coding Plan models (glm-5.1, glm-5-turbo, glm-4.7, glm-4.5-air). Supports streaming, tool calls, mid-session model switching, image input via Z.AI Coding Plan Vision MCP, and session load/fork/resume with on-disk persistence.",
    distribution: {
      type: 'npm',
      package: 'glm-acp-agent',
      version: '1.19.0',
      bin: 'glm-acp-agent',
    },
    iconId: 'glm-acp-agent',
    installLink: 'https://github.com/stefandevo/glm-acp-agent',
  },
  {
    id: 'goose',
    title: 'goose',
    description: 'A local, extensible, open source AI agent that automates engineering tasks',
    distribution: { type: 'command', command: ['goose', 'acp'] },
    iconId: 'goose',
    installLink: 'https://block.github.io/goose/',
  },
  {
    id: 'grok',
    title: 'Grok Build',
    description: "xAI's coding agent and CLI",
    distribution: {
      type: 'npm',
      package: '@xai-official/grok',
      version: '1.0.94',
      bin: 'grok',
      args: ['agent', 'stdio'],
    },
    iconId: 'grok',
    installLink: 'https://docs.x.ai/build/overview',
  },
  {
    id: 'hermes',
    title: 'Hermes',
    description: 'Nous Research self-improving AI agent',
    distribution: { type: 'command', command: ['hermes', 'acp'] },
    installLink: 'https://hermes-agent.nousresearch.com/docs/user-guide/features/acp',
  },
  {
    id: 'junie',
    title: 'Junie',
    description: 'AI Coding Agent by JetBrains',
    distribution: { type: 'command', command: ['junie', '--acp', 'true'] },
    iconId: 'junie',
    installLink: 'https://junie.jetbrains.com/docs/junie-cli-acp.html',
  },
  {
    id: 'kilo',
    title: 'Kilo',
    description: 'The open source coding agent',
    distribution: {
      type: 'npm',
      package: '@kilocode/cli',
      version: '7.8.32',
      bin: 'kilo',
      args: ['acp'],
    },
    iconId: 'kilo',
    installLink: 'https://kilo.ai/docs/code-with-ai/platforms/cli',
  },
  {
    id: 'kiro',
    title: 'Kiro CLI',
    description: 'The Kiro coding agent',
    distribution: { type: 'command', command: ['kiro-cli', 'acp'] },
    installLink: 'https://kiro.dev/docs/cli/acp/',
  },
  {
    id: 'minion-code',
    title: 'Minion Code',
    description: 'An enhanced AI code assistant built on the Minion framework with rich development tools',
    distribution: {
      type: 'uv',
      package: 'minion-code',
      version: '0.1.44',
      bin: 'minion-code',
      args: ['acp'],
    },
    iconId: 'minion-code',
    installLink: 'https://github.com/femto/minion-code',
  },
  {
    id: 'mistral-vibe',
    title: 'Mistral Vibe',
    description: "Mistral's open-source coding assistant",
    distribution: { type: 'command', command: ['vibe-acp'] },
    iconId: 'mistral-vibe',
    installLink: 'https://github.com/mistralai/mistral-vibe',
  },
  {
    id: 'nova',
    title: 'Nova',
    description: 'Nova by Compass AI - a fully-fledged software engineer at your command',
    distribution: {
      type: 'npm',
      package: '@compass-ai/nova',
      version: '1.1.69',
      bin: 'nova',
      args: ['acp'],
    },
    iconId: 'nova',
    installLink: 'https://www.compassap.ai/portfolio/nova.html',
  },
  {
    id: 'poolside',
    title: 'Poolside',
    description: "Poolside's coding agent",
    distribution: { type: 'command', command: ['pool', 'acp'] },
    iconId: 'poolside',
    installLink: 'https://docs.poolside.ai/cli/pool',
  },
  {
    id: 'qoder',
    title: 'Qoder CLI',
    description: 'AI coding assistant with agentic capabilities',
    distribution: {
      type: 'npm',
      package: '@qoder-ai/qodercli',
      version: '1.1.101',
      bin: 'qodercli',
      args: ['--acp'],
    },
    iconId: 'qoder',
    installLink: 'https://qoder.com',
  },
  {
    id: 'qwen-code',
    title: 'Qwen Code',
    description: "Alibaba's Qwen coding assistant",
    distribution: {
      type: 'npm',
      package: '@qwen-code/qwen-code',
      version: '0.29.1',
      bin: 'qwen',
      args: ['--acp', '--experimental-skills'],
    },
    iconId: 'qwen-code',
    installLink: 'https://qwenlm.github.io/qwen-code-docs/en/users/overview',
  },
  {
    id: 'sigit',
    title: 'siGit Code',
    description: 'Local-first coding agent. Runs entirely on your machine with optional on-device LLM inference via Onde.',
    distribution: {
      type: 'npm',
      package: '@smbcloud/sigit',
      version: '1.7.11',
      bin: 'sigit',
    },
    iconId: 'sigit',
    installLink: 'https://github.com/getsigit/sigit',
  },
  {
    id: 'stakpak',
    title: 'Stakpak',
    description: 'Open-source DevOps agent in Rust with enterprise-grade security',
    distribution: { type: 'command', command: ['stakpak', 'acp'] },
    iconId: 'stakpak',
    installLink: 'https://stakpak.dev/',
  },
  {
    id: 'traecli',
    title: 'TRAE CLI',
    description: "ByteDance's official TRAE coding agent with native ACP support",
    distribution: { type: 'command', command: ['traecli', 'acp', 'serve'] },
    iconId: 'traecli',
    installLink: 'https://docs.trae.cn/cli_get-started-with-trae-cli',
  },
  {
    id: 'vtcode',
    title: 'VT Code',
    description: 'An open-source coding agent with LLM-native code understanding and robust shell safety. Supports multiple LLM providers with automatic failover and efficient context management.',
    distribution: { type: 'command', command: ['vtcode', 'acp'] },
    env: { VT_ACP_ENABLED: '1', VT_ACP_ZED_ENABLED: '1' },
    iconId: 'vtcode',
    installLink: 'https://github.com/vinhnx/VTCode/blob/main/docs/guides/zed-acp.md',
  },
];
