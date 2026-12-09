import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { filter, merge } from 'rxjs';
import { environment } from '../../environment/environment';
import { I18nService } from '../i18n/i18n.service';
import { AuthenticationService } from './authethication.service';

/** Tells the server which language this person uses, so their emails are written in it. */
@Injectable({ providedIn: 'root' })
export class ProfileLanguageSyncService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthenticationService);
  private synced: string | null = null;
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;
    merge(this.router.events.pipe(filter(event => event instanceof NavigationEnd)), this.i18n.languageChanges$)
      .subscribe(() => this.sync());
  }

  sync(): void {
    if (!this.auth.isLoggedIn()) return;
    const user = (this.auth.loggedInPerfilname || '').toLowerCase();
    const language = this.i18n.currentLanguage;
    const key = user + '|' + language;
    if (!user || key === this.synced) return;
    this.synced = key;
    this.http.put(environment.apiUrl + '/api/profile-language/me', { language })
      .subscribe({ error: () => { this.synced = null; } });
  }
}
