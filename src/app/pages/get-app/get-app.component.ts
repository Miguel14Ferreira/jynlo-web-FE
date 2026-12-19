import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { APP_LINKS, AppPlatform, detectPlatform } from '../../shared/get-app-banner/get-app-banner.component';

/** Opens the Play Store app inside in-app browsers (Instagram, Facebook), which do not follow play.google.com links. */
export const ANDROID_INTENT = 'intent://details?id=com.jynlo.app#Intent;scheme=market;package=com.android.vending;'
  + 'S.browser_fallback_url=' + encodeURIComponent(APP_LINKS.android) + ';end';

/** jynlosports.com/app: one link for Instagram and posters; sends each phone to its store. */
@Component({
  selector: 'app-get-app',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .ga { max-width: 460px; margin: 0 auto; padding: 48px 20px; display: grid; gap: 16px; text-align: center; }
    .ga img { width: 96px; height: 96px; border-radius: 22px; margin: 0 auto; }
    .ga h1 { margin: 0; font-size: 28px; }
    .ga p { margin: 0; opacity: .8; }
    .ga__buttons { display: grid; gap: 10px; margin-top: 8px; }
    .ga__buttons a { justify-content: center; }
  `],
  template: `
    <section class="ga">
      <img src="assets/pwa/icon-192.png" alt="Jynlo" width="96" height="96">
      <h1>{{ 'Descarrega a Jynlo' | t }}</h1>
      <p>{{ 'A app do teu grupo, em qualquer desporto. Grátis.' | t }}</p>
      <div class="ga__buttons">
        @if (platform !== 'ios') {
          <a class="jynlo-action jynlo-action--primary" [href]="platform === 'android' ? androidIntent : androidUrl" data-test="get-android">{{ 'Instalar no Android (Google Play)' | t }}</a>
        }
        @if (platform !== 'android') {
          <a class="jynlo-action jynlo-action--primary" [href]="iosUrl" data-test="get-ios">{{ 'Instalar no iPhone (App Store)' | t }}</a>
        }
        <a class="jynlo-action jynlo-action--neutral" href="/home">{{ 'Usar no site' | t }}</a>
      </div>
    </section>
  `
})
export class GetAppComponent implements OnInit {
  readonly androidUrl = APP_LINKS.android;
  readonly iosUrl = APP_LINKS.ios;
  readonly androidIntent = ANDROID_INTENT;
  platform: AppPlatform = typeof navigator === 'undefined' ? null : detectPlatform(navigator.userAgent || '', navigator.maxTouchPoints || 0);

  ngOnInit(): void {
    // Straight to the store; the buttons stay for browsers that block the jump.
    try {
      if (this.platform === 'android') window.location.href = this.androidIntent;
      else if (this.platform === 'ios') window.location.href = this.iosUrl;
    } catch { /* buttons below */ }
  }
}
