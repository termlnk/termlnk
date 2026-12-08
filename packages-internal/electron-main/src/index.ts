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

export { ELECTRON_MAIN_PLUGIN_CONFIG_KEY } from './controllers/config.schema';
export type { IElectronMainConfig } from './controllers/config.schema';
export type { DesktopAppRouter } from './controllers/rpc.controller';
export { ELECTRON_MAIN_PLUGIN_NAME, ElectronMainPlugin } from './plugin';
export { FileDialogService } from './services/file-dialog/file-dialog.service';
export { createSafeStorageCipher } from './services/secret-cipher/safe-storage.cipher';
export type { ISafeStorageCipherOptions } from './services/secret-cipher/safe-storage.cipher';
export { MockUpdaterService } from './services/updater/mock-updater.service';
