import { ChangeDetectionStrategy, Component, NgZone, OnDestroy, OnInit, signal } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { APP_LINKS, AppPlatform, detectPlatform } from '../get-app-banner/get-app-banner.component';

export const INSTALL_DISMISS_KEY = 'jynlo-install-dismissed-at';
export const INSTALL_DISMISS_DAYS = 30;
export const INSTALL_DELAY_MS = 8000;

export type InstallMode = 'android' | 'ios' | null;

/**
 * Which store to send people to: Google Play on Android, the App Store on iPhone and iPad.
 * Nothing on computers, inside the installed site, or for 30 days after "not now".
 */
export function installMode(input: {
  platform: AppPlatform;
  standalone: boolean;
  dismissedAt: number | null;
  now: number;
}): InstallMode {
  if (input.standalone || !input.platform || !APP_LINKS[input.platform]) return null;
  if (input.dismissedAt && input.now - input.dismissedAt < INSTALL_DISMISS_DAYS * 86_400_000) return null;
  return input.platform;
}

/** "Install Jynlo" card on phones, so the site can sit on the home screen like an app. */
@Component({
  selector: 'app-install-prompt',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode(); as m) {
      <aside class="install" role="dialog" [attr.aria-label]="'Instalar a Jynlo' | t">
        <img src="assets/pwa/icon-192.png" alt="" width="44" height="44" class="install__icon">
        <div class="install__copy">
          <strong>{{ 'Instala a Jynlo no telemóvel' | t }}</strong>
          <small>{{ (m === 'ios' ? 'Grátis na App Store.' : 'Grátis no Google Play.') | t }}</small>
        </div>
        <a class="install__cta" [href]="link(m)" target="_blank" rel="noopener noreferrer" (click)="opened()">{{ 'Instalar' | t }}</a>
        <button type="button" class="install__close" (click)="dismiss()" [attr.aria-label]="'Agora não' | t">✕</button>
      </aside>
    }
  `,
  styles: [`
    .install { position: fixed; z-index: 1002; left: max(12px, env(safe-area-inset-left)); right: max(12px, env(safe-area-inset-right));
      bottom: calc(78px + env(safe-area-inset-bottom)); margin: 0 auto; max-width: 460px; box-sizing: border-box;
      display: flex; align-items: center; gap: 10px; padding: 12px; border-radius: 16px;
      border: 1px solid rgba(90, 206, 189, .35); background: #041924; color: #f6fffb;
      box-shadow: 0 14px 40px rgba(0, 0, 0, .45); animation: install-in .25s ease-out; }
    .install__icon { border-radius: 11px; flex: none; }
    .install__copy { flex: 1; min-width: 0; display: grid; gap: 3px; }
    .install__copy strong { font-size: .95rem; }
    .install__copy small { color: #b8dce0; font-size: .8rem; line-height: 1.35; }
    .install__cta { flex: none; padding: 9px 16px; border: 0; border-radius: 999px; background: #2ce0c6; color: #062933; font-weight: 900; cursor: pointer; text-decoration: none; }
    .install__close { flex: none; width: 34px; height: 34px; border: 0; background: transparent; color: #b8dce0; cursor: pointer; font-size: 1rem; }
    @keyframes install-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .install { animation: none; } }
  `]
})
export class InstallPromptComponent implements OnInit, OnDestroy {
  readonly mode = signal<InstallMode>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private readonly platform: AppPlatform = typeof navigator === 'undefined' ? null
    : detectPlatform(navigator.userAgent || '', navigator.maxTouchPoints || 0);

  /** Keeps Chrome's own "add this site" bar away: we point people to the real app instead. */
  private readonly onBeforeInstall = (event: Event) => event.preventDefault();

  constructor(private zone: NgZone) {}

  ngOnInit(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('beforeinstallprompt', this.onBeforeInstall);
    // Give people a moment with the page before offering anything.
    this.timer = setTimeout(() => this.zone.run(() => this.mode.set(installMode({
      platform: this.platform,
      standalone: isStandalone(),
      dismissedAt: readDismissedAt(),
      now: Date.now(),
    }))), INSTALL_DELAY_MS);
  }

  ngOnDestroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('beforeinstallprompt', this.onBeforeInstall);
    if (this.timer) clearTimeout(this.timer);
  }

  link(mode: Exclude<InstallMode, null>): string {
    return APP_LINKS[mode];
  }

  /** Went to the store: don't ask again on this phone for a while. */
  opened(): void {
    this.remember();
    this.mode.set(null);
  }

  dismiss(): void {
    this.remember();
    this.mode.set(null);
  }

  private remember(): void {
    try { localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now())); } catch { /* storage off */ }
  }
}

function isStandalone(): boolean {
  try {
    return window.matchMedia?.('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch { return false; }
}

function readDismissedAt(): number | null {
  try {
    const value = Number(localStorage.getItem(INSTALL_DISMISS_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch { return null; }
}
