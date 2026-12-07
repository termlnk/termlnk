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

import type { IUserAccount } from '@termlnk/auth';
import type { Nullable } from '@termlnk/core';
import type { IDriverState, IParticipant, IShareableSession, ISharedSessionInputPolicy } from '@termlnk/shared-terminal';
import { IAuthService } from '@termlnk/auth';
import { ILogService, LocaleService, Quantity } from '@termlnk/core';
import { Badge, Button, cn, Popover, PopoverContent, PopoverTrigger, toast, Tooltip, TooltipContent, TooltipTrigger, useDependency, useObservable } from '@termlnk/design';
import { IInviteService, ISharedSessionService, SharedTerminalRole } from '@termlnk/shared-terminal';
import { TooltipWrapper } from '@termlnk/ui';
import { CheckIcon, EyeIcon, KeyboardIcon, LinkIcon, Loader2, SquareIcon, UserIcon, UsersIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EMPTY } from 'rxjs';
import { ITerminalUIService } from '../../services/terminal/terminal-ui.service';

export function MultiplayerControl(): React.JSX.Element | null {
  const terminalUIService = useDependency(ITerminalUIService);
  const activeSessionId = useObservable<Nullable<string>>(terminalUIService.activeSessionId$);

  // Keyed remount: redi's useObservable keeps the prior stream's last value until
  // the new one emits, which would leak the previous tab's participants.
  return (
    <MultiplayerControlInner
      key={activeSessionId ?? 'none'}
      activeSessionId={activeSessionId ?? null}
    />
  );
}

interface IMultiplayerControlInnerProps {
  readonly activeSessionId: string | null;
}

function MultiplayerControlInner({ activeSessionId }: IMultiplayerControlInnerProps): React.JSX.Element | null {
  const localeService = useDependency(LocaleService);
  const logService = useDependency(ILogService);
  const sharedSession = useDependency(ISharedSessionService, Quantity.OPTIONAL);
  const inviteService = useDependency(IInviteService, Quantity.OPTIONAL);
  const authService = useDependency(IAuthService, Quantity.OPTIONAL);

  const currentUser = useObservable<IUserAccount | null>(authService?.currentUser$ ?? null, null);
  const shareable = useObservable<readonly IShareableSession[]>(sharedSession?.shareable$ ?? null, []);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // Initial "Copy link while not yet shared" flow; keeps Stop hidden even after
  // `isShared` flips, so two disabled buttons never show mid-transition.
  const [copying, setCopying] = useState(false);
  // Locked once the share is live; the mode is bound to the share, not to individual invites.
  const [pendingPolicy, setPendingPolicy] = useState<ISharedSessionInputPolicy>('allow-input');
  // Consecutive clicks restart the countdown instead of dropping feedback mid-flight.
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCopyTimer = useCallback((): void => {
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearCopyTimer();
  }, [clearCopyTimer]);

  const activeEntry = useMemo(() => {
    if (!activeSessionId) {
      return null;
    }
    return shareable.find((s) => s.sessionId === activeSessionId) ?? null;
  }, [shareable, activeSessionId]);

  const participantsObservable = useMemo(() => {
    if (!sharedSession || !activeEntry?.shared) {
      return EMPTY;
    }
    return sharedSession.participants$(activeEntry.sessionId);
  }, [sharedSession, activeEntry?.sessionId, activeEntry?.shared]);
  const participants = useObservable<readonly IParticipant[]>(participantsObservable, []);

  const driverStateObservable = useMemo(() => {
    if (!sharedSession || !activeEntry?.shared) {
      return EMPTY;
    }
    return sharedSession.driverState$(activeEntry.sessionId);
  }, [sharedSession, activeEntry?.sessionId, activeEntry?.shared]);
  const driverState = useObservable<IDriverState | null>(driverStateObservable, null);

  const handleCopyLink = useCallback(async (): Promise<void> => {
    if (!sharedSession || !inviteService || !activeEntry) {
      return;
    }
    const isInitialCopy = !activeEntry.shared;
    setBusy(true);
    if (isInitialCopy) {
      setCopying(true);
    }
    try {
      if (!activeEntry.shared) {
        const options = { inputPolicy: pendingPolicy };
        if (activeEntry.kind === 'ssh') {
          await sharedSession.shareSshSession(activeEntry.sessionId, options);
        } else {
          await sharedSession.sharePtySession(activeEntry.sessionId, options);
        }
      }
      const result = await inviteService.createInvite({
        sessionId: activeEntry.sessionId,
        role: SharedTerminalRole.CoPilot,
        ttlMs: 15 * 60 * 1000,
        singleUse: true,
      });
      const url = result.url;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearCopyTimer();
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch (err) {
      logService.error('[MultiplayerControl] copy-link failed:', err);
      toast.error(localeService.t('terminal-ui.multiplayer.copy-failed'), {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
      if (isInitialCopy) {
        setCopying(false);
      }
    }
  }, [sharedSession, inviteService, activeEntry, pendingPolicy, localeService, logService, clearCopyTimer]);

  const handleStop = useCallback(async (): Promise<void> => {
    if (!sharedSession || !activeEntry) {
      return;
    }
    setBusy(true);
    try {
      await sharedSession.stopSharing(activeEntry.sessionId);
      setCopied(false);
      setPendingPolicy('allow-input');
      clearCopyTimer();
    } catch (err) {
      logService.error('[MultiplayerControl] stop failed:', err);
    } finally {
      setBusy(false);
    }
  }, [sharedSession, activeEntry, logService, clearCopyTimer]);

  const handleToggleKeyboard = useCallback(async (participantId: string, currentlyDriving: boolean): Promise<void> => {
    if (!sharedSession || !activeEntry) {
      return;
    }
    try {
      await sharedSession.setDriver(activeEntry.sessionId, currentlyDriving ? null : participantId);
    } catch (err) {
      logService.error('[MultiplayerControl] toggle-keyboard failed:', err);
    }
  }, [sharedSession, activeEntry, logService]);

  if (!sharedSession || !inviteService || !activeEntry || !currentUser) {
    return null;
  }

  const isShared = activeEntry.shared;
  const currentDriverId = driverState?.driverId ?? null;
  const showShareModePicker = !isShared && !copying;
  const showStopButton = isShared && !copying;
  const showDriverDot = isShared;
  const driverDotIsJoiner = isShared && currentDriverId !== null;

  return (
    <Popover>
      <TooltipWrapper side="bottom" labelKey="terminal-ui.multiplayer.tooltip">
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn('tm:relative', { 'tm:text-green': isShared })}
          >
            <UsersIcon size={14} strokeWidth={1.5} />
            {showDriverDot && (
              <span
                className={cn(
                  'tm:absolute tm:right-0.5 tm:bottom-0.5 tm:size-1.5 tm:rounded-full tm:ring-1 tm:ring-black',
                  {
                    'tm:bg-yellow': driverDotIsJoiner,
                    'tm:bg-blue': !driverDotIsJoiner,
                  }
                )}
              />
            )}
          </Button>
        </PopoverTrigger>
      </TooltipWrapper>
      <PopoverContent
        align="end"
        sideOffset={6}
        className={cn('tm:w-[360px] tm:p-3')}
      >
        <div className={cn('tm:flex tm:flex-col tm:gap-3')}>
          <div className={cn('tm:flex tm:items-center tm:justify-between tm:gap-2')}>
            <div className={cn('tm:flex tm:items-center tm:gap-2 tm:text-body tm:text-fg')}>
              <UsersIcon className={cn('tm:size-4')} />
              <span>{localeService.t('terminal-ui.multiplayer.title')}</span>
            </div>
            <div className={cn('tm:flex tm:items-center tm:gap-2')}>
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => { void handleCopyLink(); }}
                className={cn('tm:gap-1.5', {
                  'tm:text-green': copied && !copying,
                  'tm:text-fg-subtle': copying,
                })}
              >
                {copying
                  ? (
                    <>
                      <Loader2 className={cn('tm:size-3.5 tm:animate-spin')} />
                      {localeService.t('terminal-ui.multiplayer.copying')}
                    </>
                  )
                  : copied
                    ? (
                      <>
                        <CheckIcon className={cn('tm:size-3.5')} />
                        {localeService.t('terminal-ui.multiplayer.copied')}
                      </>
                    )
                    : (
                      <>
                        <LinkIcon className={cn('tm:size-3.5')} />
                        {localeService.t('terminal-ui.multiplayer.copy-link')}
                      </>
                    )}
              </Button>
              {showStopButton && (
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={busy}
                  onClick={() => { void handleStop(); }}
                  className={cn('tm:gap-1.5')}
                >
                  <SquareIcon className={cn('tm:size-3.5')} />
                  {localeService.t('terminal-ui.multiplayer.stop')}
                </Button>
              )}
            </div>
          </div>

          {showShareModePicker && (
            <>
              <div className={cn('tm:h-px tm:bg-border')} />
              <InputPolicyToggle
                policy={pendingPolicy}
                onChange={setPendingPolicy}
                localeService={localeService}
              />
            </>
          )}

          <div className={cn('tm:h-px tm:bg-border')} />

          {participants.length === 0
            ? (
              <p className={cn('tm:text-center tm:text-small tm:text-fg-subtle')}>
                {localeService.t('terminal-ui.multiplayer.hint-empty')}
              </p>
            )
            : (
              <div className={cn('tm:flex tm:flex-col tm:gap-2')}>
                <span className={cn('tm:text-small tm:text-fg')}>
                  {localeService.t('terminal-ui.multiplayer.participants')}
                </span>
                {participants.map((p) => {
                  const isDriver = currentDriverId === p.connectionId;
                  return (
                    <div
                      key={p.connectionId}
                      className={cn(`
                        tm:flex tm:items-center tm:justify-between tm:gap-2 tm:rounded-md tm:bg-black tm:px-2 tm:py-1.5
                      `)}
                    >
                      <div className={cn('tm:flex tm:min-w-0 tm:items-center tm:gap-2')}>
                        <span
                          className={cn(`
                            tm:flex tm:size-7 tm:shrink-0 tm:items-center tm:justify-center tm:rounded-full
                            tm:bg-one-bg2 tm:text-fg-subtle
                          `)}
                        >
                          <UserIcon className={cn('tm:size-3.5')} />
                        </span>
                        <span className={cn('tm:truncate tm:text-body tm:text-fg-muted')}>
                          {p.displayName || p.connectionId.slice(0, 8)}
                        </span>
                        {p.isCurrent && (
                          <Badge variant="secondary" className={cn('tm:bg-blue/10 tm:text-blue')}>
                            {localeService.t('terminal-ui.multiplayer.you')}
                          </Badge>
                        )}
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            onClick={() => { void handleToggleKeyboard(p.connectionId, isDriver); }}
                            className={cn('tm:size-7', {
                              'tm:bg-blue/15 tm:text-blue tm:hover:bg-blue/25': isDriver,
                              'tm:text-fg-subtle tm:hover:text-fg-muted': !isDriver,
                            })}
                          >
                            <KeyboardIcon className={cn('tm:size-3.5')} />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {localeService.t(isDriver
                            ? 'terminal-ui.multiplayer.release-keyboard'
                            : 'terminal-ui.multiplayer.take-keyboard')}
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface IInputPolicyToggleProps {
  readonly policy: ISharedSessionInputPolicy;
  readonly onChange: (next: ISharedSessionInputPolicy) => void;
  readonly localeService: LocaleService;
}

function InputPolicyToggle({ policy, onChange, localeService }: IInputPolicyToggleProps): React.JSX.Element {
  const isAllow = policy === 'allow-input';
  const isView = policy === 'view-only';
  return (
    <div className={cn('tm:flex tm:flex-col tm:gap-1.5')}>
      <span className={cn('tm:text-small tm:text-fg')}>
        {localeService.t('terminal-ui.multiplayer.policy.label')}
      </span>
      <div className={cn('tm:grid tm:grid-cols-2 tm:gap-2')}>
        <PolicyChoiceButton
          icon={<KeyboardIcon className={cn('tm:size-3.5')} />}
          label={localeService.t('terminal-ui.multiplayer.policy.allow-input')}
          description={localeService.t('terminal-ui.multiplayer.policy.allow-input-hint')}
          selected={isAllow}
          onSelect={() => onChange('allow-input')}
        />
        <PolicyChoiceButton
          icon={<EyeIcon className={cn('tm:size-3.5')} />}
          label={localeService.t('terminal-ui.multiplayer.policy.view-only')}
          description={localeService.t('terminal-ui.multiplayer.policy.view-only-hint')}
          selected={isView}
          onSelect={() => onChange('view-only')}
        />
      </div>
    </div>
  );
}

interface IPolicyChoiceButtonProps {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly description: string;
  readonly selected: boolean;
  readonly onSelect: () => void;
}

function PolicyChoiceButton(props: IPolicyChoiceButtonProps): React.JSX.Element {
  const { icon, label, description, selected, onSelect } = props;
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'tm:flex tm:flex-col tm:items-start tm:gap-1 tm:rounded-md tm:border tm:p-2 tm:text-left tm:transition-colors',
        {
          'tm:border-blue tm:bg-blue/10': selected,
          'tm:border-border tm:bg-black tm:hover:bg-one-bg2': !selected,
        }
      )}
    >
      <span
        className={cn('tm:flex tm:items-center tm:gap-1.5 tm:text-small', {
          'tm:text-blue': selected,
          'tm:text-fg-muted': !selected,
        })}
      >
        {icon}
        <span>{label}</span>
      </span>
      <span className={cn('tm:text-caption/tight tm:text-fg-subtle')}>
        {description}
      </span>
    </button>
  );
}
