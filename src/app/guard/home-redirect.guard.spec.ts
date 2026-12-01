import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthenticationService } from '../services/authethication.service';
import { homeRedirectGuard } from './home-redirect.guard';

describe('homeRedirectGuard', () => {
  afterEach(() => localStorage.removeItem('t'));

  function run(loggedIn: boolean, refresh: () => unknown = () => throwError(() => new Error('no'))) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthenticationService,
        useValue: { isLoggedIn: () => loggedIn, refreshSession: refresh } }]
    });
    return TestBed.runInInjectionContext(() => homeRedirectGuard({} as any, {} as any)) as Promise<boolean | UrlTree>;
  }

  it('sends signed-in people to their feed', async () => {
    const result = await run(true) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/menu/feed');
  });

  it('keeps the public home page for visitors without asking the server', async () => {
    localStorage.removeItem('t'); // another spec may leave a session token behind
    const refresh = jasmine.createSpy('refresh');
    expect(await run(false, refresh)).toBeTrue();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('refreshes an expired session and then opens the feed', async () => {
    localStorage.setItem('t', 'expired');
    const result = await run(false, () => of({ token: 'new' })) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/menu/feed');
  });

  it('shows the home page when the session cannot be refreshed', async () => {
    localStorage.setItem('t', 'expired');
    expect(await run(false)).toBeTrue();
  });
});
