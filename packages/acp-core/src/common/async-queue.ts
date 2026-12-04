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

/** A push-fed AsyncIterable: values pushed before anyone reads are kept in order. */
export class AsyncQueue<T> implements AsyncIterable<T> {
  private readonly _items: T[] = [];
  private readonly _waiters: Array<(result: IteratorResult<T>) => void> = [];
  private _closed = false;

  push(item: T): void {
    if (this._closed) {
      return;
    }
    const waiter = this._waiters.shift();
    if (waiter) {
      waiter({ value: item, done: false });
    } else {
      this._items.push(item);
    }
  }

  /** Ends iteration once the buffered values are read. */
  close(): void {
    this._closed = true;
    for (const waiter of this._waiters.splice(0)) {
      waiter({ value: undefined, done: true });
    }
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    return {
      next: () => {
        if (this._items.length > 0) {
          return Promise.resolve({ value: this._items.shift() as T, done: false });
        }
        if (this._closed) {
          return Promise.resolve({ value: undefined, done: true });
        }
        return new Promise((resolve) => this._waiters.push(resolve));
      },
    };
  }
}
