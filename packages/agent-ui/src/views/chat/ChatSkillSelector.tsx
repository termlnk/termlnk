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

import { ISkillService } from '@termlnk/agent';
import { LocaleService } from '@termlnk/core';
import { Button, Checkbox, cn, HoverPanel, HoverPanelBody, HoverPanelContent, HoverPanelFooter, HoverPanelHeader, HoverPanelTrigger, useDependency } from '@termlnk/design';
import { Loader2, UserRound, Wand2 } from 'lucide-react';
import { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { useSessionSelection } from './use-session-selection';

type ChatSkillSource = 'builtin' | 'project' | 'user' | 'extension' | 'marketplace';

interface IChatSelectableSkill {
  id: string;
  name: string;
  description: string;
  source: ChatSkillSource;
}

const SOURCE_ORDER: Record<ChatSkillSource, number> = {
  builtin: 0,
  project: 1,
  user: 2,
  extension: 3,
  marketplace: 4,
};

function sortSkills(skills: IChatSelectableSkill[]): IChatSelectableSkill[] {
  return [...skills].sort((a, b) => {
    const sourceDelta = SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source];
    if (sourceDelta !== 0) {
      return sourceDelta;
    }
    return a.name.localeCompare(b.name);
  });
}

export function ChatSkillSelector() {
  const skillService = useDependency(ISkillService);
  const localeService = useDependency(LocaleService);

  const [skills, setSkills] = useState<IChatSelectableSkill[]>([]);

  const loadSkills = useCallback(async () => {
    const enabled = await skillService.getEnabled();
    const withDescriptions = await Promise.all(
      enabled.map(async (skill) => {
        let description = '';
        try {
          const content = await skillService.getContent(skill.id);
          const fm = content.match(/^---\s*\n([\s\S]*?)\n---/);
          if (fm) {
            const desc = fm[1].match(/^description:\s*(.+)$/m);
            if (desc) {
              description = desc[1].trim();
            }
          }
        } catch {}
        return { ...skill, description };
      })
    );
    startTransition(() => {
      setSkills(sortSkills(withDescriptions));
    });
  }, [skillService]);

  useEffect(() => {
    void loadSkills();
    const sub = skillService.onChanged$().subscribe(() => {
      void loadSkills();
    });
    return () => sub.unsubscribe();
  }, [loadSkills, skillService]);

  const availableSkillIds = useMemo(() => skills.map((skill) => skill.id), [skills]);
  const {
    currentSessionId,
    isSaving,
    selectedIdSet: selectedSkillIdSet,
    selectedCount,
    toggle: handleSkillToggle,
    selectAll: handleSelectAll,
    clearAll: handleClearAll,
  } = useSessionSelection('skills', availableSkillIds);
  const triggerCountLabel = selectedCount > 99 ? '99+' : String(selectedCount);

  return (
    <HoverPanel>
      <HoverPanelTrigger asChild>
        <Button
          variant="ghost"
          size="icon-xs"
          className={cn(
            'tm:relative tm:flex tm:size-7 tm:text-fg-muted tm:transition-colors'
          )}
          title={localeService.t('agent-ui.chat.skills')}
          aria-label={localeService.t('agent-ui.chat.skills')}
        >
          <Wand2 />
          {selectedCount > 0 && (
            <span
              className="
                tm:absolute tm:-top-1 tm:-right-1.5 tm:flex tm:h-3 tm:min-w-3 tm:items-center tm:justify-center
                tm:rounded-full tm:bg-blue tm:px-0.5 tm:text-badge tm:text-on-blue
              "
            >
              {triggerCountLabel}
            </span>
          )}
        </Button>
      </HoverPanelTrigger>

      <HoverPanelContent
        side="top"
        align="start"
        className="tm:min-h-87 tm:w-62 tm:min-w-62 tm:border-border tm:p-0 tm:shadow-md"
      >
        <HoverPanelHeader
          className={`
            tm:grid tm:max-h-70 tm:min-h-10 tm:grid-cols-[minmax(0,1fr)_auto] tm:items-center tm:gap-x-1 tm:gap-y-1.5
            tm:px-3 tm:py-1.5 tm:select-none
          `}
        >
          <div className="tm:flex tm:min-w-0 tm:items-center tm:gap-1">
            <div
              className="tm:flex tm:size-4 tm:shrink-0 tm:items-center tm:justify-center tm:text-fg-muted"
            >
              <Wand2 className="tm:size-3" />
            </div>
            <div className="tm:min-w-0">
              <div className="tm:text-small tm:font-semibold tm:text-fg">
                {localeService.t('agent-ui.chat.skills')}
              </div>
            </div>
          </div>

          <div className="tm:flex tm:items-center tm:gap-1.5">
            <Button
              variant="ghost"
              size="xs"
              className="
                tm:h-auto tm:px-0 tm:text-caption tm:font-normal tm:text-fg-muted
                tm:hover:bg-transparent tm:hover:text-fg
              "
              onClick={handleSelectAll}
              disabled={skills.length === 0 || selectedCount === skills.length}
            >
              {localeService.t('agent-ui.chat.skills-select-all')}
            </Button>
            <span className="tm:text-caption tm:text-border">|</span>
            <Button
              variant="ghost"
              size="xs"
              className="
                tm:h-auto tm:px-0 tm:text-caption tm:font-normal tm:text-fg-muted
                tm:hover:bg-transparent tm:hover:text-fg
              "
              onClick={handleClearAll}
              disabled={skills.length === 0 || selectedCount === 0}
            >
              {localeService.t('agent-ui.chat.skills-clear-all')}
            </Button>
          </div>
          <div className="tm:col-span-2 tm:text-caption/3.5 tm:text-fg-muted">
            {localeService.t('agent-ui.chat.skills-hint')}
          </div>
        </HoverPanelHeader>

        <HoverPanelBody className="tm:max-h-88 tm:min-h-55">
          {skills.length === 0
            ? (
              <div
                className="
                  tm:flex tm:flex-col tm:items-center tm:justify-center tm:gap-2 tm:px-3.5 tm:py-8 tm:text-center
                  tm:select-none
                "
              >
                <div className="tm:text-caption tm:font-medium tm:text-fg">
                  {localeService.t('agent-ui.chat.skills-empty')}
                </div>
                <div className="tm:max-w-52 tm:text-caption/4 tm:text-fg-muted">
                  {localeService.t('agent-ui.chat.skills-empty-hint')}
                </div>
              </div>
            )
            : (
              <div className="tm:flex tm:flex-col">
                <div
                  className="
                    tm:flex tm:items-center tm:gap-1 tm:px-3.5 tm:py-1.5 tm:text-caption tm:font-medium tm:text-fg-muted
                    tm:select-none
                  "
                >
                  <UserRound className="tm:size-3" />
                  <span>{localeService.t('agent-ui.chat.skills-personal')}</span>
                </div>
                {skills.map((skill, index) => {
                  const checkboxId = `chat-skill-selector-${skill.id}`;
                  const isChecked = selectedSkillIdSet.has(skill.id);

                  return (
                    <label
                      key={skill.id}
                      htmlFor={checkboxId}
                      className={cn(
                        `
                          tm:flex tm:items-start tm:gap-2 tm:px-3.5 tm:py-1.5 tm:transition-colors
                          tm:hover:bg-one-bg2
                        `,
                        {
                          'tm:border-t tm:border-border': index > 0,
                        }
                      )}
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={isChecked}
                        onCheckedChange={(checked) => handleSkillToggle(skill.id, checked === true)}
                        className={cn(`
                          tm:mt-0.5 tm:size-3.5 tm:rounded-sm tm:border-border
                          tm:[&_svg]:size-2.5
                        `, {
                          'tm:data-[state=checked]:border-blue tm:data-[state=checked]:bg-blue': isChecked,
                        })}
                      />
                      <div className="tm:min-w-0 tm:flex-1">
                        <div className="tm:flex tm:items-center tm:gap-2">
                          <span
                            className="tm:min-w-0 tm:flex-1 tm:truncate tm:text-caption tm:font-semibold tm:text-fg"
                          >
                            {skill.name}
                          </span>
                        </div>
                        <div className="tm:mt-0.5 tm:truncate tm:text-caption tm:text-fg-muted">
                          {skill.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
        </HoverPanelBody>

        <HoverPanelFooter
          className="tm:justify-start tm:border-t tm:border-border tm:px-3.5 tm:py-1.5"
        >
          <div className="tm:flex tm:items-center tm:gap-1.5 tm:text-caption tm:text-fg-muted">
            {isSaving && <Loader2 className="tm:size-2.5 tm:animate-spin" />}
            <span>
              {isSaving
                ? localeService.t('agent-ui.chat.skills-saving')
                : localeService.t(
                  currentSessionId
                    ? 'agent-ui.chat.skills-session-hint'
                    : 'agent-ui.chat.skills-session-hint-new'
                )}
            </span>
          </div>
        </HoverPanelFooter>
      </HoverPanelContent>
    </HoverPanel>
  );
}
