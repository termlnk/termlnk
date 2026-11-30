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

import { createIdentifier } from '@termlnk/core';

/**
 * Application shell running this UI, distinct from IPlatformService (the OS). Consumers inject it
 * with `Quantity.OPTIONAL`; absent means `electron`.
 */
export type HostEnvironment = 'electron' | 'web' | 'mobile';

export interface IHostEnvironmentService {
  readonly host: HostEnvironment;
}

export const IHostEnvironmentService = createIdentifier<IHostEnvironmentService>('ui.host-environment-service');

export class ElectronHostEnvironmentService implements IHostEnvironmentService {
  readonly host: HostEnvironment = 'electron';
}

export class WebHostEnvironmentService implements IHostEnvironmentService {
  readonly host: HostEnvironment = 'web';
}

export class MobileHostEnvironmentService implements IHostEnvironmentService {
  readonly host: HostEnvironment = 'mobile';
}
