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

import type { OperatorFunction } from 'rxjs';
import type { IDisposable } from '../common/di';
import { BehaviorSubject, debounceTime, map, Observable, ReplaySubject, take, tap } from 'rxjs';

type CallbackFn<T extends readonly unknown[]> = (cb: (...args: T) => void) => IDisposable;

/**
 * The callback's `this` context is lost when it is called, so bind it first.
 */
export function fromCallback<T extends readonly unknown[]>(callback: CallbackFn<T>): Observable<T> {
  return new Observable((subscriber) => {
    const disposable: IDisposable | undefined = callback((...args: T) => subscriber.next(args));
    return () => disposable?.dispose();
  });
}

/**
 * Completes the stream once a condition is met, emitting the matching value.
 */
export function takeAfter<T>(callback: (value: T) => boolean) {
  return function completeAfter(source: Observable<T>) {
    return new Observable<T>((subscriber) => {
      // Returning the source subscription as teardown unsubscribes the source on
      // downstream unsubscribe, complete and error; RxJS runs it immediately if
      // the subscriber is already closed (e.g. a synchronous source matched).
      return source.subscribe({
        next: (v) => {
          subscriber.next(v);
          if (callback(v)) {
            subscriber.complete();
          }
        },
        complete: () => subscriber.complete(),
        error: (error) => subscriber.error(error),
      });
    });
  };
}

export function bufferDebounceTime<T>(time: number = 0): OperatorFunction<T, T[]> {
  return (source: Observable<T>) => {
    let bufferedValues: T[] = [];

    return source.pipe(
      tap((value) => bufferedValues.push(value)),
      debounceTime(time),
      map(() => bufferedValues),
      tap(() => bufferedValues = [])
    );
  };
}

export function afterTime(ms: number): Observable<void> {
  const subject = new ReplaySubject<void>(1);
  setTimeout(() => subject.next(), ms);
  return subject.pipe(take(1));
}

export function convertObservableToBehaviorSubject<T>(observable: Observable<T>, initValue: T): BehaviorSubject<T> {
  const subject = new BehaviorSubject(initValue);

  const subscription = observable.subscribe(subject);
  const originalComplete = subject.complete.bind(subject);
  subject.complete = () => {
    subscription.unsubscribe();
    originalComplete();
  };

  return subject;
}
