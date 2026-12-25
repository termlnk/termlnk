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

import type { ReactNode } from 'react';

export interface IExplorerEmptyProps {
  icon: ReactNode;
  text: string;
}

export function ExplorerEmpty({ icon, text }: IExplorerEmptyProps) {
  return (
    <div
      className="
        tm:flex tm:flex-1 tm:flex-col tm:items-center tm:justify-center tm:gap-2 tm:p-6 tm:text-center tm:text-fg-subtle
      "
    >
      {icon}
      <span className="tm:text-small">{text}</span>
    </div>
  );
}
