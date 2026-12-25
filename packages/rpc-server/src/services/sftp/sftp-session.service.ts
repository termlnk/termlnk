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

import type { Injector } from '@termlnk/core';
import type { ISFTPFileAttrs, ISFTPFileEntry, ISFTPTransferTask } from '@termlnk/rpc';
import type { IHost } from '@termlnk/terminal';
import type { Buffer } from 'node:buffer';
import type { Observable } from 'rxjs';
import type { IHostSocketHandle } from '../ssh/ssh-host-chain.service';
import { posix } from 'node:path';
import { createIdentifier, Disposable, ILogService, Inject, InjectSelf } from '@termlnk/core';
import { HostRepository } from '@termlnk/database';
import { INetworkConfigService } from '@termlnk/network';
import { SFTPSessionStatus, TransferDirection, TransferStatus } from '@termlnk/rpc';
import { getCredentialUsername } from '@termlnk/terminal';
import { filter, Subject, take } from 'rxjs';
import { v4 } from 'uuid';
import { resolveHostWithProxy } from '../proxy/resolve-effective-proxy';
import { ISSHHostChainService } from '../ssh/ssh-host-chain.service';
import { SFTPSession } from './sftp-session';

export interface ISFTPSessionService {
  createSession(hostId: string, options?: { password?: string }): Promise<string>;
  closeSession(sessionId: string): Promise<void>;
  retrySession(sessionId: string, password: string): Promise<void>;
  getSession(sessionId: string): SFTPSession | undefined;

  list(sessionId: string, path: string): Promise<ISFTPFileEntry[]>;
  stat(sessionId: string, path: string): Promise<ISFTPFileAttrs>;
  mkdir(sessionId: string, path: string): Promise<void>;
  rmdir(sessionId: string, path: string): Promise<void>;
  unlink(sessionId: string, path: string): Promise<void>;
  rename(sessionId: string, oldPath: string, newPath: string): Promise<void>;
  chmod(sessionId: string, path: string, mode: number): Promise<void>;
  readFile(sessionId: string, path: string): Promise<Buffer>;
  writeFile(sessionId: string, path: string, data: Buffer): Promise<void>;
  realpath(sessionId: string, path: string): Promise<string>;

  download(sessionId: string, remotePath: string, localPath: string): Promise<string>;
  upload(sessionId: string, localPath: string, remotePath: string): Promise<string>;
  uploadDirectory(sessionId: string, localBasePath: string, remoteBasePath: string, entries: Array<{ absolutePath: string; relativePath: string; isDirectory: boolean }>): Promise<string[]>;
  cancelTransfer(transferId: string): Promise<void>;

  readonly transferProgress$: Observable<ISFTPTransferTask>;
}
export const ISFTPSessionService = createIdentifier<ISFTPSessionService>('rpc-server.sftp-session-service');

export class SFTPSessionService extends Disposable implements ISFTPSessionService {
  private _sessions = new Map<string, SFTPSession>();
  private readonly _transfers = new Map<string, ISFTPTransferTask>();
  private readonly _cancelledTransfers = new Set<string>();
  private readonly _transferProgress$ = new Subject<ISFTPTransferTask>();
  readonly transferProgress$: Observable<ISFTPTransferTask> = this._transferProgress$.asObservable();

  constructor(
    @InjectSelf() private readonly _injector: Injector,
    @Inject(HostRepository) private readonly _hostRepository: HostRepository,
    @INetworkConfigService private readonly _networkConfigService: INetworkConfigService,
    @ISSHHostChainService private readonly _sshHostChainService: ISSHHostChainService,
    @ILogService private readonly _logService: ILogService
  ) {
    super();
  }

  override dispose(): void {
    for (const session of this._sessions.values()) {
      session.close().catch(this._logService.error);
    }
    this._sessions.clear();
    this._transfers.clear();
    this._transferProgress$.complete();
    this._cancelledTransfers.clear();
    super.dispose();
  }

  async createSession(hostId: string, options?: { password?: string }): Promise<string> {
    const sessionId = v4();
    const { password } = options || {};

    const host = await this._hostRepository.getInfoById(hostId);
    if (!host) {
      throw new Error(`Host ${hostId} not found`);
    }
    if (host.type !== 'host') {
      throw new Error(`Host ${hostId} is not a valid host type`);
    }

    const resolvedHost = await resolveHostWithProxy(host as IHost, this._networkConfigService);

    const hostSocket = await this._sshHostChainService.acquireSocket(resolvedHost);

    const initialPassword = password ?? (host.credential?.type === 'password' ? host.credential.password : undefined);

    let session: SFTPSession;
    try {
      session = this._injector.createInstance(SFTPSession, sessionId, hostSocket.socket, hostId, initialPassword);
      if (hostSocket.chain) {
        session.attachHostChain(hostSocket.chain);
      }
    } catch (error) {
      hostSocket.release();
      this._logService.error('[SFTPSessionService] Failed to create session', error);
      throw error instanceof Error ? error : new Error(String(error));
    }

    this._sessions.set(sessionId, session);

    const hostLabel = resolvedHost.label ?? hostId;
    this._logService.debug(`SFTP connecting to ${hostLabel} (${host.addr}:${host.port || 22}) as ${getCredentialUsername(host.credential) || 'unknown'}...`);

    this.disposeWithMe(
      session.status$
        .pipe(
          filter((status) => status === SFTPSessionStatus.CLOSED),
          take(1)
        )
        .subscribe(() => {
          this._sessions.delete(sessionId);
          session.dispose();
        })
    );

    try {
      await this._connect(session, hostSocket, password);
    } catch (error) {
      // The session is already registered: roll back the map entry and socket refcount through
      // the normal close path before rethrowing.
      this._logService.error('[SFTPSessionService] Failed to create connect config', error);
      await session.close();
      throw error instanceof Error ? error : new Error(String(error));
    }

    return sessionId;
  }

  /** Connection failures surface through the session's status$ and event$, not as a rejection. */
  async retrySession(sessionId: string, password: string): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    session.unbindSocket();

    try {
      const host = await this._hostRepository.getInfoById(session.hostId);
      if (host?.type !== 'host') {
        throw new Error(`Host ${session.hostId} not found`);
      }

      const sessionPassword = password || (host.credential?.type === 'password' && host.credential.password);
      if (sessionPassword) {
        session.setPassword(sessionPassword);
      }

      const resolvedHost = await resolveHostWithProxy(host as IHost, this._networkConfigService);
      const hostSocket = await this._sshHostChainService.acquireSocket(resolvedHost);
      if (session.status === SFTPSessionStatus.CLOSED) {
        hostSocket.release();
        return;
      }

      session.rebindSocket(hostSocket.socket);
      if (hostSocket.chain) {
        session.attachHostChain(hostSocket.chain);
      }
      await this._connect(session, hostSocket, password);
    } catch (error) {
      session.markConnectFailed(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /**
   * Chain builds are fire-and-forget and surface failures via `session.markConnectFailed`; a direct
   * connect rejects so the caller can roll back.
   */
  private async _connect(session: SFTPSession, hostSocket: IHostSocketHandle, password: string | undefined): Promise<void> {
    const connecting = hostSocket.connect({
      password,
      isCancelled: () => session.status === SFTPSessionStatus.CLOSED || !session.isBoundTo(hostSocket.socket),
    }).then((config) => {
      if (config) {
        this._logService.debug(`Socket connect requested (timeout=${config.readyTimeout}ms).`);
      }
    });

    if (!hostSocket.chain) {
      await connecting;
      return;
    }

    connecting.catch((err) => {
      if (!session.isBoundTo(hostSocket.socket)) {
        return;
      }
      session.markConnectFailed(err instanceof Error ? err : new Error(String(err)));
    });
  }

  async closeSession(sessionId: string): Promise<void> {
    const session = this._sessions.get(sessionId);
    if (!session) {
      return;
    }
    await session.close();
  }

  getSession(sessionId: string): SFTPSession | undefined {
    return this._sessions.get(sessionId);
  }

  async list(sessionId: string, path: string): Promise<ISFTPFileEntry[]> {
    return this._getSession(sessionId).list(path);
  }

  async stat(sessionId: string, path: string): Promise<ISFTPFileAttrs> {
    return this._getSession(sessionId).stat(path);
  }

  async mkdir(sessionId: string, path: string): Promise<void> {
    return this._getSession(sessionId).mkdir(path);
  }

  async rmdir(sessionId: string, path: string): Promise<void> {
    return this._getSession(sessionId).rmdir(path);
  }

  async unlink(sessionId: string, path: string): Promise<void> {
    return this._getSession(sessionId).unlink(path);
  }

  async rename(sessionId: string, oldPath: string, newPath: string): Promise<void> {
    return this._getSession(sessionId).rename(oldPath, newPath);
  }

  async chmod(sessionId: string, path: string, mode: number): Promise<void> {
    return this._getSession(sessionId).chmod(path, mode);
  }

  async readFile(sessionId: string, path: string): Promise<Buffer> {
    return this._getSession(sessionId).readFile(path);
  }

  async writeFile(sessionId: string, path: string, data: Buffer): Promise<void> {
    return this._getSession(sessionId).writeFile(path, data);
  }

  async realpath(sessionId: string, path: string): Promise<string> {
    return this._getSession(sessionId).realpath(path);
  }

  async download(sessionId: string, remotePath: string, localPath: string): Promise<string> {
    const session = this._getSession(sessionId);
    const transferId = v4();
    const filename = posix.basename(remotePath);

    let totalBytes = 0;
    try {
      const stats = await session.stat(remotePath);
      totalBytes = stats.size;
    } catch {
      // If stat fails, proceed with unknown size
    }

    const task: ISFTPTransferTask = {
      id: transferId,
      sessionId,
      direction: TransferDirection.DOWNLOAD,
      localPath,
      remotePath,
      filename,
      totalBytes,
      transferredBytes: 0,
      status: TransferStatus.PENDING,
    };
    this._transfers.set(transferId, task);
    this._transferProgress$.next({ ...task });

    this._executeTransfer(transferId, session, 'download', remotePath, localPath);

    return transferId;
  }

  async upload(sessionId: string, localPath: string, remotePath: string): Promise<string> {
    const session = this._getSession(sessionId);
    const transferId = v4();
    const filename = posix.basename(remotePath);

    const task: ISFTPTransferTask = {
      id: transferId,
      sessionId,
      direction: TransferDirection.UPLOAD,
      localPath,
      remotePath,
      filename,
      totalBytes: 0,
      transferredBytes: 0,
      status: TransferStatus.PENDING,
    };
    this._transfers.set(transferId, task);
    this._transferProgress$.next({ ...task });

    this._executeTransfer(transferId, session, 'upload', localPath, remotePath);

    return transferId;
  }

  async uploadDirectory(
    sessionId: string,
    localBasePath: string,
    remoteBasePath: string,
    entries: Array<{ absolutePath: string; relativePath: string; isDirectory: boolean }>
  ): Promise<string[]> {
    const session = this._getSession(sessionId);
    const transferIds: string[] = [];

    // Parents before children.
    const dirs = entries.filter((e) => e.isDirectory);
    for (const dir of dirs) {
      const remotePath = `${remoteBasePath}/${dir.relativePath}`;
      try {
        await session.mkdir(remotePath);
      } catch (err: any) {
        // SFTP code 4 (Failure) is what servers return for an existing dir.
        if (err?.code !== 4) {
          this._logService.error(`[SFTPSessionService] mkdir failed: ${remotePath}`, err);
        }
      }
    }

    const files = entries.filter((e) => !e.isDirectory);
    for (const file of files) {
      const remotePath = `${remoteBasePath}/${file.relativePath}`;
      const transferId = await this.upload(sessionId, file.absolutePath, remotePath);
      transferIds.push(transferId);
    }

    return transferIds;
  }

  async cancelTransfer(transferId: string): Promise<void> {
    const task = this._transfers.get(transferId);
    if (!task) {
      return;
    }
    this._cancelledTransfers.add(transferId);
    task.status = TransferStatus.CANCELLED;
    this._transferProgress$.next({ ...task });
  }

  private async _executeTransfer(
    transferId: string,
    session: SFTPSession,
    direction: 'download' | 'upload',
    sourcePath: string,
    destPath: string
  ): Promise<void> {
    const task = this._transfers.get(transferId);
    if (!task) {
      return;
    }

    task.status = TransferStatus.TRANSFERRING;
    this._transferProgress$.next({ ...task });

    try {
      const onProgress = (transferred: number, total: number) => {
        if (this._cancelledTransfers.has(transferId)) {
          return;
        }
        task.transferredBytes = transferred;
        task.totalBytes = total;
        this._transferProgress$.next({ ...task });
      };

      if (direction === 'download') {
        await session.download(sourcePath, destPath, onProgress);
      } else {
        await session.upload(sourcePath, destPath, onProgress);
      }

      if (this._cancelledTransfers.has(transferId)) {
        this._cancelledTransfers.delete(transferId);
        return;
      }

      task.status = TransferStatus.COMPLETED;
      task.transferredBytes = task.totalBytes;
      this._transferProgress$.next({ ...task });
    } catch (err) {
      if (this._cancelledTransfers.has(transferId)) {
        this._cancelledTransfers.delete(transferId);
        return;
      }
      task.status = TransferStatus.FAILED;
      task.error = err instanceof Error ? err.message : String(err);
      this._transferProgress$.next({ ...task });
    }
  }

  private _getSession(sessionId: string): SFTPSession {
    const session = this._sessions.get(sessionId);
    if (!session) {
      throw new Error(`SFTP session ${sessionId} not found`);
    }
    return session;
  }
}
