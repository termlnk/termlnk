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

import type { IXtermTheme } from '@termlnk/themes';
import type { IUseTerminalSessionResult } from '../use-terminal-session';
import { hasMeasurableProgress } from '../../models/terminal-progress.model';
import { TerminalDropOverlay } from './TerminalDropOverlay';
import { TerminalProgressOverlay } from './TerminalProgressOverlay';
import { TerminalSearch } from './TerminalSearch';

interface ITerminalSessionOverlaysProps {
  session: IUseTerminalSessionResult;
  isDragOver: boolean;
  theme?: IXtermTheme;
  /** False while a view-specific panel covers the terminal. */
  showSessionUI?: boolean;
  progressClassName?: string;
}

export function TerminalSessionOverlays({ session, isDragOver, theme, showSessionUI = true, progressClassName }: ITerminalSessionOverlaysProps) {
  const { search, progressState, searchResult, clearSearchDecorations } = session;

  return (
    <>
      {showSessionUI && hasMeasurableProgress(progressState.state) && (
        <TerminalProgressOverlay progress={progressState} className={progressClassName} />
      )}
      {showSessionUI && (
        <TerminalSearch
          isOpen={search.isSearchOpen}
          request={search.searchRequest}
          isActive={search.isSessionActive}
          resultCount={searchResult.resultCount}
          theme={theme}
          onClose={search.closeSearch}
          onSearch={search.handleSearch}
          onClearSearch={clearSearchDecorations}
        />
      )}
      <TerminalDropOverlay visible={isDragOver} />
    </>
  );
}
