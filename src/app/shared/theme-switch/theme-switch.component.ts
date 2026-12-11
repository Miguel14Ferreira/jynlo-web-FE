import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeChoice, applyTheme, themeChoice } from '../light-theme';
import { TranslatePipe } from '../../i18n/translate.pipe';

function systemIsLight(): boolean {
  try { return !!window.matchMedia?.('(prefers-color-scheme: light)').matches; } catch { return false; }
}

/** Whether the site is showing the light look right now (an explicit choice, or «Automático» on a light system). */
export function showingLight(choice: ThemeChoice = themeChoice()): boolean {
  return choice === 'light' || (choice === 'system' && systemIsLight());
}

/**
 * One button: the site follows the device's mode, and a tap switches to the opposite one.
 * Going back to what the device uses stores «Automático» again, so it keeps following the device.
 * The full choice (including «Escuro») stays in «Alterar dados».
 */
@Component({
  selector: 'app-theme-switch',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="theme-switch" [class.theme-switch--labelled]="labelled">
      @if (labelled) { <span class="theme-switch__label">{{ 'Tema' | t }}</span> }
      <button type="button" class="theme-switch__toggle" data-test="theme-toggle" (click)="toggle()"
              [attr.aria-label]="(light ? 'Mudar para o modo escuro' : 'Mudar para o modo claro') | t"
              [title]="(light ? 'Mudar para o modo escuro' : 'Mudar para o modo claro') | t">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          @if (light) { <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/> }
          @else { <circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/> }
        </svg>
      </button>
    </div>`,
  styles: [`
    :host { display: block; }
    .theme-switch { display: flex; align-items: center; gap: .6rem; }
    .theme-switch--labelled { justify-content: space-between; }
    .theme-switch__label { font-size: .82rem; font-weight: 700; opacity: .75; }
    .theme-switch__toggle { width: 36px; height: 32px; display: grid; place-items: center; border: 1px solid rgba(255,255,255,.14); border-radius: 999px; background: transparent; color: inherit; opacity: .8; cursor: pointer; padding: 0; }
    .theme-switch__toggle:hover { opacity: 1; background: rgba(255,255,255,.08); }
    .theme-switch__toggle:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
  `]
})
export class ThemeSwitchComponent {
  @Input() labelled = false;
  light = showingLight();

  toggle(): void {
    const wantLight = !this.light;
    // Back to what the device uses → «Automático»; otherwise the explicit opposite (dark is «Normal»).
    const choice: ThemeChoice = wantLight === systemIsLight() ? 'system' : (wantLight ? 'light' : 'dark');
    applyTheme(choice);
    this.light = showingLight(choice);
  }
}
