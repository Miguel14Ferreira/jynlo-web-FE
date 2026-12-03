import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, inject } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { groupIban } from '../iban';

/** Where to send a bank transfer: IBAN (copy), account holder and a suggested description. */
@Component({
  selector: 'app-iban-details',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="iban-details">
      @if (amount) { <p>🏦 {{ 'Paga {{amount}} por transferência para:' | t:{ amount: amount } }}</p> }
      <div class="iban-details__row">
        <strong class="iban-details__iban">{{ grouped() }}</strong>
        <button type="button" class="jynlo-action" (click)="copy(iban || '', 'iban')">{{ (copied === 'iban' ? 'payments.copied' : 'Copiar IBAN') | t }}</button>
      </div>
      @if (holder) { <small>{{ 'Titular: {{name}}' | t:{ name: holder } }}</small> }
      @if (reference) {
        <div class="iban-details__row">
          <small>{{ 'Descrição sugerida: {{text}}' | t:{ text: reference } }}</small>
          <button type="button" class="jynlo-action" (click)="copy(reference, 'ref')">{{ (copied === 'ref' ? 'payments.copied' : 'Copiar') | t }}</button>
        </div>
      }
      <small class="iban-details__muted">{{ 'As transferências normais podem demorar 1 a 2 dias úteis; o organizador confirma quando o dinheiro chegar.' | t }}</small>
    </div>
  `,
  styles: [`
    .iban-details{display:grid;gap:.4rem}
    .iban-details p{margin:0}
    .iban-details__row{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
    .iban-details__iban{font-size:1.02rem;letter-spacing:.03em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    .iban-details__muted{opacity:.75}
  `]
})
export class IbanDetailsComponent {
  @Input() iban: string | null = null;
  @Input() holder: string | null = null;
  @Input() amount: string | null = null;
  @Input() reference: string | null = null;
  copied: 'iban' | 'ref' | null = null;
  private readonly cdr = inject(ChangeDetectorRef);

  grouped(): string { return groupIban(this.iban); }

  copy(text: string, what: 'iban' | 'ref'): void {
    const value = what === 'iban' ? (text || '').replace(/\s/g, '') : text;
    const done = () => { this.copied = what; this.cdr.markForCheck(); setTimeout(() => { this.copied = null; this.cdr.markForCheck(); }, 2000); };
    try { void navigator.clipboard?.writeText(value).then(done, () => {}); } catch { /* clipboard unavailable */ }
  }
}
