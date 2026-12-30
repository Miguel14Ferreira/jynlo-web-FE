import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { environment } from '../../environment/environment';
import { I18nService } from '../i18n/i18n.service';
import { AuthenticationService } from './authethication.service';

const BASE = '/api/notifications/me/web-push';
const SYNC_KEY = 'jynlo-web-push-sync';
/** Set while this browser gets Jynlo alerts through Web Push: the open page then skips its own pop-up. */
export const WEB_PUSH_ACTIVE_KEY = 'jynlo-web-push-on';
const RESYNC_MS = 24 * 60 * 60 * 1000;

export interface WebPushConfig { enabled: boolean; publicKey: string | null }

export function urlBase64ToBytes(value: string): Uint8Array {
  const padded = (value + '='.repeat((4 - value.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function bytesToUrlBase64(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  let raw = '';
  new Uint8Array(buffer).forEach(byte => raw += String.fromCharCode(byte));
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Jynlo alerts with the site closed (Web Push), like the app: once the person allows notifications
 * in this browser, it is registered for their account. Logging out removes it, so the next person
 * on this computer never gets someone else's alerts. Best-effort: never throws.
 */
@Injectable({ providedIn: 'root' })
export class WebPushService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthenticationService);
  private started = false;
  private running?: Promise<boolean>;
  /** The browser itself refused to register (Brave does this until Google push messaging is turned on). */
  private pushServiceRefused = false;

  get supported(): boolean {
    return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window
      && typeof Notification !== 'undefined';
  }

  /** On every page change: keeps this browser registered (at most once a day per account). */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => { void this.sync(); });
    void this.sync();
  }

  async sync(force = false): Promise<boolean> {
    try {
      if (!this.supported || !this.auth.isLoggedIn() || Notification.permission !== 'granted') return false;
    } catch {
      return false;
    }
    const user = (this.auth.loggedInPerfilname || '').toLowerCase();
    if (!user) return false;
    if (!force) {
      try {
        const [who, when] = (localStorage.getItem(SYNC_KEY) || '').split('|');
        if (who === user && Date.now() - Number(when) < RESYNC_MS) return true;
      } catch { /* storage off: just sync */ }
    }
    this.running ??= this.subscribe(user).finally(() => { this.running = undefined; });
    return this.running;
  }

  private async subscribe(user: string): Promise<boolean> {
    try {
      const config = await firstValueFrom(this.http.get<WebPushConfig>(environment.apiUrl + BASE + '/config'));
      if (!config?.enabled || !config.publicKey) { this.markActive(false); return false; }
      const registration = await navigator.serviceWorker.ready;
      const key = urlBase64ToBytes(config.publicKey);
      let subscription = await registration.pushManager.getSubscription();
      const current = subscription?.options?.applicationServerKey;
      if (subscription && current && bytesToUrlBase64(current) !== config.publicKey) {
        // The site's key changed: the old subscription can no longer be used.
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource });
      await firstValueFrom(this.http.put(environment.apiUrl + BASE, {
        endpoint: subscription.endpoint,
        p256dh: bytesToUrlBase64(subscription.getKey('p256dh')),
        auth: bytesToUrlBase64(subscription.getKey('auth')),
        language: this.i18n.currentLanguage
      }));
      try { localStorage.setItem(SYNC_KEY, user + '|' + Date.now()); } catch { /* resync next time */ }
      this.markActive(true);
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') this.pushServiceRefused = true;
      this.markActive(false);
      return false;
    }
  }

  /**
   * What the notifications page should say: alerts arrive with the site closed, the browser blocks them
   * (Brave's "Google services for push messaging" is off), or neither.
   */
  async status(): Promise<'active' | 'browser-blocked' | 'off'> {
    try {
      if (!this.supported || Notification.permission !== 'granted') return 'off';
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription && localStorage.getItem(WEB_PUSH_ACTIVE_KEY) === '1') return 'active';
      const brave = typeof (navigator as any).brave?.isBrave === 'function';
      return this.pushServiceRefused || (brave && !subscription) ? 'browser-blocked' : 'off';
    } catch {
      return 'off';
    }
  }

  /**
   * Called on log out, before the token is cleared: removes this browser from the account on the server
   * and stops the subscription here. Uses fetch with keepalive so it still goes while the page navigates.
   */
  forget(token: string | null): void {
    this.markActive(false);
    try { localStorage.removeItem(SYNC_KEY); } catch { /* nothing */ }
    if (!this.supported) return;
    void navigator.serviceWorker.getRegistration().then(async registration => {
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) return;
      if (token) {
        await fetch(environment.apiUrl + BASE + '/remove', {
          method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ endpoint: subscription.endpoint })
        }).catch(() => undefined);
      }
      await subscription.unsubscribe();
    }).catch(() => undefined);
  }

  private markActive(on: boolean): void {
    try { on ? localStorage.setItem(WEB_PUSH_ACTIVE_KEY, '1') : localStorage.removeItem(WEB_PUSH_ACTIVE_KEY); } catch { /* nothing */ }
  }
}
