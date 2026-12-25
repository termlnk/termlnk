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

import type { RefObject } from 'react';
import type { TerminalCommandTracker } from '../../services/terminal-context-menu/terminal-command-tracker';
import { useCallback, useEffect, useRef, useState } from 'react';

/** What the lost shell was doing, offered back to the user once a new shell is up. */
export interface ISessionRecovery {
  cwd: string;
  command: string;
}

export interface IUseSessionRecoveryOptions {
  isLost: boolean;
  isReady: boolean;
  commandTrackerRef: RefObject<TerminalCommandTracker | null>;
}

export function useSessionRecovery(options: IUseSessionRecoveryOptions) {
  const { isLost, isReady, commandTrackerRef } = options;
  const [recovery, setRecovery] = useState<ISessionRecovery | null>(null);
  const isRestoringCwdRef = useRef(false);

  useEffect(() => {
    const tracker = commandTrackerRef.current;
    if (!isLost || !tracker) {
      return;
    }
    const next = { cwd: tracker.cwd, command: tracker.runningCommand };
    tracker.endShell();
    isRestoringCwdRef.current = false;
    // Losing the connection again before a prompt appeared must not discard what is still to be restored.
    setRecovery((current) => (next.cwd || next.command ? next : current));
  }, [isLost, commandTrackerRef]);

  const isOffered = isReady && !isLost && recovery !== null;
  useEffect(() => {
    if (!isOffered) {
      return;
    }
    const tracker = commandTrackerRef.current;
    const cwdSub = tracker?.cwd$.subscribe((cwd) => {
      if (cwd) {
        setRecovery((current) => (current?.cwd === cwd ? withoutCwd(current) : current));
      }
    });
    const commandSub = tracker?.commandStarted$.subscribe(() => {
      if (isRestoringCwdRef.current) {
        isRestoringCwdRef.current = false;
        return;
      }
      setRecovery(null);
    });
    return () => {
      cwdSub?.unsubscribe();
      commandSub?.unsubscribe();
    };
  }, [isOffered, commandTrackerRef]);

  const dismiss = useCallback(() => setRecovery(null), []);

  const markCwdRestored = useCallback(() => {
    isRestoringCwdRef.current = true;
    setRecovery((current) => current && withoutCwd(current));
  }, []);

  return { recovery: isOffered ? recovery : null, dismiss, markCwdRestored };
}

function withoutCwd(recovery: ISessionRecovery): ISessionRecovery | null {
  return recovery.command ? { ...recovery, cwd: '' } : null;
}
