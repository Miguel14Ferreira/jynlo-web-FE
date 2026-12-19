import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { environment } from '../../../environment/environment';
import { SessionPaymentService } from '../../services/session-payment.service';
import { DuePayment } from '../due-payments/due-payments-card.component';

export interface UnpaidCheck { blocking: DuePayment[]; others: DuePayment[]; }

/**
 * Before signing up: a game paid in the app that is still owed.
 * Owed to this organiser or community → the sign-up waits until it is paid (the server refuses it too);
 * owed elsewhere → only a reminder. Pay right here and come back to this game.
 */
@Component({
  selector: 'app-unpaid-join-guard',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (owed(); as d) {
      <div class="ujg" [class.ujg--block]="blocked()" role="status" data-test="unpaid-join-guard">
        <strong>💳 {{ 'Tens 1 jogo por pagar ({{sport}}, {{amount}})' | t:{ sport: d.sport || ('jogo' | t), amount: amount(d.amount) } }}</strong>
        <p>{{ (blocked()
          ? 'Paga-o primeiro para te inscreveres nos jogos deste grupo. Depois de pagar voltas aqui.'
          : 'Foi pago na app noutro grupo. Não te impede de entrar aqui, mas não te esqueças.') | t }}</p>
        <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="pay(d)">
          {{ (busy ? 'common.processing' : 'Pagar {{amount}}') | t:{ amount: amount(d.amount) } }}</button>
        @if (error) { <small role="alert">{{ 'Não foi possível abrir o pagamento. Tenta de novo.' | t }}</small> }
      </div>
    }
  `,
  styles: [`
    .ujg { margin: 0 0 12px; padding: 12px 14px; border-radius: 12px; background: rgba(255, 196, 0, .08);
      border: 1px solid rgba(255, 196, 0, .35); display: grid; gap: 6px; }
    .ujg--block { background: rgba(255, 90, 90, .08); border-color: rgba(255, 90, 90, .45); }
    .ujg p { margin: 0; opacity: .85; }
    .ujg button { justify-self: start; }
  `]
})
export class UnpaidJoinGuardComponent implements OnChanges {
  @Input() sessionId: number | null = null;
  /** Only ask when the viewer could sign up. */
  @Input() active = false;

  private http = inject(HttpClient);
  private payments = inject(SessionPaymentService);
  private cdr = inject(ChangeDetectorRef);
  check: UnpaidCheck | null = null;
  busy = false;
  error = false;
  private loadedFor: number | null = null;

  ngOnChanges(): void {
    if (!this.active || !this.sessionId || this.loadedFor === this.sessionId) return;
    this.loadedFor = this.sessionId;
    this.http.get<UnpaidCheck>(environment.apiUrl + '/api/sessions/' + this.sessionId + '/payments/unpaid-check')
      .pipe(timeout(10000)).subscribe({
        next: c => { this.check = c; this.cdr.markForCheck(); },
        error: () => { this.check = null; }
      });
  }

  blocked(): boolean { return !!this.check?.blocking?.length; }
  owed(): DuePayment | null {
    return this.check?.blocking?.[0] ?? this.check?.others?.[0] ?? null;
  }
  amount(v: number): string {
    return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(v) || 0);
  }
  pay(d: DuePayment): void {
    if (this.busy) return;
    this.busy = true;
    this.error = false;
    const back = this.sessionId ? '/menu/events/' + this.sessionId : null;
    this.payments.checkout(d.sessionId, back).pipe(timeout(20000)).subscribe({
      next: link => { this.busy = false; if (link?.url?.startsWith('https://')) window.location.href = link.url; },
      error: () => { this.busy = false; this.error = true; this.cdr.markForCheck(); }
    });
  }
}
