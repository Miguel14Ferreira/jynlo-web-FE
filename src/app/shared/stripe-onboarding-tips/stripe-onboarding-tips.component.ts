import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';

/**
 * Short guidance shown before an organiser opens Stripe's onboarding, following Stripe Support's
 * advice (Dec 2026): pick the business type that matches you, describe the activity as paid places in
 * scheduled amateur games, never as money transfers, fundraising or betting.
 */
@Component({
  selector: 'app-stripe-onboarding-tips',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="sot-need">{{ 'O que vais precisar (5 a 10 minutos): telemóvel, Cartão de Cidadão, IBAN e NIF.' | t }}</p>
    <details class="sot">
      <summary>{{ 'Antes de abrires a Stripe: como preencher' | t }}</summary>
      <ul>
        <li>{{ 'Tipo de conta: escolhe «Individual» (particular) se organizas a título pessoal. Se tens atividade aberta nas Finanças, escolhe empresário em nome individual; se for uma empresa, «Empresa».' | t }}</li>
        <li>{{ 'Usa os teus dados verdadeiros: nome, morada e NIF.' | t }}</li>
        <li>{{ 'Na descrição da atividade podes usar este texto:' | t }}
          <blockquote>{{ description() }}</blockquote>
          <button type="button" class="sot__copy" (click)="copy()">{{ (copied ? 'Copiado ✓' : 'Copiar texto') | t }}</button>
        </li>
        <li>{{ 'Se a Stripe pedir um site e não tiveres, procura a opção para descrever a atividade em vez do site e usa o texto acima.' | t }}</li>
        <li>{{ 'Não descrevas a atividade como transferências de dinheiro, angariação de fundos ou apostas.' | t }}</li>
      </ul>
    </details>
  `,
  styles: [`
    .sot-need { margin: 10px 0 0; font-size: .88rem; font-weight: 600; }
    .sot { margin: 10px 0; padding: 12px 14px; border-radius: 14px; background: rgba(46,230,200,.07); border: 1px solid rgba(46,230,200,.25); font-size: .9rem; }
    .sot summary { cursor: pointer; font-weight: 700; }
    .sot ul { margin: 10px 0 0; padding-left: 18px; display: grid; gap: 8px; }
    .sot blockquote { margin: 6px 0; padding: 8px 10px; border-left: 3px solid #2ee6c8; background: rgba(0,0,0,.15); border-radius: 6px; font-style: italic; }
    .sot__copy { background: none; border: 1px solid currentColor; border-radius: 999px; padding: 4px 12px; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
  `],
})
export class StripeOnboardingTipsComponent {
  private readonly cdr = inject(ChangeDetectorRef);
  copied = false;

  description(): string {
    return appTranslate('Organizo jogos amadores de desporto marcados com antecedência. Os jogadores pagam uma inscrição para um lugar num jogo concreto, que ajuda a pagar o aluguer do campo.');
  }

  copy(): void {
    const done = () => { this.copied = true; this.cdr.markForCheck(); setTimeout(() => { this.copied = false; this.cdr.markForCheck(); }, 2500); };
    try {
      void navigator.clipboard?.writeText(this.description()).then(done, () => {});
    } catch { /* the text stays on screen to copy by hand */ }
  }
}
