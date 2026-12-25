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

import { LocaleService } from '@termlnk/core';
import { Button, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, Field, FieldGroup, FieldLabel, Input, Switch, useDependency } from '@termlnk/design';
import { IProviderConfigService } from '@termlnk/rpc-client';
import { Plus } from 'lucide-react';
import { useCallback, useState } from 'react';

interface IAddCustomModelDialogProps {
  providerId: string;
}

export function AddCustomModelDialog({ providerId }: IAddCustomModelDialogProps) {
  const localeService = useDependency(LocaleService);
  const providerConfigService = useDependency(IProviderConfigService);

  const [open, setOpen] = useState(false);
  const [modelId, setModelId] = useState('');
  const [name, setName] = useState('');
  const [contextWindow, setContextWindow] = useState('128000');
  const [maxTokens, setMaxTokens] = useState('16384');
  const [reasoning, setReasoning] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSave = useCallback(async () => {
    if (!modelId.trim()) {
      return;
    }

    setSaving(true);
    try {
      await providerConfigService.addCustomModel(providerId, {
        id: modelId.trim(),
        name: name.trim() || undefined,
        contextWindow: Number.parseInt(contextWindow, 10) || 128000,
        maxTokens: Number.parseInt(maxTokens, 10) || 16384,
        reasoning,
      });
      setOpen(false);
      setModelId('');
      setName('');
      setContextWindow('128000');
      setMaxTokens('16384');
      setReasoning(false);
    } finally {
      setSaving(false);
    }
  }, [modelId, name, contextWindow, maxTokens, reasoning, providerId, providerConfigService]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          className="
            tm:h-6 tm:gap-1 tm:text-caption tm:text-fg
            tm:hover:text-fg
          "
        >
          <Plus size={11} />
          {localeService.t('agent-ui.provider.add-model')}
        </Button>
      </DialogTrigger>
      <DialogContent className="tm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{localeService.t('agent-ui.provider.add-model')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <FieldGroup>
            <Field>
              <FieldLabel>{localeService.t('agent-ui.model.id')}</FieldLabel>
              <Input
                placeholder="mistral:latest"
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
              />
            </Field>

            <Field>
              <FieldLabel>{localeService.t('agent-ui.model.name')}</FieldLabel>
              <Input
                placeholder={modelId || localeService.t('agent-ui.model.name-placeholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>

            <div className="tm:grid tm:grid-cols-2 tm:gap-3">
              <Field>
                <FieldLabel>{localeService.t('agent-ui.model.context-window')}</FieldLabel>
                <Input
                  type="number"
                  value={contextWindow}
                  onChange={(e) => setContextWindow(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>{localeService.t('agent-ui.model.max-tokens')}</FieldLabel>
                <Input
                  type="number"
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(e.target.value)}
                />
              </Field>
            </div>

            <div className="tm:flex tm:items-center tm:justify-between">
              <FieldLabel>{localeService.t('agent-ui.model.reasoning')}</FieldLabel>
              <Switch checked={reasoning} onCheckedChange={setReasoning} />
            </div>
          </FieldGroup>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>{localeService.t('agent-ui.provider.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!modelId.trim() || saving}
            onClick={() => void handleSave()}
          >
            {localeService.t('agent-ui.provider.add-model')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
