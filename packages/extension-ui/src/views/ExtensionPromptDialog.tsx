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

import type { IExtensionInputPrompt, IExtensionQuickPickPrompt } from '../services/extension-prompt.service';
import { LocaleService } from '@termlnk/core';
import { Button, Checkbox, Command, CommandEmpty, CommandInput, CommandItem, CommandList, DialogBody, DialogFooter, Input, useDependency, useObservable } from '@termlnk/design';
import { useState } from 'react';
import { ExtensionPromptService } from '../services/extension-prompt.service';

type Settle = (result: ReadonlyArray<number> | string | undefined) => void;

export function ExtensionPromptDialog() {
  const promptService = useDependency(ExtensionPromptService);
  const active = useObservable(promptService.active$, null);

  if (!active) {
    return null;
  }

  return active.prompt.kind === 'quickPick'
    ? <QuickPick key={active.id} prompt={active.prompt} settle={active.settle} />
    : <InputBox key={active.id} prompt={active.prompt} settle={active.settle} />;
}

function QuickPick({ prompt, settle }: { prompt: IExtensionQuickPickPrompt; settle: Settle }) {
  const localeService = useDependency(LocaleService);
  const [picked, setPicked] = useState<ReadonlySet<number>>(
    () => new Set(prompt.items.flatMap((item, index) => (item.picked ? [index] : [])))
  );

  const toggle = (index: number): void => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(index)) {
        next.add(index);
      }
      return next;
    });
  };

  return (
    <>
      <Command className="tm:bg-surface">
        <CommandInput autoFocus placeholder={prompt.placeholder} />
        <CommandList>
          <CommandEmpty className="tm:text-fg-subtle">
            {localeService.t('extension-ui.prompt.noMatches')}
          </CommandEmpty>
          {prompt.items.map((item, index) => (
            <CommandItem
              key={index}
              value={`${index} ${item.label} ${item.description ?? ''}`}
              onSelect={() => (prompt.canPickMany ? toggle(index) : settle([index]))}
            >
              {prompt.canPickMany && <Checkbox checked={picked.has(index)} tabIndex={-1} />}
              <div className="tm:flex tm:min-w-0 tm:flex-col">
                <span className="tm:truncate tm:text-body tm:text-fg">
                  {item.label}
                  {item.description && (
                    <span className="tm:ml-2 tm:text-small tm:text-fg-muted">{item.description}</span>
                  )}
                </span>
                {item.detail && <span className="tm:truncate tm:text-small tm:text-fg-subtle">{item.detail}</span>}
              </div>
            </CommandItem>
          ))}
        </CommandList>
      </Command>
      {prompt.canPickMany && (
        <PromptActions
          onCancel={() => settle(undefined)}
          onConfirm={() => settle([...picked].sort((a, b) => a - b))}
        />
      )}
    </>
  );
}

function InputBox({ prompt, settle }: { prompt: IExtensionInputPrompt; settle: Settle }) {
  const [value, setValue] = useState(prompt.value);
  const [error, setError] = useState<string | null>(null);

  const submit = (): void => {
    const message = prompt.validate?.(value);
    if (message) {
      setError(message);
      return;
    }
    settle(value);
  };

  return (
    <>
      <DialogBody className="tm:flex tm:flex-col tm:gap-2">
        {prompt.prompt && <p className="tm:text-small tm:text-fg-muted">{prompt.prompt}</p>}
        <Input
          autoFocus
          type={prompt.password ? 'password' : 'text'}
          value={value}
          placeholder={prompt.placeholder}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              submit();
            }
          }}
        />
        {error && <p className="tm:text-small tm:text-red">{error}</p>}
      </DialogBody>
      <PromptActions onCancel={() => settle(undefined)} onConfirm={submit} />
    </>
  );
}

function PromptActions({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const localeService = useDependency(LocaleService);
  return (
    <DialogFooter>
      <Button variant="outline" onClick={onCancel}>
        {localeService.t('extension-ui.prompt.cancel')}
      </Button>
      <Button variant="primary" onClick={onConfirm}>
        {localeService.t('extension-ui.prompt.ok')}
      </Button>
    </DialogFooter>
  );
}
