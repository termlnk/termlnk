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

import type { IPublicIdentity, IPublicSshKey } from '@termlnk/terminal';
import { IConfirmService, LocaleService } from '@termlnk/core';
import { Button, Tabs, TabsContent, TabsList, TabsTrigger, useDependency } from '@termlnk/design';
import { IKeychainManagerService } from '@termlnk/rpc-client';
import { ExplorerEmpty, ExplorerHeader, ExplorerItem, IContextMenuService } from '@termlnk/ui';
import { CirclePlus, FileKey2, KeyRound, Pencil, Trash2, UserRound } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { KEYCHAIN_ADD_MENU } from '../../controllers/keychain/add-menu';
import { IKeychainDialogService } from '../../services/keychain/keychain-dialog.service';

type KeychainTab = 'keys' | 'identities';

export function KeychainExplorer() {
  const localeService = useDependency(LocaleService);
  const keychain = useDependency(IKeychainManagerService);
  const contextMenuService = useDependency(IContextMenuService);
  const dialogService = useDependency(IKeychainDialogService);
  const confirmService = useDependency(IConfirmService);
  const t = useCallback((k: string) => localeService.t(k), [localeService]);

  const [tab, setTab] = useState<KeychainTab>('keys');
  const [keys, setKeys] = useState<IPublicSshKey[]>([]);
  const [identities, setIdentities] = useState<IPublicIdentity[]>([]);
  const [error, setError] = useState('');

  const reloadKeys = useCallback(() => {
    keychain.listKeys().then(setKeys).catch(() => {});
  }, [keychain]);
  const reloadIdentities = useCallback(() => {
    keychain.listIdentities().then(setIdentities).catch(() => {});
  }, [keychain]);

  useEffect(() => {
    reloadKeys();
    reloadIdentities();
    const subKeys = keychain.onKeysChanged$().subscribe(reloadKeys);
    const subIdentities = keychain.onIdentitiesChanged$().subscribe(reloadIdentities);
    return () => {
      subKeys.unsubscribe();
      subIdentities.unsubscribe();
    };
  }, [keychain, reloadKeys, reloadIdentities]);

  const confirmDelete = useCallback((id: string, titleKey: string, descriptionKey: string, label: string) => confirmService.confirm({
    id: `delete-${id}`,
    title: { title: titleKey },
    description: { title: localeService.t(descriptionKey, label) },
    confirmText: localeService.t('terminal-ui.keychain.confirm.delete'),
    confirmVariant: 'destructive',
  }), [confirmService, localeService]);

  const deleteKey = useCallback(async ({ id, label }: IPublicSshKey) => {
    if (!await confirmDelete(id, 'terminal-ui.keychain.confirm.deleteKeyTitle', 'terminal-ui.keychain.confirm.deleteKeyDesc', label)) {
      return;
    }
    setError('');
    try {
      await keychain.deleteKey(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [keychain, confirmDelete]);

  const deleteIdentity = useCallback(async ({ id, label }: IPublicIdentity) => {
    if (!await confirmDelete(id, 'terminal-ui.keychain.confirm.deleteIdentityTitle', 'terminal-ui.keychain.confirm.deleteIdentityDesc', label)) {
      return;
    }
    setError('');
    try {
      await keychain.deleteIdentity(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [keychain, confirmDelete]);

  return (
    <div className="tm:flex tm:size-full tm:flex-col tm:bg-chrome tm:text-fg-muted">
      <ExplorerHeader title={t('terminal-ui.keychain.title')}>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={(e) => contextMenuService.triggerContextMenu(e.nativeEvent, KEYCHAIN_ADD_MENU)}
        >
          <CirclePlus strokeWidth={1.5} />
        </Button>
      </ExplorerHeader>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as KeychainTab)}
        className="tm:min-h-0 tm:flex-1 tm:gap-0"
      >
        <div className="tm:shrink-0 tm:border-b tm:border-divider tm:px-gutter tm:py-2">
          <TabsList className="tm:w-full">
            <TabsTrigger value="keys" className="tm:flex-1">{t('terminal-ui.keychain.tab.keys')}</TabsTrigger>
            <TabsTrigger value="identities" className="tm:flex-1">{t('terminal-ui.keychain.tab.identities')}</TabsTrigger>
          </TabsList>
        </div>

        {error && (
          <div
            className="
              tm:shrink-0 tm:border-b tm:border-divider tm:bg-red/10 tm:px-gutter tm:py-1.5 tm:text-small tm:text-red
            "
          >
            {error}
          </div>
        )}

        <TabsContent
          value="keys"
          className="
            tm:min-h-0 tm:overflow-y-auto
            tm:data-[state=active]:flex tm:data-[state=active]:flex-col
          "
        >
          {keys.length === 0
            ? <ExplorerEmpty icon={<FileKey2 size={26} strokeWidth={1.4} />} text={t('terminal-ui.keychain.empty.keys')} />
            : (
              <>
                {keys.map((key) => (
                  <KeychainRow
                    key={key.id}
                    icon={<KeyRound size={14} strokeWidth={1.6} />}
                    title={key.label}
                    subtitle={`${key.algorithm.toUpperCase()}${key.bits ? ` ${key.bits}` : ''} · ${key.publicKeyFingerprint ?? ''}`}
                    onEdit={() => dialogService.openEditKey(key)}
                    onDelete={() => deleteKey(key)}
                  />
                ))}
              </>
            )}
        </TabsContent>

        <TabsContent
          value="identities"
          className="
            tm:min-h-0 tm:overflow-y-auto
            tm:data-[state=active]:flex tm:data-[state=active]:flex-col
          "
        >
          {identities.length === 0
            ? <ExplorerEmpty icon={<FileKey2 size={26} strokeWidth={1.4} />} text={t('terminal-ui.keychain.empty.identities')} />
            : (
              <>
                {identities.map((identity) => (
                  <KeychainRow
                    key={identity.id}
                    icon={<UserRound size={14} strokeWidth={1.6} />}
                    title={identity.label}
                    subtitle={identity.username}
                    badge={identity.keyId ? t('terminal-ui.keychain.field.key') : (identity.hasPassword ? t('terminal-ui.keychain.field.password') : undefined)}
                    onEdit={() => dialogService.openEditIdentity(identity)}
                    onDelete={() => deleteIdentity(identity)}
                  />
                ))}
              </>
            )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface IKeychainRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: string;
  onEdit: () => void;
  onDelete: () => void;
}

function KeychainRow({ icon, title, subtitle, badge, onEdit, onDelete }: IKeychainRowProps) {
  return (
    <ExplorerItem icon={icon} title={title} subtitle={subtitle} onClick={onEdit}>
      {badge && (
        <span
          className="
            tm:shrink-0 tm:pr-1.5 tm:text-caption tm:text-fg-subtle
            tm:group-hover:hidden
          "
        >
          {badge}
        </span>
      )}
      <div
        className="
          tm:hidden tm:items-center
          tm:group-hover:flex
        "
      >
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
        >
          <Pencil className="tm:size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="tm:hover:bg-red/10 tm:hover:text-red"
        >
          <Trash2 className="tm:size-3.5" />
        </Button>
      </div>
    </ExplorerItem>
  );
}
