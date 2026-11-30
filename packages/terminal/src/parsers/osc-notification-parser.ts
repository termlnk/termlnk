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

import type { ICreateNotificationParams } from '@termlnk/core';

export type OscNotificationType = 9 | 99 | 777;

export interface IOscNotificationResult {
  success: boolean;
  params?: ICreateNotificationParams;
  error?: string;
}

const DEFAULT_TERMINAL_NOTIFICATION: Required<Pick<ICreateNotificationParams, 'source' | 'type' | 'priority'>> = {
  source: 'terminal',
  type: 'info',
  priority: 'normal',
};

function createResult(
  title: string,
  body: string,
  priority?: ICreateNotificationParams['priority']
): IOscNotificationResult {
  return {
    success: true,
    params: {
      title,
      body,
      ...DEFAULT_TERMINAL_NOTIFICATION,
      ...(priority && { priority }),
    },
  };
}

function createError(error: string): IOscNotificationResult {
  return { success: false, error };
}

/** ConEmu OSC 9 subcommand range (1-12); only 2 (show message) is a notification. */
const CONEMU_MIN_SUBCOMMAND = 1;
const CONEMU_MAX_SUBCOMMAND = 12;

/**
 * Following Ghostty: data starting with a ConEmu subcommand (1-12) followed by
 * ';' is ConEmu, otherwise iTerm2-style plain text.
 *
 * @see https://conemu.github.io/en/AnsiEscapeCodes.html#ConEmu_specific_OSC
 */
function parseOsc9(data: string): IOscNotificationResult {
  const normalized = data?.trim();

  if (!normalized) {
    return createError('Empty OSC 9 data');
  }

  const semiIndex = normalized.indexOf(';');
  if (semiIndex > 0) {
    const prefix = normalized.substring(0, semiIndex);
    const subcommand = Number.parseInt(prefix, 10);
    if (
      prefix === String(subcommand)
      && subcommand >= CONEMU_MIN_SUBCOMMAND
      && subcommand <= CONEMU_MAX_SUBCOMMAND
    ) {
      return parseOsc9ConEmu(subcommand, normalized.substring(semiIndex + 1));
    }
  }

  const bareSubcommand = Number.parseInt(normalized, 10);
  if (
    normalized === String(bareSubcommand)
    && bareSubcommand >= CONEMU_MIN_SUBCOMMAND
    && bareSubcommand <= CONEMU_MAX_SUBCOMMAND
  ) {
    return createError(`Ignored ConEmu OSC 9 subcommand without payload: ${bareSubcommand}`);
  }

  return createResult('Terminal Notification', normalized);
}

function parseOsc9ConEmu(subcommand: number, payload: string): IOscNotificationResult {
  if (subcommand === 2) {
    const message = payload.trim();
    if (!message) {
      return createError('Empty ConEmu notification message');
    }
    return createResult('Terminal Notification', message);
  }

  return createError(`Ignored ConEmu OSC 9 subcommand: ${subcommand}`);
}

/** Format: ESC ] 777 ; notify ; title ; body BEL */
function parseOsc777(data: string): IOscNotificationResult {
  const parts = data.split(';');

  if (parts.length < 2) {
    return createError('Invalid OSC 777 format: insufficient parts');
  }

  const [subcommand, titlePart, ...bodyParts] = parts;

  if (subcommand !== 'notify') {
    return createError(`Unsupported OSC 777 subcommand: ${subcommand}`);
  }

  const title = titlePart?.trim() || 'Terminal Notification';
  const body = bodyParts.join(';').trim();

  return createResult(title, body);
}

/**
 * Kitty's protocol spreads a notification over multiple sequences; this only
 * handles the single-sequence `title ; body` and key-value forms.
 */
function parseOsc99(data: string): IOscNotificationResult {
  const kvResult = parseOsc99KeyValue(data);
  if (kvResult.success) {
    return kvResult;
  }

  const parts = data.split(';');

  if (parts.length >= 2) {
    const title = parts[0].trim() || 'Terminal Notification';
    const body = parts.slice(1).join(';').trim();
    return createResult(title, body);
  }

  return createResult('Terminal Notification', data.trim());
}

/** Example: i=1:d=0:title=Hello World */
function parseOsc99KeyValue(data: string): IOscNotificationResult {
  if (!data.includes('=') || !data.includes(':')) {
    return createError('Not a key-value format');
  }

  const params = parseKeyValuePairs(data);

  const title = params.title || params.t || '';
  let body = params.body || params.b || params.message || params.m || '';

  if (!title && !body) {
    body = extractContentAfterLastColon(data);
  }

  const priority = parsePriority(params.urgency || params.u);

  return createResult(title || 'Terminal Notification', body, priority);
}

function parseKeyValuePairs(data: string): Record<string, string> {
  const params: Record<string, string> = {};
  const parts = data.split(':');

  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex > 0) {
      const key = part.substring(0, eqIndex).trim();
      const value = part.substring(eqIndex + 1).trim();
      params[key] = value;
    }
  }

  return params;
}

function extractContentAfterLastColon(data: string): string {
  const lastColon = data.lastIndexOf(':');
  if (lastColon <= 0) {
    return '';
  }

  const afterLastColon = data.substring(lastColon + 1).trim();
  const contentMatch = afterLastColon.match(/^[^=]+=(.+)$/);
  return contentMatch?.[1] || afterLastColon;
}

function parsePriority(urgency: string | undefined): ICreateNotificationParams['priority'] {
  if (urgency === 'critical' || urgency === 'high') {
    return 'urgent';
  }
  if (urgency === 'low') {
    return 'low';
  }
  return 'normal';
}

export function parseOscNotification(
  oscNumber: number,
  data: string
): IOscNotificationResult {
  switch (oscNumber) {
    case 9:
      return parseOsc9(data);
    case 99:
      return parseOsc99(data);
    case 777:
      return parseOsc777(data);
    default:
      return createError(`Unsupported OSC number: ${oscNumber}`);
  }
}

export function isOscNotification(oscNumber: number): boolean {
  return oscNumber === 9 || oscNumber === 99 || oscNumber === 777;
}

export function createOscNotificationHandler(
  onNotification: (params: ICreateNotificationParams) => void
): (data: string) => boolean {
  return (data: string) => {
    const result = parseOscNotification(9, data);
    if (result.success && result.params) {
      onNotification(result.params);
      return true;
    }
    return false;
  };
}

export function registerOscNotificationHandlers(
  terminal: { parser: { registerOscHandler: (id: number, callback: (data: string) => boolean) => { dispose: () => void } } },
  onNotification: (params: ICreateNotificationParams, oscNumber: number) => void
): Array<{ dispose: () => void }> {
  const disposables: Array<{ dispose: () => void }> = [];
  const oscNumbers: OscNotificationType[] = [9, 99, 777];

  for (const oscNumber of oscNumbers) {
    const disposable = terminal.parser.registerOscHandler(oscNumber, (data: string) => {
      const result = parseOscNotification(oscNumber, data);
      if (result.success && result.params) {
        onNotification(result.params, oscNumber);
        return true;
      }
      return false;
    });

    disposables.push(disposable);
  }

  return disposables;
}
