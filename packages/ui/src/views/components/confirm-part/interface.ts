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

import type { IConfirmVariant } from '@termlnk/design';
import type { ICustomWrapperProps } from '../custom-wrapper';

/**
 * `title` and `description` may be locale keys. For interpolated strings, resolve with
 * `localeService.t(key, …)` at the caller and pass the result.
 */
export interface IConfirmPartOptions {
  id: string;

  title?: ICustomWrapperProps;
  description?: ICustomWrapperProps;

  cancelText?: string;
  confirmText?: string;

  confirmVariant?: IConfirmVariant;

  /**
   * Set by the service; call sites should leave it unset.
   */
  visible?: boolean;

  /** Invoked when the user clicks confirm. Disposed automatically by `confirm()`. */
  onConfirm?: () => void;

  /** Invoked when the user dismisses (cancel button or esc). */
  onCancel?: () => void;
}
