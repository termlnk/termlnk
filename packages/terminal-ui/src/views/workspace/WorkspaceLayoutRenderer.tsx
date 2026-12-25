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

import type { Layout } from 'react-resizable-panels';
import type { IWorkspaceLayoutNode } from '../../models/workspace.model';
import { cn, useDependency } from '@termlnk/design';
import { useCallback, useMemo } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { IWorkspaceService } from '../../services/workspace/workspace.service';
import { WorkspacePane } from './WorkspacePane';

interface IWorkspaceLayoutRendererProps {
  workspaceId: string;
  node: IWorkspaceLayoutNode;
  activeSessionId: string | null;
  magnifiedSessionId: string | null;
  path: number[];
}

export function WorkspaceLayoutRenderer(props: IWorkspaceLayoutRendererProps) {
  const { workspaceId, node, activeSessionId, magnifiedSessionId, path } = props;
  const workspaceService = useDependency(IWorkspaceService);

  const handleLayoutChange = useCallback((layout: Layout) => {
    if (node.type !== 'branch') {
      return;
    }
    const sizes = node.children.map((_, i) => layout[`panel-${i}`] ?? (100 / node.children.length));
    workspaceService.updatePanelSizes(workspaceId, path, sizes);
  }, [workspaceService, workspaceId, path, node]);

  const defaultLayout = useMemo<Layout | undefined>(() => {
    if (node.type !== 'branch') {
      return undefined;
    }
    const layout: Layout = {};
    node.children.forEach((_, i) => {
      layout[`panel-${i}`] = node.sizes[i];
    });
    return layout;
  }, [node]);

  if (node.type === 'leaf') {
    return (
      <WorkspacePane
        workspaceId={workspaceId}
        sessionId={node.sessionId}
        isActive={node.sessionId === activeSessionId}
        isMagnified={node.sessionId === magnifiedSessionId}
      />
    );
  }

  const orientation = node.direction === 'horizontal' ? 'horizontal' : 'vertical';

  return (
    <Group
      id={`ws-${workspaceId}-${path.join('-') || 'root'}`}
      orientation={orientation}
      defaultLayout={defaultLayout}
      onLayoutChange={handleLayoutChange}
      className="tm:flex tm:size-full"
    >
      {node.children.map((child, i) => {
        const panelId = `panel-${i}`;
        return (
          <WorkspacePanelEntry
            key={panelId}
            index={i}
            panelId={panelId}
            orientation={orientation}
            workspaceId={workspaceId}
            childNode={child}
            activeSessionId={activeSessionId}
            magnifiedSessionId={magnifiedSessionId}
            path={[...path, i]}
          />
        );
      })}
    </Group>
  );
}

export interface IWorkspacePanelEntryProps {
  index: number;
  panelId: string;
  orientation: 'horizontal' | 'vertical';
  workspaceId: string;
  childNode: IWorkspaceLayoutNode;
  activeSessionId: string | null;
  magnifiedSessionId: string | null;
  path: number[];
}

function WorkspacePanelEntry(props: IWorkspacePanelEntryProps) {
  const { index, panelId, orientation, workspaceId, childNode, activeSessionId, magnifiedSessionId, path } = props;
  return (
    <>
      {index > 0 && (
        <Separator
          className={cn(
            `
              tm:relative tm:z-10 tm:shrink-0 tm:bg-terminal tm:outline-hidden
              tm:before:absolute tm:before:inset-0 tm:before:bg-divider tm:before:content-['']
              tm:after:absolute tm:after:content-['']
              tm:data-[separator='active']:before:bg-accent
              tm:data-[separator='hover']:before:bg-accent
            `,
            orientation === 'horizontal'
              ? `
                tm:h-full tm:w-px
                tm:after:inset-y-0 tm:after:-left-1 tm:after:w-2.5
              `
              : `
                tm:h-px tm:w-full
                tm:after:inset-x-0 tm:after:-top-1 tm:after:h-2.5
              `
          )}
        />
      )}
      <Panel
        id={panelId}
        minSize={10}
        className="tm:relative tm:h-full"
      >
        <WorkspaceLayoutRenderer
          workspaceId={workspaceId}
          node={childNode}
          activeSessionId={activeSessionId}
          magnifiedSessionId={magnifiedSessionId}
          path={path}
        />
      </Panel>
    </>
  );
}
