// Regenerates the Codex app-server protocol types the Codex adapter uses.
//
//   node scripts/generate-codex-protocol.mjs [path/to/codex]
//
// `codex app-server generate-ts` emits the whole protocol (~800 files); only the
// type closure of ROOTS is kept. Generate from the oldest Codex the adapter
// supports and keep the catalog's `minVersion` for codex in step with it.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOTS = [
  'InitializeParams',
  'InitializeResponse',
  'v2/ThreadStartParams',
  'v2/ThreadStartResponse',
  'v2/ThreadResumeParams',
  'v2/ThreadResumeResponse',
  'v2/ThreadTurnsListParams',
  'v2/ThreadTurnsListResponse',
  'v2/TurnStartParams',
  'v2/TurnStartResponse',
  'v2/TurnInterruptParams',
  'v2/ModelListParams',
  'v2/ModelListResponse',
  'v2/GetAccountParams',
  'v2/GetAccountResponse',
  'v2/ItemStartedNotification',
  'v2/ItemCompletedNotification',
  'v2/AgentMessageDeltaNotification',
  'v2/ReasoningTextDeltaNotification',
  'v2/ReasoningSummaryTextDeltaNotification',
  'v2/CommandExecutionOutputDeltaNotification',
  'v2/TurnPlanUpdatedNotification',
  'v2/TurnCompletedNotification',
  'v2/ThreadNameUpdatedNotification',
  'v2/CommandExecutionRequestApprovalParams',
  'v2/CommandExecutionRequestApprovalResponse',
  'v2/FileChangeRequestApprovalParams',
  'v2/FileChangeRequestApprovalResponse',
  'v2/PermissionsRequestApprovalParams',
  'v2/PermissionsRequestApprovalResponse',
  'v2/ToolRequestUserInputParams',
  'v2/ToolRequestUserInputResponse',
  'v2/McpServerElicitationRequestParams',
  'v2/McpServerElicitationRequestResponse',
];

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(packageRoot, 'src/services/session/codex/protocol');
const codex = process.argv[2] ?? 'codex';

const version = execFileSync(codex, ['--version'], { encoding: 'utf8' }).trim();
const generated = mkdtempSync(join(tmpdir(), 'codex-protocol-'));
try {
  execFileSync(codex, ['app-server', 'generate-ts', '--out', generated], { stdio: 'inherit' });

  const keep = new Set();
  const queue = ROOTS.map((root) => join(generated, `${root}.ts`));
  while (queue.length > 0) {
    const file = queue.pop();
    if (keep.has(file)) {
      continue;
    }
    if (!existsSync(file)) {
      throw new Error(`${relative(generated, file)} is not part of the protocol of ${version}`);
    }
    keep.add(file);
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(/from "(\.{1,2}\/[^"]+)"/g)) {
      queue.push(resolve(dirname(file), `${spec}.ts`));
    }
  }

  rmSync(target, { recursive: true, force: true });
  for (const file of keep) {
    const out = join(target, relative(generated, file));
    mkdirSync(dirname(out), { recursive: true });
    cpSync(file, out);
  }
  writeFileSync(join(target, 'CODEX_VERSION'), `${version}\n`);
  console.log(`Kept ${keep.size} protocol files from ${version}`);
} finally {
  rmSync(generated, { recursive: true, force: true });
}
