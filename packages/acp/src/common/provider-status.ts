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

import type { ACPProviderDistribution, IACPProviderStatus } from '../models/acp-provider';

/** Version the distribution pins; commands run whatever the user installed. */
export function getPinnedVersion(distribution: ACPProviderDistribution): string | undefined {
  return distribution.type === 'command' ? undefined : distribution.version;
}

/** One-line, human-readable form of a distribution (settings, diagnostics). */
export function describeDistribution(distribution: ACPProviderDistribution): string {
  switch (distribution.type) {
    case 'npm':
      return `npm ${distribution.package}@${distribution.version}`;
    case 'uv':
      return `uv ${distribution.package}==${distribution.version}`;
    case 'command':
      return distribution.command.join(' ');
  }
}

/**
 * The installed version differs from the pin. For a managed install that is an
 * update; for a PATH install (often a deprecated predecessor exposing the same
 * bin) installing the pinned version gives a managed copy that takes precedence.
 * A descriptor with a minVersion states compatibility explicitly, so a PATH
 * copy that passed it is the user's choice, not something to replace.
 */
export function hasPendingUpdate(status: IACPProviderStatus): boolean {
  const { availability, descriptor } = status;
  if (availability.state !== 'installed' || !availability.version) {
    return false;
  }
  if (availability.origin === 'path' && descriptor.minVersion) {
    return false;
  }
  const pinned = getPinnedVersion(descriptor.distribution);
  return pinned !== undefined && availability.version !== pinned;
}

/**
 * Launch menu membership. Installable providers stay in it: picking one
 * installs it first, as a separate step from the handshake.
 */
export function isLaunchable(status: IACPProviderStatus): boolean {
  const { state } = status.availability;
  return status.enabled && (state === 'installed' || state === 'installable' || state === 'installing');
}

/** Installed first; stable by title within each group. */
export function compareForMenu(a: IACPProviderStatus, b: IACPProviderStatus): number {
  const rank = (s: IACPProviderStatus) => (s.availability.state === 'installed' ? 0 : 1);
  const delta = rank(a) - rank(b);
  return delta !== 0 ? delta : a.descriptor.title.localeCompare(b.descriptor.title);
}
