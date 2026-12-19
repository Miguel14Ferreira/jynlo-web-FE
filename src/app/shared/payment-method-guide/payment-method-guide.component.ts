import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';

type Method = 'ONLINE' | 'MBWAY' | 'TRANSFER' | 'IN_PERSON';

interface Option { method: Method; name: string; marks: string; cost: string; needs: string; work: string; }

/**
 * Helps the organiser choose how players pay: what each option means for them
 * (who marks it paid, cost, what they need, their work) and how paying in the app works.
 * Used next to «Como se paga?» when creating a game, editing it and in the payments panel.
 */
@Component({
  selector: 'app-payment-method-guide',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (method === 'MBWAY' || method === 'TRANSFER') {
      <p class="pmg__honest">{{ 'Tens de confirmar tu quem pagou. Se não quiseres fazer isso, usa o pagamento na app.' | t }}</p>
    }
    <details class="pmg" [open]="open">
      <summary>{{ 'Comparar as opções e como funciona o pagamento na app' | t }}</summary>
      <div class="pmg__grid">
        @for (o of options; track o.method) {
          <section class="pmg__card" [class.is-selected]="o.method === method" [attr.aria-label]="o.name | t">
            <strong>{{ o.name | t }}</strong>
            <dl>
              <dt>{{ 'Quem marca como pago' | t }}</dt><dd>{{ o.marks | t }}</dd>
              <dt>{{ 'Custo' | t }}</dt><dd>{{ o.cost | t }}</dd>
              <dt>{{ 'O que precisas' | t }}</dt><dd>{{ o.needs | t }}</dd>
              <dt>{{ 'Trabalho para ti' | t }}</dt><dd>{{ o.work | t }}</dd>
            </dl>
          </section>
        }
      </div>
      <h4>{{ 'Como funciona o pagamento na app?' | t }}</h4>
      <ol class="pmg__steps">
        <li>{{ 'Crias a tua conta Stripe uma vez, aqui na Jynlo: identificação e IBAN, uns 5 minutos.' | t }}</li>
        <li>{{ 'Os jogadores pagam com MB WAY ou cartão a partir do início do jogo e ficam marcados como pagos sozinhos.' | t }}</li>
        <li>{{ 'O dinheiro vai direto para a tua conta Stripe e depois para o teu banco: a primeira vez demora cerca de 7 dias úteis, depois normalmente 3 dias úteis.' | t }}</li>
        <li>{{ 'A Stripe cobra 1,5% + 0,25 € por pagamento (cerca de 27 cêntimos em 1 €, 33 cêntimos em 5 €). A Jynlo não fica com nada.' | t }}</li>
        <li>{{ 'Se alguém não jogar, devolves o pagamento com um toque.' | t }}</li>
      </ol>
    </details>
  `,
  styles: [`
    .pmg__honest{margin:.35rem 0 .5rem;color:#fde68a;font-size:.88rem}
    .pmg{margin:.4rem 0 .6rem;border:1px solid rgba(94,230,212,.25);border-radius:12px;padding:.55rem .8rem}
    .pmg summary{cursor:pointer;color:#5ee6d4;font-weight:700;font-size:.9rem}
    .pmg__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:.6rem;margin:.7rem 0}
    .pmg__card{border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:.6rem .7rem;background:rgba(255,255,255,.03)}
    .pmg__card.is-selected{border-color:#2dd4bf;background:rgba(45,212,191,.08)}
    .pmg__card strong{display:block;margin-bottom:.35rem}
    .pmg__card dl{margin:0;display:grid;gap:.15rem}
    .pmg__card dt{color:#9fb3c2;font-size:.75rem;margin-top:.25rem}
    .pmg__card dd{margin:0;font-size:.86rem}
    .pmg h4{margin:.5rem 0 .3rem;font-size:.92rem}
    .pmg__steps{margin:0;padding-left:1.2rem;display:grid;gap:.25rem;font-size:.86rem;color:#d6e7ea}
  `],
})
export class PaymentMethodGuideComponent {
  /** The option currently chosen, highlighted in the comparison. */
  @Input() method: string | null = null;
  /** Start expanded (e.g. the first time an organiser sets a price). */
  @Input() open = false;

  readonly options: Option[] = [
    { method: 'ONLINE', name: 'Na app (Stripe)', marks: 'Automático', cost: '1,5% + 0,25 € por pagamento (Stripe)',
      needs: 'Conta Stripe (5 minutos, uma vez)', work: 'Nenhum' },
    { method: 'MBWAY', name: 'MB WAY fora da app', marks: 'O jogador diz que pagou, tu confirmas', cost: 'Grátis',
      needs: 'O teu número MB WAY', work: 'Verificar no MB WAY' },
    { method: 'TRANSFER', name: 'Transferência', marks: 'O jogador diz que pagou, tu confirmas', cost: 'Grátis',
      needs: 'O teu IBAN', work: 'Verificar no banco' },
    { method: 'IN_PERSON', name: 'Em mão, no dia', marks: 'Tu', cost: 'Grátis', needs: 'Nada', work: 'Receber no dia' },
  ];
}
