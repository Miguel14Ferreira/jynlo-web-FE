import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom, timeout } from 'rxjs';
import { AuthenticationService } from '../services/authethication.service';

/**
 * Signed-in people open Jynlo straight in their feed (like the app); visitors
 * and search engines still get the public home page (with About and Contact).
 * Someone whose short access token has expired but who still has a session is
 * refreshed first, so typing jynlosports.com takes them to the feed too.
 * Visitors with no session never wait on the network.
 */
export const homeRedirectGuard: CanActivateFn = async () => {
  const auth = inject(AuthenticationService);
  const router = inject(Router);
  if (auth.isLoggedIn()) return router.createUrlTree(['/menu/feed']);
  if (typeof localStorage === 'undefined' || !localStorage.getItem('t')) return true;
  try {
    const refreshed = await firstValueFrom(auth.refreshSession().pipe(timeout(4000)));
    return refreshed?.token ? router.createUrlTree(['/menu/feed']) : true;
  } catch {
    return true;
  }
};
