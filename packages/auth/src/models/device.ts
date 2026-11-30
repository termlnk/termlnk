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

// `id` is the refresh-token jti (not a secret); it changes on each refresh, while
// `deviceName` and `createdAt` survive rotation.
export interface IDevice {
  readonly id: string;
  // Reported by the client at login (defaults to os.hostname()); null on legacy clients.
  readonly deviceName: string | null;
  readonly userAgent: string | null;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly expiresAt: string;
  // The device that issued the current request.
  readonly isCurrent: boolean;
}
