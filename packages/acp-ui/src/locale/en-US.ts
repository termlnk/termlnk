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

const locale = {
  'acp-ui': {
    'new-session': {
      'local-terminal': 'New Local Terminal',
      agents: 'AI Agent',
      'manage-agents': 'Manage Agents…',
    },
    session: {
      stop: 'Stop',
      connecting: 'Connecting…',
      'message-placeholder': 'Message the agent…',
    },
    launch: {
      'failed-title': 'Could not start {0}',
      'failed-body-title': 'The agent failed to start',
      retry: 'Retry',
      'sign-in': 'Sign In',
      installing: 'Installing the agent…',
      'installing-hint': 'It is downloaded once on first use; the session starts when it finishes.',
    },
    settings: {
      tab: 'Agents',
      'tab-description': 'Coding agents Termlnk can run: Claude Code, Codex, and agents that speak the Agent Client Protocol.',
      providers: 'Providers',
      'no-providers': 'No providers configured.',
      'add-provider': 'Add Provider',
      'search-providers': 'Search providers',
      'no-matches': 'Nothing matches that search.',
      'install-guide': 'Install guide',
      add: 'Add',
      remove: 'Remove',
      install: 'Install',
      update: 'Update',
      'install-over-path': 'Install {0} for Termlnk; it takes precedence over the copy on PATH',
      'foreign-on-path': '{0} on PATH comes from {1}, a different package than this agent uses, so it is ignored',
      'outdated-on-path': '{0} on PATH is version {1}, older than the {2} this agent needs, so it is ignored',
      'model-count': '{0} models',
      status: {
        installed: 'Installed',
        'from-path': 'PATH',
        'update-available': 'Update to {0}',
        installing: 'Installing…',
        'install-failed': 'Install failed',
        'not-found': 'Not found on PATH',
        requires: 'Requires {0}',
        'not-installed': 'Not installed',
        disabled: 'Disabled',
      },
      'search-models': 'Search models',
      discovered: 'Discovered',
      'no-models': 'This agent advertises no models.',
      'not-probed': 'Refresh to ask this agent what it supports.',
      'add-model': 'Add Model',
      'model-id-placeholder': 'e.g. anthropic/claude-opus-5',
      diagnose: 'Diagnose',
      refresh: 'Refresh',
      'updated-at': 'Updated {0}',
      'just-now': 'just now',
      'minutes-ago': '{0}m ago',
      'hours-ago': '{0}h ago',
      'days-ago': '{0}d ago',
    },
  },
};

export default locale;
