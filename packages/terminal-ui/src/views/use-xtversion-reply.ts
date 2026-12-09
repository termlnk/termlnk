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

import type { Terminal } from '@xterm/xterm';
import type { RefObject } from 'react';
import { ILogService, IUpdaterService } from '@termlnk/core';
import { useDependency } from '@termlnk/design';
import { formatXtVersionResponse, ITerminalConfigService, resolveXtVersionText } from '@termlnk/terminal';
import { useEffect, useRef } from 'react';
import { combineLatest, from } from 'rxjs';

export interface IUseXtVersionReplyOptions {
  xtermRef: RefObject<Terminal | null>;
  enabled: boolean;
  writeInput: (data: string) => void;
}

/** Answers XTVERSION (CSI > q) with the configured terminal identity. */
export function useXtVersionReply(options: IUseXtVersionReplyOptions) {
  const { xtermRef, enabled, writeInput } = options;
  const terminalConfigService = useDependency(ITerminalConfigService);
  const updaterService = useDependency(IUpdaterService);
  const logService = useDependency(ILogService);
  const versionTextRef = useRef<string | null>(null);

  useEffect(() => {
    const sub = combineLatest([
      terminalConfigService.watch('identity'),
      from(updaterService.getCurrentVersion()),
    ]).subscribe({
      next: ([{ identity }, appVersion]) => {
        versionTextRef.current = resolveXtVersionText(identity, appVersion);
      },
      error: (err) => logService.warn('[XtVersionReply]', 'Failed to resolve XTVERSION text:', err),
    });
    return () => sub.unsubscribe();
  }, [terminalConfigService, updaterService, logService]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const term = xtermRef.current;
    if (!term) {
      return;
    }

    const disposable = term.parser.registerCsiHandler({ prefix: '>', final: 'q' }, (params) => {
      const param = typeof params[0] === 'number' ? params[0] : 0;
      const versionText = versionTextRef.current;
      if (param !== 0 || versionText === null) {
        return false;
      }
      writeInput(formatXtVersionResponse(versionText));
      return true;
    });

    return () => disposable.dispose();
  }, [enabled, xtermRef, writeInput]);
}
