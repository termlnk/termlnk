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

import type { Observable } from 'rxjs';
import type { ExtensionPermission } from '../manifest/extension-manifest';
import { createIdentifier, Disposable } from '@termlnk/core';
import { Subject } from 'rxjs';

export type PermissionGrant = 'granted' | 'denied';

/**
 * `not-declared`: the manifest never listed this permission; the host treats
 * this as a hard error to avoid accidental privilege escalation at runtime.
 */
export type PermissionDecision = PermissionGrant | 'not-declared';

export class PermissionNotDeclaredError extends Error {
  constructor(public readonly extensionId: string, public readonly permission: string) {
    super(`Extension "${extensionId}" attempted to use permission "${permission}" that was not declared in its manifest`);
    this.name = 'PermissionNotDeclaredError';
  }
}

export class PermissionDeniedError extends Error {
  constructor(public readonly extensionId: string, public readonly permission: string) {
    super(`Extension "${extensionId}" does not have permission "${permission}"`);
    this.name = 'PermissionDeniedError';
  }
}

/** Declared permissions are granted unless the user revoked them. */
export interface IPermissionService {
  /** Emits the extension id whose declarations or decisions changed. */
  readonly changed$: Observable<string>;

  declare(extensionId: string, permissions: ReadonlyArray<ExtensionPermission>): void;

  clear(extensionId: string): void;

  getDeclared(extensionId: string): ReadonlyArray<ExtensionPermission>;

  check(extensionId: string, permission: ExtensionPermission): PermissionDecision;

  /** Throws `PermissionNotDeclaredError` or `PermissionDeniedError`. */
  require(extensionId: string, permission: ExtensionPermission | ReadonlyArray<ExtensionPermission>): void;

  setDecision(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): void;
}

export const IPermissionService = createIdentifier<IPermissionService>('extension.permission-service');

interface IRecord {
  readonly declared: Set<ExtensionPermission>;
  readonly decisions: Map<ExtensionPermission, PermissionGrant>;
}

export class PermissionService extends Disposable implements IPermissionService {
  private readonly _records = new Map<string, IRecord>();

  private readonly _changed$ = new Subject<string>();
  readonly changed$: Observable<string> = this._changed$.asObservable();

  override dispose(): void {
    super.dispose();
    this._changed$.complete();
    this._records.clear();
  }

  declare(extensionId: string, permissions: ReadonlyArray<ExtensionPermission>): void {
    const record = this._ensureRecord(extensionId);
    for (const p of permissions) {
      record.declared.add(p);
    }
    this._changed$.next(extensionId);
  }

  clear(extensionId: string): void {
    if (this._records.delete(extensionId)) {
      this._changed$.next(extensionId);
    }
  }

  getDeclared(extensionId: string): ReadonlyArray<ExtensionPermission> {
    return [...(this._records.get(extensionId)?.declared ?? [])];
  }

  check(extensionId: string, permission: ExtensionPermission): PermissionDecision {
    const record = this._records.get(extensionId);
    if (!record || !this._matches(record.declared, permission)) {
      return 'not-declared';
    }
    return this._lookupDecision(record.decisions, permission) ?? 'granted';
  }

  require(
    extensionId: string,
    permission: ExtensionPermission | ReadonlyArray<ExtensionPermission>
  ): void {
    const list = Array.isArray(permission) ? permission : [permission as ExtensionPermission];
    for (const p of list) {
      const decision = this.check(extensionId, p);
      if (decision === 'not-declared') {
        throw new PermissionNotDeclaredError(extensionId, p);
      }
      if (decision === 'denied') {
        throw new PermissionDeniedError(extensionId, p);
      }
    }
  }

  setDecision(extensionId: string, permission: ExtensionPermission, decision: PermissionGrant): void {
    const record = this._ensureRecord(extensionId);
    if (record.decisions.get(permission) === decision) {
      return;
    }
    record.decisions.set(permission, decision);
    this._changed$.next(extensionId);
  }

  private _ensureRecord(extensionId: string): IRecord {
    let record = this._records.get(extensionId);
    if (!record) {
      record = { declared: new Set(), decisions: new Map() };
      this._records.set(extensionId, record);
    }
    return record;
  }

  /** `network:domain:*` allows any host. */
  private _matches(declared: Set<ExtensionPermission>, needed: ExtensionPermission): boolean {
    if (declared.has(needed)) {
      return true;
    }
    return needed.startsWith('network:domain:') && declared.has('network:domain:*' as ExtensionPermission);
  }

  private _lookupDecision(
    decisions: Map<ExtensionPermission, PermissionGrant>,
    permission: ExtensionPermission
  ): PermissionGrant | undefined {
    if (decisions.has(permission)) {
      return decisions.get(permission);
    }
    if (permission.startsWith('network:domain:')) {
      return decisions.get('network:domain:*' as ExtensionPermission);
    }
    return undefined;
  }
}
