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
import type { Observable } from 'rxjs';
import { createIdentifier } from '@termlnk/core';

export interface IPromptSectionRegistration {
  /** Use PROMPT_SECTION constants */
  id: string;
  /** Lower numbers appear first */
  priority: number;
  /** Whether this section can be cached across requests (true for static content) */
  cacheable: boolean;
  getContent: () => string | Promise<string>;
  /** Defaults to true */
  isEnabled?: () => boolean;
}

export interface ISystemPromptService {
  /** Debounced 300ms */
  readonly prompt$: Observable<string>;

  registerSection(section: IPromptSectionRegistration): IDisposable;

  removeSection(id: string): void;

  /** Debounced 300ms */
  rebuild(): void;

  getPrompt(): string;

  getSectionIds(): string[];
}

export const ISystemPromptService = createIdentifier<ISystemPromptService>(
  'agent.system-prompt-service'
);
