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

import type { IACPSessionMode } from '@termlnk/acp';
import type { AskForApproval } from './protocol/v2/AskForApproval';
import type { SandboxPolicy } from './protocol/v2/SandboxPolicy';

interface ICodexModePreset extends IACPSessionMode {
  approvalPolicy: AskForApproval;
  sandbox: Exclude<SandboxPolicy['type'], 'externalSandbox'>;
}

/** The approval / sandbox presets the Codex CLI offers; anything else the user configured shows no current mode. */
export const CODEX_MODES: readonly ICodexModePreset[] = [
  {
    id: 'read-only',
    name: 'Read Only',
    description: 'Reads files; asks before editing or running commands that need more',
    approvalPolicy: 'on-request',
    sandbox: 'readOnly',
  },
  {
    id: 'default',
    name: 'Default',
    description: 'Edits files and runs commands in the workspace; asks before going beyond it',
    approvalPolicy: 'on-request',
    sandbox: 'workspaceWrite',
  },
  {
    id: 'full-access',
    name: 'Full Access',
    description: 'Edits files and runs commands anywhere, with network access, without asking',
    approvalPolicy: 'never',
    sandbox: 'dangerFullAccess',
  },
];

export function findCodexMode(modeId: string): ICodexModePreset | undefined {
  return CODEX_MODES.find((mode) => mode.id === modeId);
}

export function matchCodexMode(approvalPolicy: AskForApproval, sandbox: SandboxPolicy): string | undefined {
  return CODEX_MODES.find((mode) => mode.approvalPolicy === approvalPolicy && mode.sandbox === sandbox.type)?.id;
}

export function toSandboxPolicy(mode: ICodexModePreset): SandboxPolicy {
  switch (mode.sandbox) {
    case 'readOnly':
      return { type: 'readOnly', networkAccess: false };
    case 'workspaceWrite':
      return { type: 'workspaceWrite', writableRoots: [], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false };
    case 'dangerFullAccess':
      return { type: 'dangerFullAccess' };
  }
}

export function toModeList(): IACPSessionMode[] {
  return CODEX_MODES.map(({ id, name, description }) => ({ id, name, description }));
}
