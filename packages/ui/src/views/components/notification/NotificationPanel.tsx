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

import type { INotification } from '@termlnk/core';
import { INotificationService, LocaleService, LocaleType } from '@termlnk/core';
import { Button, cn, useDependency, useObservable } from '@termlnk/design';
import { CheckCheck, Filter, Trash2, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { EmptyState } from './EmptyState';
import { NotificationItem } from './NotificationItem';

const DATE_LOCALE_MAP: Record<LocaleType, string> = {
  [LocaleType.EN_US]: 'en-US',
  [LocaleType.ZH_CN]: 'zh-CN',
  [LocaleType.ZH_TW]: 'zh-TW',
  [LocaleType.JA_JP]: 'ja-JP',
  [LocaleType.KO_KR]: 'ko-KR',
};

export function NotificationPanel() {
  const notificationService = useDependency(INotificationService);
  const localeService = useDependency(LocaleService);
  const notifications = useObservable(notificationService.notifications$, []);
  const unreadCount = useObservable(notificationService.unreadCount$, 0);
  const currentLocale = useObservable(localeService.currentLocale$, localeService.getCurrentLocale());

  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const dateLocale = DATE_LOCALE_MAP[currentLocale] ?? 'en-US';

  const filteredNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n: INotification) => !n.read);
    }
    return notifications;
  }, [notifications, filter]);

  const handleMarkAllRead = useCallback(() => {
    notificationService.markAllAsRead();
  }, [notificationService]);

  const handleClearAll = useCallback(() => {
    notificationService.clearAll();
  }, [notificationService]);

  const handleMarkAsRead = useCallback(
    (id: string) => {
      notificationService.markAsRead(id);
    },
    [notificationService]
  );

  const handleRemove = useCallback(
    (id: string) => {
      notificationService.remove(id);
    },
    [notificationService]
  );

  const handleClick = useCallback(
    (notification: INotification) => {
      notificationService.markAsRead(notification.id);
      if (notification.action) {
        switch (notification.action.type) {
          case 'callback':
            notification.action.callback?.();
            break;
          case 'url':
            if (notification.action.url) {
              window.open(notification.action.url, '_blank');
            }
            break;
        }
      }
    },
    [notificationService]
  );

  const toggleFilter = useCallback(() => {
    setFilter((prev) => (prev === 'all' ? 'unread' : 'all'));
  }, []);

  const t = localeService.t;

  return (
    <div className="tm:flex tm:h-full tm:flex-col tm:text-fg-muted">
      <div
        className={`
          tm:flex tm:h-bar tm:shrink-0 tm:items-center tm:justify-between tm:border-b tm:border-divider tm:pr-1.5
          tm:pl-gutter tm:text-body tm:text-fg tm:select-none
        `}
      >
        <div className="tm:flex tm:items-center tm:gap-2">
          <span className="tm:font-medium">{t('ui.notification-panel.title')}</span>
          {unreadCount > 0 && (
            <span
              className={`
                tm:flex tm:h-4 tm:min-w-4 tm:items-center tm:justify-center tm:rounded-full tm:bg-red tm:px-1
                tm:text-caption tm:leading-none tm:font-medium tm:text-on-red
              `}
            >
              {unreadCount}
            </span>
          )}
        </div>

        <div className="tm:flex tm:items-center tm:gap-0.5">
          <FilterButton active={filter === 'unread'} onClick={toggleFilter} t={t} />
          {unreadCount > 0 && <MarkAllReadButton onClick={handleMarkAllRead} t={t} />}
          {notifications.length > 0 && <ClearAllButton onClick={handleClearAll} t={t} />}
          <CloseButton onClick={() => notificationService.closePanel()} />
        </div>
      </div>

      <div className="tm:min-h-0 tm:flex-1 tm:overflow-y-auto">
        {filteredNotifications.length === 0
          ? (
            <EmptyState t={t} />
          )
          : (
            <div className="tm:divide-y tm:divide-divider">
              {filteredNotifications.map((notification: INotification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onRead={handleMarkAsRead}
                  onRemove={handleRemove}
                  onClick={handleClick}
                  t={t}
                  dateLocale={dateLocale}
                />
              ))}
            </div>
          )}
      </div>

      {notifications.length > 0 && (
        <div
          className="
            tm:flex tm:h-row tm:shrink-0 tm:items-center tm:border-t tm:border-divider tm:px-gutter tm:text-small
            tm:text-fg-subtle
          "
        >
          {unreadCount > 0
            ? t('ui.notification-panel.footer.total-with-unread', String(notifications.length), String(unreadCount))
            : t('ui.notification-panel.footer.total', String(notifications.length))}
        </div>
      )}
    </div>
  );
}

interface IFilterButtonProps {
  active: boolean;
  onClick: () => void;
  t: (key: string, ...args: string[]) => string;
}

function FilterButton({ active, onClick, t }: IFilterButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      aria-pressed={active}
      className={cn({ 'tm:bg-selected tm:text-fg': active })}
    >
      <Filter />
      {active ? t('ui.notification-panel.filter.unread') : t('ui.notification-panel.filter.all')}
    </Button>
  );
}

interface IMarkAllReadButtonProps {
  onClick: () => void;
  t: (key: string, ...args: string[]) => string;
}

function MarkAllReadButton({ onClick, t }: IMarkAllReadButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      title={t('ui.notification-panel.actions.mark-all-read-title')}
    >
      <CheckCheck />
      <span>{t('ui.notification-panel.actions.mark-all-read')}</span>
    </Button>
  );
}

interface IClearAllButtonProps {
  onClick: () => void;
  t: (key: string, ...args: string[]) => string;
}

function ClearAllButton({ onClick, t }: IClearAllButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
      title={t('ui.notification-panel.actions.clear-all-title')}
    >
      <Trash2 />
    </Button>
  );
}

interface ICloseButtonProps {
  onClick: () => void;
}

function CloseButton({ onClick }: ICloseButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
    >
      <X />
    </Button>
  );
}
