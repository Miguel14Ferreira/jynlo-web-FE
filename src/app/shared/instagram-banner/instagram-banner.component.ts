import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';

export const JYNLO_INSTAGRAM_URL = 'https://www.instagram.com/jynlosports/';
const DISMISSED_KEY = 'jynlo.instagram-banner.dismissed';

/** «A Jynlo já está no Instagram»: shown once per browser until closed or followed. */
@Component({
  selector: 'app-instagram-banner',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible) {
      <section class="igb" data-test="instagram-banner">
        <span class="igb__text">📸 {{ 'A Jynlo já está no Instagram' | t }}</span>
        <a class="jynlo-action jynlo-action--compact" [href]="url" target="_blank" rel="noopener noreferrer"
           (click)="dismiss()">{{ 'Seguir' | t }}</a>
        <button type="button" class="igb__close" [attr.aria-label]="'Fechar' | t" (click)="dismiss()">✕</button>
      </section>
    }
  `,
  styles: [`
    .igb { margin: 0 0 12px; padding: 10px 12px 10px 14px; border-radius: 12px; display: flex; align-items: center; gap: 10px;
      background: rgba(124, 245, 200, .08); border: 1px solid rgba(124, 245, 200, .35); }
    .igb__text { flex: 1; font-weight: 600; }
    .igb__close { background: none; border: 0; color: inherit; opacity: .7; cursor: pointer; font-size: 16px; padding: 4px 6px; }
  `]
})
export class InstagramBannerComponent {
  readonly url = JYNLO_INSTAGRAM_URL;
  visible = InstagramBannerComponent.read() !== '1';

  dismiss(): void {
    this.visible = false;
    try { localStorage.setItem(DISMISSED_KEY, '1'); } catch { /* storage unavailable */ }
  }

  private static read(): string | null {
    try { return localStorage.getItem(DISMISSED_KEY); } catch { return null; }
  }
}
