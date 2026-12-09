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

import type { Observable } from 'rxjs';
import { Disposable } from '@termlnk/core';
import { IDialogService } from '@termlnk/ui';
import { BehaviorSubject } from 'rxjs';
import { EXTENSION_PROMPT_DIALOG_NAME } from '../controllers/component-names';

export interface IExtensionPromptItem {
  readonly label: string;
  readonly description?: string;
  readonly detail?: string;
  readonly picked?: boolean;
}

export interface IExtensionQuickPickPrompt {
  readonly kind: 'quickPick';
  readonly title: string;
  readonly placeholder?: string;
  readonly canPickMany: boolean;
  readonly items: ReadonlyArray<IExtensionPromptItem>;
}

export interface IExtensionInputPrompt {
  readonly kind: 'input';
  readonly title: string;
  readonly prompt?: string;
  readonly placeholder?: string;
  readonly value: string;
  readonly password: boolean;
  readonly validate?: (value: string) => string | null | undefined;
}

export type ExtensionPrompt = IExtensionQuickPickPrompt | IExtensionInputPrompt;

export interface IActiveExtensionPrompt {
  readonly id: number;
  readonly prompt: ExtensionPrompt;
  /** Picked item indexes for a quick pick, the entered text for an input box; `undefined` cancels. */
  settle(result: ReadonlyArray<number> | string | undefined): void;
}

const PROMPT_DIALOG_ID = 'extension-ui.prompt.dialog';

/** Shows extension prompts one at a time in a shared dialog. */
export class ExtensionPromptService extends Disposable {
  private readonly _active$ = new BehaviorSubject<IActiveExtensionPrompt | null>(null);
  readonly active$: Observable<IActiveExtensionPrompt | null> = this._active$.asObservable();

  private _queue: Promise<unknown> = Promise.resolve();
  private _sequence = 0;

  constructor(
    @IDialogService private readonly _dialogService: IDialogService
  ) {
    super();
  }

  override dispose(): void {
    this._active$.getValue()?.settle(undefined);
    super.dispose();
    this._active$.complete();
  }

  pick(prompt: IExtensionQuickPickPrompt): Promise<ReadonlyArray<number> | undefined> {
    return this._enqueue(prompt) as Promise<ReadonlyArray<number> | undefined>;
  }

  input(prompt: IExtensionInputPrompt): Promise<string | undefined> {
    return this._enqueue(prompt) as Promise<string | undefined>;
  }

  private _enqueue(prompt: ExtensionPrompt): Promise<ReadonlyArray<number> | string | undefined> {
    const result = this._queue.then(() => this._show(prompt));
    this._queue = result;
    return result;
  }

  private _show(prompt: ExtensionPrompt): Promise<ReadonlyArray<number> | string | undefined> {
    return new Promise((resolve) => {
      let settled = false;
      const settle = (result: ReadonlyArray<number> | string | undefined): void => {
        if (settled) {
          return;
        }
        settled = true;
        this._active$.next(null);
        this._dialogService.close(PROMPT_DIALOG_ID);
        resolve(result);
      };

      this._active$.next({ id: ++this._sequence, prompt, settle });
      this._dialogService.open({
        id: PROMPT_DIALOG_ID,
        width: 480,
        title: { title: prompt.title },
        children: { componentId: EXTENSION_PROMPT_DIALOG_NAME },
        onClose: () => settle(undefined),
      });
    });
  }
}
