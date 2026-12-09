import { enableProdMode, provideZoneChangeDetection } from '@angular/core';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import { AppModule } from './app/app.module';
import { prepareInitialTranslations } from './app/i18n/i18n.service';
import { environment } from './environment/environment';
import { applyTheme } from './app/shared/light-theme';
import { installPortugalDisplay } from './app/shared/portugal-display';

// Game times are Portugal's times, also on a device set to another country's clock.
try { installPortugalDisplay(); } catch { /* times stay on the device's clock */ }

// Theme before the first screen (the light styles follow lazily loaded pages too).
try { applyTheme(); } catch { /* the dark design still works */ }

if (environment.production) {
  enableProdMode();
}

// English users load their translations before the first screen is rendered.
// If that optional chunk is unavailable, recover with Portuguese rather than
// showing a blank application or untranslated keys.
void prepareInitialTranslations()
  .catch(error => {
    console.error('Could not preload English translations; falling back to Portuguese.', error);
    try {
      localStorage.setItem('d24-language', 'pt');
    } catch {
      // Browsers can disable storage; Portuguese is still the default.
    }
  })
  .then(() => platformBrowserDynamic().bootstrapModule(
    AppModule,
    { applicationProviders: [provideZoneChangeDetection()] }
  ))
  .catch(err => console.error(err));

// Installable site: register the service worker once the page has loaded, on
// the real site only (never on localhost or in tests).
if (environment.production && typeof navigator !== 'undefined' && 'serviceWorker' in navigator
    && location.protocol === 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => console.warn('Service worker not registered.', error));
  });
}
