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

import type { ITerminalCommand } from '@termlnk/terminal';
import type { Buffer } from 'node:buffer';
import type { Observable, Subscription } from 'rxjs';
import type { IBlockStartedEvent, INaturalLanguageQueryEvent, IPendingBlockSnapshot, IRawRemoteEnv, IRawRemoteEnvChange } from './command-block-tracker';
import { createIdentifier, Disposable, ILogService } from '@termlnk/core';
import { Subject } from 'rxjs';
import { CommandBlockTracker } from './command-block-tracker';

export interface IAttachSessionOptions {
  /** Override per-command output byte cap. Defaults to 512KB. */
  maxOutputBytes?: number;
  keepRawOutput?: boolean;
}

export interface ICommandBlockService {
  readonly blockFinished$: Observable<ITerminalCommand>;
  readonly blockStarted$: Observable<IBlockStartedEvent>;
  /** Session id, emitted after the session's open blocks were finished. */
  readonly sessionInterrupted$: Observable<string>;
  /** Natural-language queries intercepted by the shell (OSC 633;Q). */
  readonly query$: Observable<INaturalLanguageQueryEvent>;
  /** Subsequent calls for the same sessionId are ignored (the first attach wins). */
  attachSession(
    sessionId: string,
    data$: Observable<Buffer | Uint8Array | string>,
    options?: IAttachSessionOptions
  ): void;
  /** The session lost its shell; open blocks finish with a null exit code and history is kept. */
  interruptSession(sessionId: string): void;
  detachSession(sessionId: string): void;
  getBlocks(sessionId: string): ITerminalCommand[];
  getLastBlock(sessionId: string): ITerminalCommand | null;
  /** Checks finished blocks first, then the in-progress pending block. */
  getBlockById(sessionId: string, blockId: string): ITerminalCommand | null;
  getPendingSnapshot(sessionId: string): IPendingBlockSnapshot | null;
  /** Snapshot of an unfinished block or wrapped run by id, or null. */
  getRunningSnapshot(sessionId: string, blockId: string): IPendingBlockSnapshot | null;
  /**
   * Whether the session's shell has reported a prompt through its hooks with no
   * command open, so a command written now produces its own C/D block.
   */
  isAtPrompt(sessionId: string): boolean;
  /**
   * Track a command the caller is about to write wrapped with an OSC 633;R
   * marker. It finishes on blockFinished$ with id = runId. Requires an
   * attached session.
   */
  beginRun(sessionId: string, runId: string, command: string): void;
  /** Empty string if unknown. */
  getCurrentCwd(sessionId: string): string;
  /** Latest raw OSC 633;P env; empty fields when never reported. */
  getRawEnv(sessionId: string): IRawRemoteEnv;
  readonly envChanged$: Observable<IRawRemoteEnvChange>;
  isAttached(sessionId: string): boolean;
}

export const ICommandBlockService = createIdentifier<ICommandBlockService>('rpc-server.command-block.service');

interface ISessionEntry {
  tracker: CommandBlockTracker;
  dataSub: Subscription;
  blockSub: Subscription;
  startedSub: Subscription;
  querySub: Subscription;
  envSub: Subscription;
}

export class CommandBlockService extends Disposable implements ICommandBlockService {
  private readonly _sessions = new Map<string, ISessionEntry>();

  private readonly _blockFinished$ = new Subject<ITerminalCommand>();
  readonly blockFinished$: Observable<ITerminalCommand> = this._blockFinished$.asObservable();

  private readonly _blockStarted$ = new Subject<IBlockStartedEvent>();
  readonly blockStarted$: Observable<IBlockStartedEvent> = this._blockStarted$.asObservable();

  private readonly _sessionInterrupted$ = new Subject<string>();
  readonly sessionInterrupted$: Observable<string> = this._sessionInterrupted$.asObservable();

  private readonly _query$ = new Subject<INaturalLanguageQueryEvent>();
  readonly query$: Observable<INaturalLanguageQueryEvent> = this._query$.asObservable();

  private readonly _envChanged$ = new Subject<IRawRemoteEnvChange>();
  readonly envChanged$: Observable<IRawRemoteEnvChange> = this._envChanged$.asObservable();

  constructor(
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  attachSession(
    sessionId: string,
    data$: Observable<Buffer | Uint8Array | string>,
    options: IAttachSessionOptions = {}
  ): void {
    if (this._sessions.has(sessionId)) {
      return;
    }

    const tracker = new CommandBlockTracker({
      sessionId,
      maxOutputBytes: options.maxOutputBytes,
      keepRawOutput: options.keepRawOutput,
    });

    const decoder = new TextDecoder('utf-8');

    const dataSub = data$.subscribe({
      next: (data) => {
        try {
          const text = typeof data === 'string'
            ? data
            : decoder.decode(data instanceof Uint8Array ? data : new Uint8Array(data), { stream: true });
          tracker.feed(text);
        } catch (err) {
          this._logService.error('[CommandBlockService]', `decode/feed failed for ${sessionId}:`, err);
        }
      },
      error: (err) => {
        this._logService.error('[CommandBlockService]', `data$ error for ${sessionId}:`, err);
      },
    });

    const blockSub = tracker.blockFinished$.subscribe((block) => {
      this._blockFinished$.next(block);
    });

    const startedSub = tracker.blockStarted$.subscribe((event) => {
      this._blockStarted$.next(event);
    });

    const querySub = tracker.query$.subscribe((event) => {
      this._query$.next(event);
    });

    const envSub = tracker.envChanged$.subscribe((event) => {
      this._envChanged$.next(event);
    });

    this._sessions.set(sessionId, { tracker, dataSub, blockSub, startedSub, querySub, envSub });
  }

  interruptSession(sessionId: string): void {
    const entry = this._sessions.get(sessionId);
    if (entry) {
      entry.tracker.interrupt();
      this._sessionInterrupted$.next(sessionId);
    }
  }

  detachSession(sessionId: string): void {
    const entry = this._sessions.get(sessionId);
    if (!entry) {
      return;
    }
    this.interruptSession(sessionId);
    entry.dataSub.unsubscribe();
    entry.blockSub.unsubscribe();
    entry.startedSub.unsubscribe();
    entry.querySub.unsubscribe();
    entry.envSub.unsubscribe();
    entry.tracker.dispose();
    this._sessions.delete(sessionId);
  }

  getBlocks(sessionId: string): ITerminalCommand[] {
    return this._sessions.get(sessionId)?.tracker.getBlocks() ?? [];
  }

  getLastBlock(sessionId: string): ITerminalCommand | null {
    return this._sessions.get(sessionId)?.tracker.getLastBlock() ?? null;
  }

  getBlockById(sessionId: string, blockId: string): ITerminalCommand | null {
    return this._sessions.get(sessionId)?.tracker.getBlockById(blockId) ?? null;
  }

  getPendingSnapshot(sessionId: string): IPendingBlockSnapshot | null {
    return this._sessions.get(sessionId)?.tracker.snapshotPending() ?? null;
  }

  getRunningSnapshot(sessionId: string, blockId: string): IPendingBlockSnapshot | null {
    return this._sessions.get(sessionId)?.tracker.snapshotRunning(blockId) ?? null;
  }

  isAtPrompt(sessionId: string): boolean {
    return this._sessions.get(sessionId)?.tracker.isAtPrompt() ?? false;
  }

  beginRun(sessionId: string, runId: string, command: string): void {
    const tracker = this._sessions.get(sessionId)?.tracker;
    if (!tracker) {
      throw new Error(`Session "${sessionId}" has no command block tracker attached.`);
    }
    tracker.beginRun(runId, command);
  }

  getCurrentCwd(sessionId: string): string {
    return this._sessions.get(sessionId)?.tracker.currentCwd ?? '';
  }

  getRawEnv(sessionId: string): IRawRemoteEnv {
    const tracker = this._sessions.get(sessionId)?.tracker;
    return tracker?.getRawEnv() ?? { remoteOS: '', remoteShell: '', remoteDistro: '' };
  }

  isAttached(sessionId: string): boolean {
    return this._sessions.has(sessionId);
  }

  override dispose(): void {
    for (const sessionId of Array.from(this._sessions.keys())) {
      this.detachSession(sessionId);
    }
    this._sessions.clear();
    this._blockFinished$.complete();
    this._blockStarted$.complete();
    this._sessionInterrupted$.complete();
    this._query$.complete();
    this._envChanged$.complete();
    super.dispose();
  }
}
