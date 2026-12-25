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

import type { UserMessage } from '@earendil-works/pi-ai';
import type { IChatMessage } from '@termlnk/agent';

export type PendingDeliveryMode = 'steer' | 'followUp';

export interface IPendingMessage {
  readonly message: IChatMessage;
  readonly agentMessage: UserMessage;
  readonly mode: PendingDeliveryMode;
}

/** User messages sent while a run is in flight, in order, until the run takes them. */
export class PendingMessageQueue {
  private _items: readonly IPendingMessage[] = [];

  get items(): readonly IPendingMessage[] {
    return this._items;
  }

  enqueue(item: IPendingMessage): void {
    this._items = [...this._items, item];
  }

  remove(messageId: string): boolean {
    const next = this._items.filter((item) => item.message.id !== messageId);
    const removed = next.length < this._items.length;
    this._items = next;
    return removed;
  }

  /** Takes the oldest message of the given mode. */
  take(mode: PendingDeliveryMode): IPendingMessage | undefined {
    const item = this._items.find((candidate) => candidate.mode === mode);
    if (item) {
      this.remove(item.message.id);
    }
    return item;
  }

  takeAll(): readonly IPendingMessage[] {
    const items = this._items;
    this._items = [];
    return items;
  }
}
