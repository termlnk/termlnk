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

import { ILogService } from '@termlnk/core';
import { useDependency } from '@termlnk/design';
import { IChatSessionService } from '@termlnk/rpc-client';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';

type SessionSelectionKind = 'tools' | 'skills';

const SESSION_FIELD: Record<SessionSelectionKind, string> = {
  tools: 'selectedToolIds',
  skills: 'selectedSkillIds',
};

export interface ISessionSelection {
  currentSessionId: string | null;
  isSaving: boolean;
  selectedIdSet: ReadonlySet<string>;
  selectedCount: number;
  toggle: (id: string, checked: boolean) => void;
  selectAll: () => void;
  clearAll: () => void;
}

function readSelectedIds(session: any, field: string): string[] | null {
  if (!session || !Array.isArray(session[field])) {
    return null;
  }
  return session[field].filter((id: unknown): id is string => typeof id === 'string');
}

// A session without a stored selection (null) means every available id is selected.
export function useSessionSelection(kind: SessionSelectionKind, availableIds: string[]): ISessionSelection {
  const chatSessionService = useDependency(IChatSessionService);
  const logService = useDependency(ILogService);
  const currentSessionIdRef = useRef<string | null>(null);
  // undefined = no write in flight; otherwise the optimistic value being saved.
  const pendingIdsRef = useRef<string[] | undefined>(undefined);
  const loadVersionRef = useRef(0);

  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [sessionSelectedIds, setSessionSelectedIds] = useState<string[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadSessionSelection = useCallback(async (sessionId: string | null) => {
    const loadVersion = ++loadVersionRef.current;

    if (!sessionId) {
      pendingIdsRef.current = undefined;
      startTransition(() => setSessionSelectedIds(null));
      return;
    }

    try {
      const session = await chatSessionService.getSession(sessionId);
      if (loadVersionRef.current !== loadVersion) {
        return;
      }
      const next = readSelectedIds(session, SESSION_FIELD[kind]);
      // A freshly created session may not have the in-flight selection yet.
      if (pendingIdsRef.current !== undefined && next === null) {
        return;
      }
      pendingIdsRef.current = undefined;
      startTransition(() => setSessionSelectedIds(next));
    } catch {
      if (loadVersionRef.current !== loadVersion || pendingIdsRef.current !== undefined) {
        return;
      }
      startTransition(() => setSessionSelectedIds(null));
    }
  }, [chatSessionService, kind]);

  useEffect(() => {
    const currentSessionSub = chatSessionService.currentSessionId$.subscribe((sessionId) => {
      currentSessionIdRef.current = sessionId;
      startTransition(() => setCurrentSessionId(sessionId));
      void loadSessionSelection(sessionId);
    });

    const sessionSub = chatSessionService.sessions$.subscribe((event) => {
      if (event.sessionId !== currentSessionIdRef.current) {
        return;
      }
      if (event.type === 'delete') {
        currentSessionIdRef.current = null;
        pendingIdsRef.current = undefined;
        startTransition(() => {
          setCurrentSessionId(null);
          setSessionSelectedIds(null);
        });
        return;
      }
      void loadSessionSelection(currentSessionIdRef.current);
    });

    return () => {
      currentSessionSub.unsubscribe();
      sessionSub.unsubscribe();
    };
  }, [chatSessionService, loadSessionSelection]);

  const selectedIds = useMemo(() => {
    if (sessionSelectedIds === null) {
      return availableIds;
    }
    const availableIdSet = new Set(availableIds);
    return sessionSelectedIds.filter((id) => availableIdSet.has(id));
  }, [availableIds, sessionSelectedIds]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const persist = useCallback(async (nextIds: string[]) => {
    const previous = sessionSelectedIds;

    pendingIdsRef.current = nextIds;
    startTransition(() => setSessionSelectedIds(nextIds));
    setIsSaving(true);

    try {
      let sessionId = currentSessionIdRef.current;
      if (!sessionId) {
        sessionId = await chatSessionService.newSession();
        currentSessionIdRef.current = sessionId;
        startTransition(() => setCurrentSessionId(sessionId));
      }
      if (kind === 'tools') {
        await chatSessionService.setSelectedTools(sessionId, nextIds);
      } else {
        await chatSessionService.setSelectedSkills(sessionId, nextIds);
      }
      pendingIdsRef.current = undefined;
    } catch (error) {
      logService.error(`[useSessionSelection] Failed to persist selected ${kind}:`, error);
      pendingIdsRef.current = undefined;
      startTransition(() => setSessionSelectedIds(previous));
    } finally {
      setIsSaving(false);
    }
  }, [chatSessionService, kind, logService, sessionSelectedIds]);

  const toggle = useCallback((id: string, checked: boolean) => {
    const next = new Set(selectedIdSet);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    void persist(availableIds.filter((availableId) => next.has(availableId)));
  }, [availableIds, persist, selectedIdSet]);

  const selectAll = useCallback(() => {
    void persist(availableIds);
  }, [availableIds, persist]);

  const clearAll = useCallback(() => {
    void persist([]);
  }, [persist]);

  return {
    currentSessionId,
    isSaving,
    selectedIdSet,
    selectedCount: selectedIds.length,
    toggle,
    selectAll,
    clearAll,
  };
}
