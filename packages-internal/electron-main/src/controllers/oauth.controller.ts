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

import { IAuthService } from '@termlnk/auth';
import { Disposable, ILogService, Inject, Injector, Quantity } from '@termlnk/core';
import { IDeepLinkRouterService } from '@termlnk/rpc-server';

/**
 * Drives `IAuthService.loginWithGoogle` with the relay code from `termlnk://auth/callback?relayCode=…`.
 * IAuthService is resolved lazily per callback: it is unbound without `cloudBaseUrl`, and late
 * resolution decouples construction order from AuthCorePlugin.
 */
export class OAuthController extends Disposable {
  constructor(
    @IDeepLinkRouterService private readonly _router: IDeepLinkRouterService,
    @ILogService private readonly _logService: ILogService,
    @Inject(Injector) private readonly _injector: Injector
  ) {
    super();
    this.disposeWithMe(
      this._router.route('auth').subscribe((url) => this._handle(url))
    );
  }

  private _handle(url: string): void {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return;
    }
    // The router guarantees host === 'auth'; still gate on the path so a future
    // termlnk://auth/<other> route is not mistaken for the OAuth callback.
    if (parsed.pathname !== '/callback') {
      return;
    }
    const error = parsed.searchParams.get('error');
    if (error) {
      this._logService.warn(`[OAuthController] google sign-in failed: ${error}`);
      return;
    }
    const relayCode = parsed.searchParams.get('relayCode');
    if (!relayCode) {
      return;
    }
    const authService = this._injector.get(IAuthService, Quantity.OPTIONAL);
    if (!authService) {
      this._logService.warn('[OAuthController] received OAuth callback but cloud auth is not configured');
      return;
    }
    void authService.loginWithGoogle(relayCode).catch((err) => {
      this._logService.warn('[OAuthController] loginWithGoogle failed:', err);
    });
  }
}
