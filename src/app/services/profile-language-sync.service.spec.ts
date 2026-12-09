import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ProfileLanguageSyncService } from './profile-language-sync.service';
import { AuthenticationService } from './authethication.service';
import { I18nService } from '../i18n/i18n.service';

describe('ProfileLanguageSyncService', () => {
  let http: HttpTestingController;
  let loggedIn = true;
  const auth = { loggedInPerfilname: 'ana', isLoggedIn: () => loggedIn };
  const i18n = { currentLanguage: 'es', languageChanges$: { pipe: () => ({}) } };

  beforeEach(() => {
    loggedIn = true;
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AuthenticationService, useValue: auth }, { provide: I18nService, useValue: i18n }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('tells the server the language once per person and language', () => {
    const sync = TestBed.inject(ProfileLanguageSyncService);
    sync.sync();
    const put = http.expectOne(r => r.url.endsWith('/api/profile-language/me'));
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ language: 'es' });
    put.flush({ language: 'es' });
    sync.sync();
    http.expectNone(r => r.url.endsWith('/api/profile-language/me'));
    i18n.currentLanguage = 'en';
    sync.sync();
    http.expectOne(r => r.url.endsWith('/api/profile-language/me')).flush({ language: 'en' });
    i18n.currentLanguage = 'es';
  });

  it('sends nothing when nobody is signed in', () => {
    loggedIn = false;
    TestBed.inject(ProfileLanguageSyncService).sync();
    http.expectNone(r => r.url.endsWith('/api/profile-language/me'));
  });
});
