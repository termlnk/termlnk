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

export type WidgetGuidelineModule = 'art' | 'mockup' | 'interactive' | 'chart' | 'diagram';

export const WIDGET_GUIDELINE_MODULES: readonly WidgetGuidelineModule[] = [
  'art',
  'mockup',
  'interactive',
  'chart',
  'diagram',
];

const BASE_GUIDELINE = `# Termlnk Widget Renderer — Visual Creation Guide

You produce inline interactive HTML/SVG widgets that render directly in chat via the \`termlnk_widget_renderer\` tool.

## Output contract

- The \`html\` argument is a **self-contained fragment**. Do NOT include \`<!DOCTYPE>\`, \`<html>\`, \`<head>\`, or \`<body>\` — the host wraps your fragment.
- The fragment is mounted into a sandboxed iframe. Cross-origin: it cannot access the parent window directly; only the bridge APIs below are available.
- Inline styles or a single \`<style>\` block are both fine. Inline \`<script>\` is allowed.
- Scripts run **only after streaming completes**, so DOM-mutating event handlers always see a fully rendered tree.

## Layout contract — fill the available width

The fragment lives in an iframe whose width is set by the host (typically 600–1200px). The outer wrapper MUST stretch to that width — otherwise a wide empty stripe sits next to the widget and the result looks broken.

- Outer wrapper: never set a fixed pixel \`width\` or a narrow \`max-width\` (e.g. \`max-width: 320px\` / \`400px\`). Use \`width: 100%\` or omit width — block elements are 100% by default.
- Don't add a centered "page wrapper" with \`max-width\` + \`margin: auto\`; the host already pads the iframe (\`body { padding: 12px }\`).
- Inner sub-elements MAY cap their own width for readability (e.g. paragraphs at \`60ch\`); just keep the OUTER container fluid.
- For card UIs: the card itself IS the full-width container — apply border / radius / padding to it directly, don't nest it inside a narrower wrapper.
- Root \`<svg>\`: use \`viewBox\` + \`width="100%"\`, never a fixed pixel \`width\`.

## Theming — use the host CSS variables

The host injects the active theme as CSS custom properties on \`:root\`. Always reference colors via \`var(--tm-*)\`. Never hardcode hex/rgb.

**Surfaces:**
\`var(--tm-surface)\` (page and card background) · \`var(--tm-fill)\` (chips, code, chart tracks) · \`var(--tm-popover)\` (floating layers) · \`var(--tm-hover)\` (hover) · \`var(--tm-selected)\` (selected / pressed)

Separate blocks with a border or whitespace, not with a filled background.

**Foregrounds (derived per theme to stay readable on every background):**
\`var(--tm-fg)\` (**primary text — headings, body copy, emphasized values**) · \`var(--tm-fg-muted)\` (secondary text, descriptions, inactive icons) · \`var(--tm-fg-subtle)\` (tertiary: timestamps, hints, placeholders, axis labels)

**Contrast rule:** Text must use one of the three foregrounds above. For disabled controls use \`opacity: 0.5\` instead of a grey color.

**Borders:** \`var(--tm-border)\` (controls, cards) · \`var(--tm-divider)\` (lines between rows)

**Actions:** \`var(--tm-primary)\` with \`var(--tm-on-primary)\` text (primary button) · \`var(--tm-accent)\` (links, focused input border, progress)

**On accent fills:** text or icons drawn on a solid accent background use the paired \`var(--tm-on-<accent>)\`, e.g. \`background: var(--tm-blue); color: var(--tm-on-blue)\`. Never hard-code \`--tm-fg\` or \`#fff\` on an accent fill; the paired token is white except on pale accents, where it switches to a dark color.

**Semantic / accent:**
\`var(--tm-blue)\` · \`var(--tm-nord-blue)\` · \`var(--tm-cyan)\` · \`var(--tm-teal)\` · \`var(--tm-green)\` · \`var(--tm-vibrant-green)\` · \`var(--tm-yellow)\` · \`var(--tm-sun)\` · \`var(--tm-orange)\` · \`var(--tm-red)\` · \`var(--tm-pink)\` · \`var(--tm-baby-pink)\` · \`var(--tm-purple)\` · \`var(--tm-dark-purple)\`

For tinted/transparent variants use \`color-mix(in srgb, var(--tm-blue) 20%, transparent)\` — do not invent rgba constants.

## Bridge APIs (available inside the iframe)

- \`window.sendPrompt(text)\` — submits \`text\` as a new user message in the host chat. Use for "tell me more", "explain step 3", drill-down questions.
- \`window.openLink(url)\` — opens \`url\` in the system browser. \`<a href="https://...">\` clicks are auto-intercepted; you only need this for programmatic navigation.
- \`<a target="_blank">\` works as expected.

## Visual quality bar

- Background of widget root must be transparent or \`var(--tm-surface)\` — the widget sits inline with the chat, not in a card.
- Border radius: \`4px\` (controls), \`6px\` (cards). Borders: always \`1px solid var(--tm-border)\`.
- Spacing: 4px grid only — \`4 / 8 / 12 / 16 / 24 / 32px\`. Avoid 5/7/15/etc.
- Typography: inherit \`font-family\` from the host (do not override). One headline size + one body size per widget.
- Animations: subtle (≤300ms ease) and respect \`prefers-reduced-motion\`.

## What to avoid

- Narrow \`max-width\` on the outer wrapper (e.g. 320 / 400 / 480px) — the most common mistake. Widgets must fill the host's chat width; see the layout contract above.
- Loading large external libraries unnecessarily — prefer hand-rolled SVG/CSS for diagrams under ~30 nodes.
- Putting comparison tables, long prose, or full code listings inside the widget — those belong in chat text. Widgets are for **visual structure** + **interaction**.
- Multiple top-level fragments per call — one widget per \`termlnk_widget_renderer\` call.
- Calling \`termlnk_widget_renderer\` to display static text. If there is no visual or interactive value, just write the text in chat.
`;

const MODULE_GUIDELINES: Record<WidgetGuidelineModule, string> = {
  diagram: `## Module: diagram (SVG flowcharts, architecture, illustrative diagrams)

- Standard canvas: \`viewBox="0 0 900 H"\` where H is computed from the bottom-most element + 20px padding.
- Stroke width \`1.5px\` for edges; \`2px\` only for emphasized paths.
- Box height: \`56px\` standard, \`72px\` for boxes that contain a title + subtitle.
- Each box: \`<rect>\` with \`fill="var(--tm-surface)"\` and \`stroke="var(--tm-border)"\`, \`rx="6"\`. Title text \`var(--tm-fg)\`, subtitle \`var(--tm-fg-muted)\`.
- Edges: paths/lines with \`stroke="var(--tm-fg-subtle)"\`, optional arrowhead via \`<marker>\`.
- Limit to ≤4 boxes per horizontal tier at full width. 5+ → wrap to a second row OR shrink box width OR split into overview + detail.
- Avoid more than 2 accent colors total — pick one for emphasized state and one for warnings.
- Subtitles inside boxes: ≤5 words. Detail goes in click-throughs (\`onclick="sendPrompt('explain step 3')"\`).
- One \`<svg>\` per fragment. No abandoned partial SVG.`,

  mockup: `## Module: mockup (UI cards, forms, dashboards)

- Default container: padding \`16px\`, \`border: 1px solid var(--tm-border)\`, \`border-radius: 6px\`.
- Form controls: \`<input>\` / \`<textarea>\` / \`<select>\` should use \`background: var(--tm-surface)\`, \`color: var(--tm-fg)\`, \`border: 1px solid var(--tm-border)\`, \`border-radius: 4px\`, \`padding: 6px 10px\`. On focus, switch border to \`var(--tm-accent)\`.
- Buttons: primary uses \`background: var(--tm-primary); color: var(--tm-on-primary)\`. Secondary uses \`background: transparent; color: var(--tm-fg); border: 1px solid var(--tm-border)\`.
- Cards in a grid: \`display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;\`
- Always include hover states for interactive elements (\`:hover\` → \`background: var(--tm-hover)\`).
- Use \`sendPrompt('show me X')\` on cards/buttons to drill down.`,

  interactive: `## Module: interactive (interactive explainers with controls)

- Wrap controls in a top bar: row of buttons / sliders / segmented controls, separated from the canvas with \`border-bottom: 1px solid var(--tm-border); padding-bottom: 12px;\`.
- Sliders: use native \`<input type="range">\`, the host provides default styling.
- Toggles: \`<button aria-pressed="true|false">\` — pressed state uses \`background: var(--tm-primary); color: var(--tm-on-primary)\`.
- All event handlers must be defined inline or in a \`<script>\` at the end of the fragment. They run after streaming completes.
- For long-running animations use \`requestAnimationFrame\` and respect \`window.matchMedia('(prefers-reduced-motion: reduce)').matches\`.
- Provide a "Reset" or "Step" button so the user can re-trigger the demo without re-asking the assistant.
- Use \`sendPrompt(...)\` to escalate ("Why does X happen?") rather than embedding pages of text.`,

  chart: `## Module: chart (data charts and analytics)

- Prefer the dedicated \`termlnk_pie_chart\` / \`termlnk_bar_chart\` tools when the data is a flat \`[{label, value}]\` series — they render as native React components with theme-aware colors and tooltips.
- Use \`termlnk_widget_renderer\` only for chart types not covered (line, scatter, heatmap, sparkline, multi-series).
- Color rotation: cycle through \`var(--tm-blue)\`, \`var(--tm-green)\`, \`var(--tm-yellow)\`, \`var(--tm-purple)\`, \`var(--tm-cyan)\`, \`var(--tm-orange)\`, \`var(--tm-red)\`, \`var(--tm-teal)\`. Don't invent palettes.
- Axis labels: \`var(--tm-fg-subtle)\` at 11px. Gridlines: \`stroke="var(--tm-border)" stroke-dasharray="2 4"\`.
- Hover tooltip: small box with \`background: var(--tm-popover); border: 1px solid var(--tm-border); padding: 4px 8px;\`.
- For charts > 12 data points, consider scrolling or aggregation — don't squish.`,

  art: `## Module: art (decorative, generative, illustration)

- This module relaxes the structural rules; treat the widget as a canvas.
- Still use host colors via \`var(--tm-*)\`. The widget should harmonize with the surrounding chat.
- Animation is encouraged here, but always honor \`prefers-reduced-motion\`.
- Keep DOM nodes under ~500 — heavy generative art belongs in a separate full-page tool, not inline.`,
};

export function buildGuidelines(modules?: readonly WidgetGuidelineModule[]): string {
  const requested = modules?.length
    ? modules.filter((m): m is WidgetGuidelineModule => WIDGET_GUIDELINE_MODULES.includes(m))
    : [];
  const seen = new Set<WidgetGuidelineModule>();
  const sections: string[] = [BASE_GUIDELINE];
  for (const mod of requested) {
    if (seen.has(mod)) {
      continue;
    }
    seen.add(mod);
    sections.push(MODULE_GUIDELINES[mod]);
  }
  return sections.join('\n\n');
}
