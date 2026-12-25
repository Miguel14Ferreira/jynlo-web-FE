import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { AppRoutingModule } from './app-routing.module';
import { GuestOnlyGuard } from './guard/guest-only.guard';
import { AuthenticationGuard } from './guard/authentication.guard';
import { CreateaccountComponent } from './pages/createaccount/createaccount.component';
import { GoogleOnboardingComponent } from './pages/google-onboarding/google-onboarding.component';

describe('Account creation route protection', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AppRoutingModule] });
  });

  it('protects both email and Google registration screens with the guest-only guard', () => {
    const routes = TestBed.inject(Router).config;
    const email = routes.find(route => route.path === 'login/registerNewUser');
    const google = routes.find(route => route.path === 'login/google/complete-profile');

    // Both screens are loaded on demand to keep the first download small.
    expect(email?.loadComponent).toBeDefined();
    expect(email?.canActivate).toContain(GuestOnlyGuard);
    expect(google?.loadComponent).toBeDefined();
    expect(google?.canActivate).toContain(GuestOnlyGuard);
  });
  it('loads the public game preview and the account screens on demand', async () => {
    const routes = TestBed.inject(Router).config;
    // The game's public view lives on the game page itself; /sessions/:id only redirects there.
    const publicGame = routes.find(item => item.path === 'menu/events/:id' && !!item.canMatch);
    expect(publicGame?.loadComponent).toBeDefined();
    expect(routes.find(item => item.path === 'sessions/:id')?.redirectTo).toBeDefined();
    for (const path of ['menu/profile', 'contact', 'about', 'login/MFAauthentication']) {
      const route = routes.find(item => item.path === path);
      expect(route?.component).withContext(path).toBeUndefined();
      expect(route?.loadComponent).withContext(path).toBeDefined();
    }
    const email = routes.find(route => route.path === 'login/registerNewUser');
    expect(await (email!.loadComponent as () => Promise<unknown>)()).toBe(CreateaccountComponent);
    const google = routes.find(route => route.path === 'login/google/complete-profile');
    expect(await (google!.loadComponent as () => Promise<unknown>)()).toBe(GoogleOnboardingComponent);
  });
  it('guards the unified message center and loads its dedicated screen lazily', () => {
    const route = TestBed.inject(Router).config.find(item => item.path === 'menu/messages');
    expect(route?.canActivate).toContain(AuthenticationGuard);
    expect(route?.loadComponent).toBeDefined();
  });
  it('opens invitations and shared links on the one game page', async () => {
    // A visitor who is not signed in (other specs may leave a token behind).
    localStorage.removeItem('t');
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/sessions/42?guest=abc');
    expect(router.url).toBe('/menu/events/42?guest=abc');
  });
  it('short share links /s/… open the right page on jynlosports.com', () => {
    const router = TestBed.inject(Router);
    const cases: Array<[string, string, Record<string, string>, Record<string, string>, string]> = [
      ['s/sessions/:id', 'id', { id: '42' }, { guest: 'abc' }, '/menu/events/42?guest=abc'],
      ['s/posts/:id', 'id', { id: '7' }, {}, '/menu/feed?post=7'],
      ['s/communities/:id', 'id', { id: '3' }, {}, '/menu/communities/3'],
      ['s/profiles/:username', 'username', { username: 'Blas Manuel' }, {}, '/menu/profiles/Blas%20Manuel'],
    ];
    for (const [path, , params, queryParams, expected] of cases) {
      const route = router.config.find(r => r.path === path);
      expect(route?.redirectTo).withContext(path).toBeDefined();
      const tree = TestBed.runInInjectionContext(() =>
        (route!.redirectTo as (s: unknown) => unknown)({ params, queryParams, fragment: null }));
      expect(router.serializeUrl(tree as never)).withContext(path).toBe(expected);
    }
  });
});
