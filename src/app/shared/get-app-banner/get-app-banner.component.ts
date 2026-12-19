import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../i18n/translate.pipe';

/**
 * Store / beta links. Fill in when ready; an empty link hides the banner on that platform.
 * Android: the closed test (Google Play counts these testers for production access).
 * iPhone: the TestFlight public link (needs an approved iOS build).
 */
export const APP_LINKS = {
  android: 'https://play.google.com/store/apps/details?id=com.jynlo.app',
  ios: 'https://apps.apple.com/pt/app/jynlo/id6835094526',
};

export type AppPlatform = 'android' | 'ios' | null;
export function detectPlatform(ua: string, maxTouchPoints = 0): AppPlatform {
  if (/android/i.test(ua)) return 'android';
  // iPadOS reports itself as a Mac with touch.
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && maxTouchPoints > 1)) return 'ios';
  return null;
}

/** "Get the app" strip on a game link opened in a phone's browser (convocatórias, shares). */
@Component({
  selector: 'app-get-app-banner',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (link) {
      <aside class="get-app" [attr.aria-label]="'Instalar a app da Jynlo' | t">
        <img src="assets/jynlo-icon-approved.webp" alt="" width="40" height="40" class="get-app__icon">
        <span class="get-app__copy">
          <strong>{{ 'Joga com a app da Jynlo' | t }}</strong>
          <small>{{ (platform === 'ios' ? 'Para iPhone, pelo TestFlight da Apple.' : 'Para Android, pelo Google Play.') | t }}</small>
        </span>
        <a class="get-app__cta" [href]="link" target="_blank" rel="noopener noreferrer">{{ 'Instalar' | t }}</a>
        <button type="button" class="get-app__close" (click)="dismiss()" [attr.aria-label]="'Fechar' | t">✕</button>
      </aside>
    }
  `,
  styles: [`
    .get-app { display: flex; align-items: center; gap: 10px; padding: 10px 12px; margin: 0 0 12px; border-radius: 14px;
      border: 1px solid rgba(90, 206, 189, .3); background: rgba(4, 31, 43, .85); color: #f6fffb; }
    .get-app__icon { border-radius: 10px; flex: none; }
    .get-app__copy { flex: 1; min-width: 0; display: grid; gap: 2px; }
    .get-app__copy strong { font-size: .95rem; }
    .get-app__copy small { color: #b8dce0; font-size: .78rem; }
    .get-app__cta { flex: none; padding: 8px 14px; border-radius: 999px; background: #2ce0c6; color: #062933; font-weight: 900; text-decoration: none; }
    .get-app__close { flex: none; width: 32px; height: 32px; border: 0; background: transparent; color: #b8dce0; cursor: pointer; }
  `]
})
export class GetAppBannerComponent {
  readonly platform: AppPlatform = typeof navigator === 'undefined' ? null
    : detectPlatform(navigator.userAgent || '', navigator.maxTouchPoints || 0);
  private dismissed = (() => { try { return localStorage.getItem('jynlo-get-app-dismissed') === '1'; } catch { return false; } })();

  get link(): string {
    if (this.dismissed || !this.platform) return '';
    return APP_LINKS[this.platform] || '';
  }

  dismiss(): void {
    this.dismissed = true;
    try { localStorage.setItem('jynlo-get-app-dismissed', '1'); } catch { /* storage off */ }
  }
}
