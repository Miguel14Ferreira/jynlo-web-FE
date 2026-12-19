import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { environment } from '../../../environment/environment';
import { SessionPaymentService } from '../../services/session-payment.service';
import { DuePayment } from '../due-payments/due-payments-card.component';

export interface UnpaidCheck { blocking: DuePayment[]; others: DuePayment[]; }

/**
 * A game paid in the app that is still owed: signing up for games and creating games wait until it is
 * paid (the server refuses them too). Pay right here and come back.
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
        <p>{{ (creating
          ? 'Paga-o primeiro para criares jogos. O resto da app funciona normalmente.'
          : 'Paga-o primeiro para te inscreveres noutros jogos. Depois de pagar voltas aqui.') | t }}</p>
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
  /** On the create page: creating games waits until it is paid. */
  @Input() creating = false;

  private http = inject(HttpClient);
  private payments = inject(SessionPaymentService);
  private cdr = inject(ChangeDetectorRef);
  check: UnpaidCheck | null = null;
  busy = false;
  error = false;
  private loadedFor: number | null = null;

  ngOnChanges(): void {
    const key = this.creating ? -1 : this.sessionId;
    if (!this.active || !key || this.loadedFor === key) return;
    this.loadedFor = key;
    const url = this.creating ? '/api/payments/unpaid-check' : '/api/sessions/' + this.sessionId + '/payments/unpaid-check';
    this.http.get<UnpaidCheck>(environment.apiUrl + url)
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
    const back = this.creating ? '/menu/createEvent' : this.sessionId ? '/menu/events/' + this.sessionId : null;
    this.payments.checkout(d.sessionId, back).pipe(timeout(20000)).subscribe({
      next: link => { this.busy = false; if (link?.url?.startsWith('https://')) window.location.href = link.url; },
      error: () => { this.busy = false; this.error = true; this.cdr.markForCheck(); }
    });
  }
}
