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

export const segmentedListClass = 'tm:inline-flex tm:w-fit tm:items-center tm:justify-center tm:gap-0.5 tm:rounded-lg tm:bg-fill tm:p-0.5';

export const segmentedItemClass = `
  tm:inline-flex tm:h-segment tm:items-center tm:justify-center tm:gap-1.5 tm:rounded-md tm:px-2.5 tm:text-small
  tm:font-medium tm:whitespace-nowrap tm:text-fg-muted tm:transition-colors
  tm:hover:text-fg
  tm:disabled:pointer-events-none tm:disabled:opacity-50
  tm:data-[state=active]:bg-segment tm:data-[state=active]:text-fg tm:data-[state=active]:shadow-xs
  tm:data-[state=on]:bg-segment tm:data-[state=on]:text-fg tm:data-[state=on]:shadow-xs
  tm:[&_svg]:pointer-events-none tm:[&_svg]:shrink-0
  tm:[&_svg:not([class*='size-'])]:size-3.5
`;
