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

import type { ITheme } from '@termlnk/themes';
import { deriveSemanticColors } from '@termlnk/themes';

export interface IThemePreviewProps {
  theme: ITheme;
}

export function ThemePreview({ theme }: IThemePreviewProps) {
  const { base_30, base_16 } = theme;
  const semantic = deriveSemanticColors(theme);

  return (
    <div
      className="tm:overflow-hidden tm:rounded-lg tm:border"
      style={{
        backgroundColor: base_30.black,
        borderColor: semantic.border,
      }}
    >
      <div
        className="tm:flex tm:items-center tm:gap-2 tm:px-3 tm:py-2"
        style={{ backgroundColor: base_30.black }}
      >
        <div className="tm:flex tm:gap-1.5">
          <div className="tm:size-3 tm:rounded-full" style={{ backgroundColor: base_30.red }} />
          <div className="tm:size-3 tm:rounded-full" style={{ backgroundColor: base_30.yellow }} />
          <div className="tm:size-3 tm:rounded-full" style={{ backgroundColor: base_30.green }} />
        </div>
        <span className="tm:flex-1 tm:text-center tm:text-small" style={{ color: semantic.fgSubtle }}>
          {theme.name}
        </span>
      </div>

      <div className="tm:space-y-3 tm:p-4">
        <div
          className="tm:rounded-sm tm:p-3 tm:font-mono tm:text-body"
          style={{ backgroundColor: base_30.one_bg }}
        >
          <div>
            <span style={{ color: base_16.base0E }}>const</span>
            {' '}
            <span style={{ color: base_16.base08 }}>theme</span>
            {' '}
            <span style={{ color: base_16.base05 }}>=</span>
            {' '}
            <span style={{ color: base_16.base0B }}>
              &quot;
              {theme.name}
              &quot;
            </span>
            <span style={{ color: base_16.base05 }}>;</span>
          </div>
          <div>
            <span style={{ color: base_16.base0D }}>console</span>
            <span style={{ color: base_16.base05 }}>.</span>
            <span style={{ color: base_16.base0D }}>log</span>
            <span style={{ color: base_16.base05 }}>(</span>
            <span style={{ color: base_16.base08 }}>theme</span>
            <span style={{ color: base_16.base05 }}>);</span>
          </div>
          <div style={{ color: base_16.base03 }}>
            {'// '}
            {theme.type === 'dark' ? 'Dark theme' : 'Light theme'}
          </div>
        </div>

        <div className="tm:flex tm:flex-wrap tm:gap-2">
          <button
            className="tm:rounded-sm tm:px-3 tm:py-1.5 tm:text-body"
            style={{
              backgroundColor: base_30.blue,
              color: semantic.on.blue,
            }}
          >
            Primary
          </button>
          <button
            className="tm:rounded-sm tm:px-3 tm:py-1.5 tm:text-body"
            style={{
              backgroundColor: base_30.one_bg2,
              color: semantic.fg,
            }}
          >
            Secondary
          </button>
          <button
            className="tm:rounded-sm tm:px-3 tm:py-1.5 tm:text-body"
            style={{
              backgroundColor: base_30.red,
              color: semantic.on.red,
            }}
          >
            Danger
          </button>
        </div>

        <div className="tm:flex tm:gap-1">
          {[
            base_30.red,
            base_30.orange,
            base_30.yellow,
            base_30.green,
            base_30.cyan,
            base_30.blue,
            base_30.purple,
            base_30.pink,
          ].map((color, i) => (
            <div
              key={i}
              className="
                tm:h-4 tm:flex-1
                tm:first:rounded-l
                tm:last:rounded-r
              "
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
