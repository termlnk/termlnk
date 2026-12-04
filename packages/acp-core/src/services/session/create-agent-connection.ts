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

import type { ILogService } from '@termlnk/core';
import type { AgentConnection, IAgentConnectionParams } from './agent-connection';
import { ACPConnection } from './acp-connection';
import { ClaudeCodeConnection } from './claude-code/claude-code-connection';
import { CodexConnection } from './codex/codex-connection';

export function createAgentConnection(params: IAgentConnectionParams, logService: ILogService): AgentConnection {
  switch (params.descriptor.protocol) {
    case 'acp':
      return new ACPConnection(params, logService);
    case 'claude-code':
      return new ClaudeCodeConnection(params, logService);
    case 'codex-app-server':
      return new CodexConnection(params, logService);
  }
}
