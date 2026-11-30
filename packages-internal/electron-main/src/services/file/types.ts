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

export interface IFileAtomicReadOptions {

  /**
   * Prevents `readFile` from running in parallel with pending writes in this
   * process (which could yield empty or partial reads). Other processes are not guarded.
   */
  readonly atomic: boolean;
}

export interface IFileAtomicOptions {

  /** Appended to the resource name to create the temp file in the same folder. */
  readonly postfix: string;
}

export interface IFileAtomicWriteOptions {

  /** Write to a temp file in the same folder, then rename it over the target. */
  readonly atomic: IFileAtomicOptions | false;
}

export interface IFileAtomicDeleteOptions {

  /** Rename to a temp resource in the same folder, then delete it. */
  readonly atomic: IFileAtomicOptions | false;
}

export interface IFileOverwriteOptions {
  readonly overwrite: boolean;
}

export interface IFileUnlockOptions {

  /** Writing to a write-locked file throws unless this is set. */
  readonly unlock: boolean;
}

export interface IFileWriteOptions extends IFileOverwriteOptions, IFileUnlockOptions, IFileAtomicWriteOptions {
  readonly create: boolean;
}

export interface IFileOpenForReadOptions {

  /** A hint that the file should be opened for reading only. */
  readonly create: false;
}

export interface IFileOpenForWriteOptions extends IFileUnlockOptions {

  /** A hint that the file should be opened for reading and writing. */
  readonly create: true;
}

export interface IFileDeleteOptions {

  /** Required to delete a non-empty folder. */
  readonly recursive: boolean;

  /** Rename to a temp resource in the same folder, then delete it. Not supported by all providers. */
  readonly atomic: IFileAtomicOptions | false;
}

export type IFileOpenOptions = IFileOpenForReadOptions | IFileOpenForWriteOptions;

export enum FileType {
  Unknown = 0,
  File = 1,
  Directory = 2,

  /** Combined with `File` or `Directory` to describe the link target. */
  SymbolicLink = 64,
}

export enum FilePermission {
  Readonly = 1,
  Locked = 2,
}

export interface IStat {
  readonly type: FileType;
  /** Millis from unix epoch. */
  readonly mtime: number;
  /** Millis from unix epoch. */
  readonly ctime: number;
  readonly size: number;
  readonly permissions?: FilePermission;
}
