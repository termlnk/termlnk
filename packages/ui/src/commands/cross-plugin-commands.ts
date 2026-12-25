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

/** Implemented by the AI panel plugin; check `ICommandService.hasCommand` before offering it. */
export const ASK_AI_COMMAND_ID = 'agent-ui.command.ask-ai';

export interface IAskAICommandParams {
  text: string;
  /** Sends right away instead of leaving the text in the input for the user to edit. */
  submit: boolean;
}

/** Implemented by the SFTP plugin; check `ICommandService.hasCommand` before offering it. */
export const REVEAL_IN_SFTP_COMMAND_ID = 'sftp-ui.command.reveal-in-sftp';

export interface IRevealInSFTPCommandParams {
  hostId: string;
  /** Absolute, or starting with `~/`. */
  path: string;
}
