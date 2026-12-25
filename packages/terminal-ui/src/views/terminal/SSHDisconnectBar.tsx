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

import type { ISSHConnectionLoss } from '@termlnk/rpc';
import type { ReactNode, RefObject } from 'react';
import type { TerminalSessionStatus } from '../../services/terminal/terminal-ui.service';
import type { ISessionRecovery } from './use-session-recovery';
import { LocaleService } from '@termlnk/core';
import { Button, cn, Input, useDependency } from '@termlnk/design';
import { useEffect, useState } from 'react';

type BarTone = 'pending' | 'failed' | 'restored';

interface IBarShellProps {
  barRef?: RefObject<HTMLDivElement | null>;
  tone: BarTone;
  title: string;
  detail: string;
  children: ReactNode;
}

function BarShell({ barRef, tone, title, detail, children }: IBarShellProps) {
  return (
    <div
      ref={barRef}
      role="status"
      className="
        tm:flex tm:h-bar tm:shrink-0 tm:items-center tm:gap-2 tm:border-t tm:border-divider tm:bg-chrome tm:pr-1.5
        tm:pl-gutter tm:whitespace-nowrap
      "
    >
      <span
        aria-hidden
        className={cn('tm:size-1.5 tm:shrink-0 tm:rounded-full', {
          'tm:bg-yellow': tone === 'pending',
          'tm:bg-red': tone === 'failed',
          'tm:bg-green': tone === 'restored',
        })}
      />
      <span className="tm:shrink-0 tm:text-body tm:font-medium tm:text-fg">{title}</span>
      <span className="tm:min-w-0 tm:flex-1 tm:truncate tm:text-small tm:text-fg-muted" title={detail}>{detail}</span>
      <div className="tm:flex tm:shrink-0 tm:items-center tm:gap-1.5">{children}</div>
    </div>
  );
}

function useSecondsUntil(time: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (time === null) {
      return;
    }
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [time]);
  return time === null ? 0 : Math.max(0, Math.ceil((time - now) / 1000));
}

export interface ISSHDisconnectBarProps {
  barRef: RefObject<HTMLDivElement | null>;
  loss: ISSHConnectionLoss;
  status: TerminalSessionStatus;
  /** Why the latest reconnect attempt failed; empty when none was made. */
  attemptError: string;
  acceptsPassword: boolean;
  /** The user asked for this attempt, so a password prompt may take the focus. */
  shouldFocusPassword: boolean;
  onReconnect: (password: string) => void;
  onCancel: () => void;
  onClose: () => void;
}

/** Replaces nothing: the output of the lost shell stays readable above it. */
export function SSHDisconnectBar(props: ISSHDisconnectBarProps) {
  const { barRef, loss, status, attemptError, acceptsPassword, shouldFocusPassword, onReconnect, onCancel, onClose } = props;
  const localeService = useDependency(LocaleService);
  const [password, setPassword] = useState('');
  const t = (key: string, ...args: string[]) => localeService.t(`terminal-ui.connection.lost.${key}`, ...args);

  const { reconnect } = loss;
  const isWaiting = status === 'error' && reconnect !== null;
  const seconds = useSecondsUntil(isWaiting ? reconnect.startsAt : null);
  const attempt = reconnect ? t('attempt', String(reconnect.attempt), String(reconnect.maxAttempts)) : '';
  const cause = t(`cause.${loss.cause}`);

  if (isWaiting) {
    return (
      <BarShell barRef={barRef} tone="pending" title={t('waiting', String(seconds))} detail={[cause, attempt].join(' · ')}>
        <Button variant="primary" size="sm" onClick={() => onReconnect('')}>
          {t('action.reconnect-now')}
          <kbd>⏎</kbd>
        </Button>
        <Button variant="outline" size="sm" onClick={onCancel}>{t('action.stop')}</Button>
      </BarShell>
    );
  }

  if (status === 'auth_failed' && acceptsPassword) {
    const submit = () => {
      if (password) {
        onReconnect(password);
        setPassword('');
      }
    };
    return (
      <BarShell barRef={barRef} tone="failed" title={t('password-required')} detail={attemptError}>
        <Input
          type="password"
          value={password}
          autoFocus={shouldFocusPassword}
          aria-label={localeService.t('terminal-ui.connection.password.title')}
          placeholder={localeService.t('terminal-ui.connection.password.placeholder')}
          className="tm:h-control tm:w-44 tm:text-small"
          onChange={(event) => setPassword(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              submit();
            }
          }}
        />
        <Button variant="primary" size="sm" disabled={!password} onClick={submit}>{t('action.reconnect')}</Button>
        <Button variant="outline" size="sm" onClick={onClose}>{t('action.close-tab')}</Button>
      </BarShell>
    );
  }

  if (status === 'error' || status === 'auth_failed') {
    return (
      <BarShell barRef={barRef} tone="failed" title={t('title')} detail={attemptError || cause}>
        <Button variant="primary" size="sm" onClick={() => onReconnect('')}>
          {t('action.reconnect')}
          <kbd>⏎</kbd>
        </Button>
        <Button variant="outline" size="sm" onClick={onClose}>{t('action.close-tab')}</Button>
      </BarShell>
    );
  }

  return (
    <BarShell barRef={barRef} tone="pending" title={t('connecting')} detail={attempt || cause}>
      <Button variant="outline" size="sm" onClick={onCancel}>{t('action.cancel')}</Button>
    </BarShell>
  );
}

export interface ISSHRecoveryBarProps {
  recovery: ISessionRecovery;
  onRestoreCwd: () => void;
  onInsertCommand: () => void;
  onDismiss: () => void;
}

export function SSHRecoveryBar({ recovery, onRestoreCwd, onInsertCommand, onDismiss }: ISSHRecoveryBarProps) {
  const localeService = useDependency(LocaleService);
  const t = (key: string, ...args: string[]) => localeService.t(`terminal-ui.connection.lost.${key}`, ...args);

  return (
    <BarShell tone="restored" title={t('reconnected')} detail={recovery.command && t('interrupted', recovery.command)}>
      {recovery.cwd && (
        <Button variant="outline" size="sm" className="tm:max-w-60" title={recovery.cwd} onClick={onRestoreCwd}>
          <span className="tm:truncate">{t('action.restore-cwd', recovery.cwd)}</span>
        </Button>
      )}
      {/* A line break would run the command instead of leaving it for review. */}
      {recovery.command && !/[\r\n]/.test(recovery.command) && (
        <Button variant="outline" size="sm" onClick={onInsertCommand}>{t('action.insert-command')}</Button>
      )}
      <Button variant="ghost" size="sm" onClick={onDismiss}>{t('action.dismiss')}</Button>
    </BarShell>
  );
}
