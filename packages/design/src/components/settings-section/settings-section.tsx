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

import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../common/cn';

function SettingsPage({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="settings-page"
      className={cn('tm:flex tm:flex-col tm:divide-y tm:divide-divider', className)}
      {...props}
    />
  );
}

function SettingsSection({
  className,
  title,
  description,
  action,
  children,
  ...props
}: Omit<ComponentProps<'section'>, 'title'> & {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section data-slot="settings-section" className={cn('tm:pb-2', className)} {...props}>
      {title !== undefined && (
        <header className="tm:flex tm:items-end tm:justify-between tm:gap-4 tm:pt-5">
          <div className="tm:min-w-0">
            <h3 className="tm:text-small tm:font-medium tm:text-fg-subtle">{title}</h3>
            {description !== undefined && (
              <p className="tm:mt-1 tm:text-small tm:text-fg-muted">{description}</p>
            )}
          </div>
          {action}
        </header>
      )}
      <div className="tm:divide-y tm:divide-divider">{children}</div>
    </section>
  );
}

function SettingsRow({
  className,
  label,
  description,
  htmlFor,
  stacked = false,
  children,
  ...props
}: ComponentProps<'div'> & {
  label: ReactNode;
  description?: ReactNode;
  htmlFor?: string;
  /** Puts the control on its own line below the label. */
  stacked?: boolean;
}) {
  const Label = htmlFor ? 'label' : 'div';

  return (
    <div
      data-slot="settings-row"
      className={cn(
        'tm:flex tm:min-h-15 tm:py-3',
        stacked ? 'tm:flex-col tm:gap-2.5' : 'tm:items-center tm:justify-between tm:gap-6',
        className
      )}
      {...props}
    >
      <div className="tm:min-w-0">
        <Label {...(htmlFor ? { htmlFor } : {})} className="tm:block tm:text-body tm:font-medium tm:text-fg">
          {label}
        </Label>
        {description !== undefined && (
          <p className="tm:mt-0.5 tm:text-small tm:text-fg-muted">{description}</p>
        )}
      </div>
      <div className={cn({ 'tm:shrink-0': !stacked })}>{children}</div>
    </div>
  );
}

export { SettingsPage, SettingsRow, SettingsSection };
