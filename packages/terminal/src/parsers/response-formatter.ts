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

const DCS = '\x1BP';
const ST = '\x1B\\';

export function formatXtVersionResponse(name: string, version: string): string {
  return `${DCS}>|${name}(${version})${ST}`;
}

export function formatDecrqssResponse(valid: boolean, setting: string): string {
  if (valid) {
    return `${DCS}1$r${setting}${ST}`;
  }
  return `${DCS}0$r${ST}`;
}

export function formatXtGetTcapResponse(hexName: string, hexValue?: string): string {
  if (hexValue !== undefined) {
    return `${DCS}1+r${hexName}=${hexValue}${ST}`;
  }
  return `${DCS}0+r${hexName}${ST}`;
}

export function encodeHex(str: string): string {
  return Array.from(str)
    .map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('');
}

export function decodeHex(hex: string): string {
  const chars: string[] = [];
  for (let i = 0; i < hex.length; i += 2) {
    chars.push(String.fromCharCode(Number.parseInt(hex.substring(i, i + 2), 16)));
  }
  return chars.join('');
}
