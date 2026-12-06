import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ThemeChoice, applyTheme, themeChoice } from '../light-theme';
import { TranslatePipe } from '../../i18n/translate.pipe';

/** Quick theme picker (Automático, Claro, Normal, Escuro): applies right away, same choices as «Alterar dados». */
@Component({
  selector: 'app-theme-switch',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="theme-switch" [class.theme-switch--labelled]="labelled" role="radiogroup" [attr.aria-label]="'Tema' | t">
      @if (labelled) { <span class="theme-switch__label">{{ 'Tema' | t }}</span> }
      <div class="theme-switch__options">
        @for (o of options; track o.value) {
          <button type="button" role="radio" [attr.aria-checked]="theme === o.value" [class.is-active]="theme === o.value"
                  [attr.aria-label]="o.label | t" [title]="o.label | t" (click)="set(o.value)">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              @switch (o.value) {
                @case ('system') { <rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/> }
                @case ('light') { <circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/> }
                @case ('dark') { <circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/> }
                @case ('black') { <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" fill="currentColor"/> }
              }
            </svg>
          </button>
        }
      </div>
    </div>`,
  styles: [`
    :host { display: block; }
    .theme-switch { display: flex; align-items: center; gap: .6rem; }
    .theme-switch--labelled { justify-content: space-between; }
    .theme-switch__label { font-size: .82rem; font-weight: 700; opacity: .75; }
    .theme-switch__options { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12); }
    button { width: 32px; height: 28px; display: grid; place-items: center; border: 0; border-radius: 999px; background: transparent; color: inherit; opacity: .6; cursor: pointer; padding: 0; }
    button:hover { opacity: 1; }
    button.is-active { opacity: 1; background: rgba(255,255,255,.12); }
    button:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
  `]
})
export class ThemeSwitchComponent {
  @Input() labelled = false;
  readonly options: { value: ThemeChoice; label: string }[] = [
    { value: 'system', label: 'Automático' }, { value: 'light', label: 'Claro' },
    { value: 'dark', label: 'Normal' }, { value: 'black', label: 'Escuro' }];
  theme: ThemeChoice = themeChoice();
  set(choice: ThemeChoice): void { this.theme = choice; applyTheme(choice); }
}
