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

import type { ICreateNotificationParams, INotification, INotificationEvent, INotificationFilter, INotificationStats } from '@termlnk/core';
import type { Observable } from 'rxjs';
import { createIdentifier } from '@termlnk/core';

/**
 * Server side wraps Core's INotificationService for tRPC streaming; client side
 * forwards tRPC streams into Core's INotificationService.
 */
export interface INotifyService {
  readonly notificationEvent$: Observable<INotificationEvent>;
  readonly notifications$: Observable<INotification[]>;
  readonly unreadCount$: Observable<number>;
  notify(params: ICreateNotificationParams): INotification;
  markAsRead(id: string): void;
  markAllAsRead(): void;
  markGroupAsRead(groupId: string): void;
  remove(id: string): void;
  clearAll(): void;
  clearRead(): void;
  getNotifications(filter?: INotificationFilter): INotification[];
  getStats(): INotificationStats;
}

export const INotifyService = createIdentifier<INotifyService>('rpc.notify-service');
