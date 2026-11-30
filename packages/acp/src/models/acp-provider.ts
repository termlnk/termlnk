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

/**
 * How an agent is obtained. Mirrors the distribution kinds of the ACP registry
 * (https://agentclientprotocol.com/registry) that Termlnk can install itself,
 * plus plain commands the user installs on their own.
 */
export type ACPProviderDistribution =
  /**
   * npm package installed under the app's agent directory. `bin` is the
   * executable the package declares; the same name is looked up on PATH so a
   * global `npm i -g` install counts as installed.
   */
  | {
    type: 'npm';
    package: string;
    version: string;
    bin: string;
    args?: readonly string[];
  }
  /** PyPI package installed with `uv tool install` under the app's agent directory. */
  | {
    type: 'uv';
    package: string;
    version: string;
    bin: string;
    args?: readonly string[];
  }
  /** Command the user installs themselves, resolved on PATH. */
  | {
    type: 'command';
    command: readonly [string, ...string[]];
  };

/** A launchable ACP agent from the built-in catalog or the registry. */
export interface IACPProviderDescriptor {
  id: string;
  title: string;
  description: string;
  distribution: ACPProviderDistribution;
  env?: Readonly<Record<string, string>>;
  installLink?: string;
  /** Key into the provider icon set; falls back to a letter avatar. */
  iconId?: string;
}

/**
 * An executable on PATH with the provider's bin name that belongs to another
 * npm package, typically a deprecated predecessor of the pinned bridge. It is
 * not launched: it is not the software the provider pins.
 */
export interface IACPForeignExecutable {
  path: string;
  package: string;
  version: string;
}

/** Toolchain Termlnk needs to install a distribution. */
export type ACPInstallToolchain = 'npm' | 'uv';

export type ACPProviderAvailability =
  /**
   * Ready to launch. `managed` = installed by Termlnk under its agent directory;
   * `path` = found on the user's PATH. `command` is the full argv to spawn.
   */
  | {
    state: 'installed';
    origin: 'managed' | 'path';
    command: readonly [string, ...string[]];
    version?: string;
  }
  /** Not installed yet; Termlnk can install it. `error` is the last failed attempt. */
  | { state: 'installable'; error?: string; foreign?: IACPForeignExecutable }
  | { state: 'installing' }
  /**
   * Cannot be launched or installed: the user-installed command is not on PATH,
   * or the toolchain needed to install the package is missing.
   */
  | { state: 'missing'; requires: 'command' | ACPInstallToolchain };

export interface IACPProviderStatus {
  descriptor: IACPProviderDescriptor;
  availability: ACPProviderAvailability;
  /** `builtin` ships with the app; `added` was picked from the registry and can be removed. */
  source: 'builtin' | 'added';
  /**
   * Disabled providers stay configured but drop out of the launch menu. Being on
   * PATH is not consent to appear in it.
   */
  enabled: boolean;
  /** Last successful capability probe, if one has run. */
  capabilities?: IACPProviderCapabilities;
}

export interface IACPProviderCapabilities {
  models: IACPProviderModel[];
  modes: IACPProviderMode[];
  /** Epoch millis of the probe that produced this. */
  probedAt: number;
}

export interface IACPProviderModel {
  id: string;
  name: string;
  /** User-added ids that the agent did not advertise. */
  custom?: boolean;
}

export interface IACPProviderMode {
  id: string;
  name: string;
}
