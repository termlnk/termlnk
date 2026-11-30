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

export type NotificationType = 'info' | 'success' | 'warning' | 'error';
export type NotificationSource = 'terminal' | 'system' | 'extension' | 'application' | 'agent';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface INotification {
  readonly id: string;

  readonly title: string;

  readonly body: string;

  readonly type: NotificationType;

  readonly source: NotificationSource;

  /** e.g. terminal session ID */
  readonly groupId?: string;

  readonly timestamp: number;

  read: boolean;

  readonly priority: NotificationPriority;

  readonly showDesktop: boolean;

  /** Not persisted to notification list */
  readonly transient: boolean;

  /** Executed when the notification is clicked */
  readonly action?: INotificationAction;

  readonly metadata?: Record<string, unknown>;
}

export interface INotificationAction {
  type: 'command' | 'callback' | 'url';
  commandId?: string;
  params?: Record<string, unknown>;
  url?: string;
  callback?: () => void;
}

export interface ICreateNotificationParams {
  title: string;

  /** Defaults to empty */
  body?: string;

  /** Defaults to 'info' */
  type?: NotificationType;

  /** Defaults to 'application' */
  source?: NotificationSource;

  groupId?: string;

  /** Defaults to 'normal' */
  priority?: NotificationPriority;

  /** Defaults to true */
  showDesktop?: boolean;

  /** Not persisted to notification list. Defaults to false */
  transient?: boolean;

  /** Executed when the notification is clicked */
  action?: INotificationAction;

  metadata?: Record<string, unknown>;
}

export interface INotificationFilter {
  source?: NotificationSource | NotificationSource[];
  type?: NotificationType | NotificationType[];
  read?: boolean;
  groupId?: string;
  startTime?: number;
  endTime?: number;
}

export interface INotificationStats {
  total: number;
  unread: number;
  bySource: Record<NotificationSource, number>;
  byType: Record<NotificationType, number>;
}

export type NotificationEventType = 'added' | 'transient' | 'updated' | 'removed' | 'cleared';

export interface INotificationEvent {
  type: NotificationEventType;
  notification?: INotification;
  notificationId?: string;
}
