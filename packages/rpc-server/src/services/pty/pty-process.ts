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

import type { IDisposable } from '@termlnk/core';
import type { IPty } from 'node-pty';
import type { Observable } from 'rxjs';
import { Buffer } from 'node:buffer';
import { existsSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as process from 'node:process';
import { DisposableCollection, Platform, platform, toDisposable } from '@termlnk/core';
import { resolveTerminalIdentityEnv, TERMINAL_IDENTITY_ENV_KEYS } from '@termlnk/terminal';
import { spawn } from 'node-pty';
import { share, Subject } from 'rxjs';
import { applyEnvOverrides, BASH_INJECTION_DELAY_MS, prepareShellIntegration, restoreEnvOverrides } from './shell-integration';

export interface IPTYSpawnOptions {
  cols?: number;
  rows?: number;
  cwd?: string;
  shell?: string;
  /** Exported as TERMLNK_SESSION_ID. */
  sessionId?: string;
  configPath?: string;
  /** Defaults to the 'termlnk' identity. */
  identityEnv?: Record<string, string>;
  /** When true on Windows, spawn ConPTY with PSEUDOCONSOLE_INHERIT_CURSOR so the initial output does not clear the pre-written scrollback. */
  restored?: boolean;
}

export interface IPTYExitEvent {
  exitCode: number;
  signal?: number;
}

export interface IPTYProcess extends IDisposable {
  readonly pid: number;
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(signal?: string): void;
  pause(): void;
  resume(): void;
  data$: Observable<Buffer>;
  exit$: Observable<IPTYExitEvent>;
}

function stripWrappingQuotes(value: string): string {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1);
  }

  return value;
}

export function getDefaultShell(currentPlatform: Platform = platform, env: NodeJS.ProcessEnv = process.env): string {
  if (currentPlatform === Platform.Windows) {
    return stripWrappingQuotes(env.COMSPEC || 'cmd.exe');
  }

  try {
    const { shell } = os.userInfo();
    if (shell) {
      return shell;
    }
  } catch {
    // userInfo() can throw in sandboxed/container environments
  }

  if (env.SHELL && env.SHELL !== '/bin/false') {
    return env.SHELL;
  }

  if (currentPlatform === Platform.Mac) {
    return '/bin/zsh';
  }

  return '/bin/sh';
}

export function getDefaultShellArgs(shell: string, currentPlatform: Platform = platform): string[] {
  if (currentPlatform === Platform.Windows) {
    const shellName = path.win32.basename(shell).toLowerCase();
    if (shellName === 'cmd.exe' || shellName === 'cmd') {
      return ['/d'];
    }

    return [];
  }

  const shellName = path.basename(shell);

  if (['bash', 'zsh', 'fish', 'ksh', 'dash', 'ash'].includes(shellName)) {
    return ['--login'];
  }

  if (['tcsh', 'csh'].includes(shellName)) {
    return ['-l'];
  }

  if (['nu', 'elvish', 'xonsh'].includes(shellName)) {
    return ['--login'];
  }

  return [];
}

function getDefaultCwd(cwd?: string): string {
  if (cwd && existsSync(cwd)) {
    return cwd;
  }
  return os.homedir();
}

export interface IPTYProcessResult {
  process: IPTYProcess;
  shellPath: string;
}

export function createPTYProcess(options: IPTYSpawnOptions = {}): IPTYProcessResult {
  const disposables = new DisposableCollection();

  const shell = options.shell || getDefaultShell();
  const args = getDefaultShellArgs(shell);
  const cols = Math.max(options.cols ?? 80, 1);
  const rows = Math.max(options.rows ?? 24, 1);
  const cwd = getDefaultCwd(options.cwd);

  // Mutate process.env rather than passing a custom env object (which can cause posix_spawnp failures).
  process.env.COLORTERM = 'truecolor';
  process.env.TERM = 'xterm-256color';

  // Identity markers are cleared first: process.env is shared across spawns, so
  // switching away from an identity that sets extra markers (KITTY_WINDOW_ID,
  // ITERM_SESSION_ID) would otherwise leak them into every later session.
  for (const key of TERMINAL_IDENTITY_ENV_KEYS) {
    delete process.env[key];
  }
  const identityEnv = options.identityEnv ?? resolveTerminalIdentityEnv('termlnk');
  for (const [key, value] of Object.entries(identityEnv)) {
    process.env[key] = value;
  }

  if (platform === Platform.Mac && !process.env.LC_ALL) {
    const locale = process.env.LC_CTYPE || 'en_US.UTF-8';
    process.env.LANG = locale;
    process.env.LC_ALL = locale;
  }

  const shellName = path.basename(shell);
  const siSetup = options.configPath ? prepareShellIntegration(shellName, options.configPath) : null;

  if (siSetup) {
    args.push(...siSetup.extraArgs);
    applyEnvOverrides(siSetup);
  }

  const savedSessionId = process.env.TERMLNK_SESSION_ID;
  if (options.sessionId) {
    process.env.TERMLNK_SESSION_ID = options.sessionId;
  }

  const pty: IPty = spawn(shell, args, {
    name: 'xterm-256color',
    cols,
    rows,
    cwd,
    encoding: null,
    // Windows-only: stops ConPTY issuing a clear+home that wipes the restored scrollback.
    conptyInheritCursor: options.restored === true,
  });

  if (siSetup) {
    restoreEnvOverrides(siSetup);
  }
  if (options.sessionId) {
    if (savedSessionId !== undefined) {
      process.env.TERMLNK_SESSION_ID = savedSessionId;
    } else {
      delete process.env.TERMLNK_SESSION_ID;
    }
  }

  const dataSubject = new Subject<Buffer>();
  const exitSubject = new Subject<IPTYExitEvent>();

  const dataDisposable = pty.onData((data) => {
    // With encoding: null, macOS/Linux return Buffer despite the string type, but Windows ConPTY still returns string.
    dataSubject.next(typeof data === 'string' ? Buffer.from(data) : (data as unknown as Buffer));
  });
  disposables.add(toDisposable(() => dataDisposable.dispose()));

  const exitDisposable = pty.onExit(({ exitCode, signal }) => {
    exitSubject.next({ exitCode, signal });
    exitSubject.complete();
  });
  disposables.add(toDisposable(() => exitDisposable.dispose()));

  disposables.add(toDisposable(() => {
    dataSubject.complete();
  }));

  if (siSetup?.postSpawnInjection) {
    const scriptPath = siSetup.postSpawnInjection;
    setTimeout(() => {
      pty.write(` source "${scriptPath}" 2>/dev/null\r`);
    }, BASH_INJECTION_DELAY_MS);
  }

  const ptyProcess: IPTYProcess = {
    get pid() {
      return pty.pid;
    },

    write(data: string) {
      pty.write(data);
    },

    resize(newCols: number, newRows: number) {
      pty.resize(newCols, newRows);
    },

    kill(signal?: string) {
      pty.kill(signal);
    },

    pause() {
      pty.pause();
    },

    resume() {
      pty.resume();
    },

    data$: dataSubject.asObservable().pipe(share()),
    exit$: exitSubject.asObservable().pipe(share()),

    dispose() {
      disposables.dispose();
    },
  };

  return { process: ptyProcess, shellPath: shell };
}
