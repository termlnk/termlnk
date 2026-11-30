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

import { createIdentifier } from '@termlnk/core';

/**
 * Exchanges files with the browser host instead of the server filesystem. Only
 * bound by `@termlnk/web-renderer`; its presence switches SFTPPage to
 * single-pane mode.
 *
 * Transfers use whole-file sftp.writeFile / sftp.readFile payloads. Progress is
 * not reported via `transferProgress$`: that stream is server-driven and cannot
 * see the browser-side leg.
 */
export interface IBrowserFileTransferService {
  /** Resolves with the uploaded file names; empty if the picker was cancelled. */
  uploadFromBrowser(sessionId: string, remoteDirPath: string): Promise<string[]>;

  /** Resolves once the browser has been handed the Blob URL; the download itself continues asynchronously. */
  downloadToBrowser(sessionId: string, remotePath: string, suggestedFileName: string): Promise<void>;
}

export const IBrowserFileTransferService = createIdentifier<IBrowserFileTransferService>(
  'sftp-ui.browser-file-transfer.service'
);
