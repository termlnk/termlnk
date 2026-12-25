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

import type { SFTPPageConnectionState } from './hooks/use-sftp-page-connection';
import { LocaleService } from '@termlnk/core';
import { Button, cn, InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, useDependency } from '@termlnk/design';
import { Eye, EyeOff, FolderOpen, KeyRound, Loader2, PlugZap, ShieldAlert } from 'lucide-react';
import { useCallback, useState } from 'react';

interface ISFTPConnectionOverlayProps {
  hostName: string;
  hostAddress?: string;
  state: SFTPPageConnectionState;
  onClose: () => void;
  onRetry?: (password: string) => void;
  onPasswordSubmit?: (password: string) => void;
}

const steps = [
  { id: 'connect', icon: PlugZap },
  { id: 'auth', icon: KeyRound },
  { id: 'sftp', icon: FolderOpen },
];

const CONNECTING_LABEL_KEYS: Record<string, string> = {
  connecting: 'sftp-ui.connection.status.connecting',
  authenticating: 'sftp-ui.connection.status.authenticating',
  opening_sftp: 'sftp-ui.connection.status.opening',
};

export function SFTPConnectionOverlay(props: ISFTPConnectionOverlayProps) {
  const { hostName, hostAddress, state, onClose, onRetry, onPasswordSubmit } = props;

  const localeService = useDependency(LocaleService);
  const [passwordValue, setPasswordValue] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);

  const activeStep = getActiveStep(state);
  const hasError = state.phase === 'error';

  const handlePasswordSubmit = useCallback(() => {
    if (!passwordValue) {
      return;
    }
    onPasswordSubmit?.(passwordValue);
    setPasswordValue('');
  }, [passwordValue, onPasswordSubmit]);

  const handleRetry = useCallback(() => {
    onRetry?.(passwordValue);
    setPasswordValue('');
  }, [passwordValue, onRetry]);

  return (
    <div className="tm:flex tm:h-full tm:items-center tm:justify-center tm:bg-surface">
      <div className="tm:w-full tm:max-w-115 tm:px-6">
        <div className="tm:flex tm:items-center tm:justify-between tm:gap-3 tm:border-b tm:border-divider tm:pb-4">
          <div className="tm:flex tm:min-w-0 tm:items-center tm:gap-3">
            <div
              className="
                tm:flex tm:size-9 tm:shrink-0 tm:items-center tm:justify-center tm:rounded-md tm:bg-fill
                tm:text-fg-muted
              "
            >
              <FolderOpen size={18} strokeWidth={1.6} />
            </div>
            <div className="tm:min-w-0">
              <div className="tm:truncate tm:text-body tm:font-semibold tm:text-fg">{hostName}</div>
              <div className="tm:truncate tm:text-small tm:text-fg-muted">{`SFTP ${hostAddress || '--'}`}</div>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>
            {localeService.t('sftp-ui.connection.action.close')}
          </Button>
        </div>

        <div className="tm:mt-5">
          <div className="tm:grid tm:grid-cols-[2rem_1fr_2rem_1fr_2rem] tm:items-center tm:gap-2">
            {steps.map((step, index) => {
              const Icon = step.icon;
              const isActive = index === activeStep;
              const isDone = index < activeStep;

              return (
                <div key={step.id} className={index < steps.length - 1 ? 'tm:contents' : ''}>
                  <div className="tm:flex tm:w-8 tm:items-center tm:justify-center">
                    <div
                      className={cn(
                        'tm:flex tm:size-8 tm:items-center tm:justify-center tm:rounded-full tm:border',
                        getStepClassName(hasError, isActive, isDone)
                      )}
                    >
                      {getStepIcon(hasError, isActive, Icon)}
                    </div>
                  </div>
                  {index < steps.length - 1 && (
                    <div className="tm:relative tm:h-px tm:bg-border">
                      {isDone && <div className="tm:absolute tm:inset-0 tm:bg-primary" />}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {(state.phase === 'password' || state.phase === 'error') && (
          <div className="tm:mt-4 tm:space-y-3">
            {state.phase === 'password' && (
              <div className="tm:text-body tm:font-medium tm:text-fg-muted">{localeService.t('sftp-ui.connection.password.title')}</div>
            )}
            {state.phase === 'error' && (
              <div className="tm:text-small tm:text-red">{state.message}</div>
            )}
            <InputGroup>
              <InputGroupAddon>
                <KeyRound size={14} strokeWidth={1.6} />
              </InputGroupAddon>
              <InputGroupInput
                type={passwordVisible ? 'text' : 'password'}
                value={passwordValue}
                placeholder={localeService.t(hasError ? 'sftp-ui.connection.password.retryPlaceholder' : 'sftp-ui.connection.password.placeholder')}
                onChange={(e) => setPasswordValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    hasError ? handleRetry() : handlePasswordSubmit();
                  }
                }}
              />
              <InputGroupButton
                size="icon-xs"
                variant="ghost"
                onClick={() => setPasswordVisible((v) => !v)}
              >
                {passwordVisible ? <EyeOff size={14} /> : <Eye size={14} />}
              </InputGroupButton>
            </InputGroup>
            <div className="tm:flex tm:justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={hasError ? handleRetry : handlePasswordSubmit}
                disabled={!hasError && !passwordValue}
              >
                {localeService.t(hasError ? 'sftp-ui.connection.action.retry' : 'sftp-ui.connection.action.continue')}
              </Button>
            </div>
          </div>
        )}

        {state.phase === 'connecting' && (
          <div className="tm:mt-4 tm:flex tm:items-center tm:gap-2 tm:text-small tm:text-fg-muted">
            <span className="tm:inline-flex tm:size-2 tm:animate-pulse tm:rounded-full tm:bg-accent" />
            {localeService.t(CONNECTING_LABEL_KEYS[state.status] ?? CONNECTING_LABEL_KEYS.connecting)}
          </div>
        )}
      </div>
    </div>
  );
}

function getActiveStep(state: SFTPPageConnectionState): number {
  if (state.phase === 'ready') {
    return 3;
  }
  if (state.phase === 'connecting') {
    const status = state.status;
    if (status === 'opening_sftp') {
      return 2;
    }
    if (status === 'authenticating') {
      return 1;
    }
    return 0;
  }
  if (state.phase === 'password') {
    return 1;
  }
  if (state.phase === 'error') {
    return 0;
  }
  return 0;
}

function getStepClassName(hasError: boolean, isActive: boolean, isDone: boolean): string {
  if (hasError && isActive) {
    return 'tm:border-red tm:text-red';
  }
  if (isDone || isActive) {
    return 'tm:border-primary tm:text-fg';
  }
  return 'tm:border-border tm:text-fg-subtle';
}

function getStepIcon(hasError: boolean, isActive: boolean, Icon: React.ComponentType<{ size: number; className?: string }>) {
  if (hasError && isActive) {
    return <ShieldAlert size={14} />;
  }
  if (isActive) {
    return <Loader2 size={14} className="tm:animate-spin" />;
  }
  return <Icon size={14} />;
}
