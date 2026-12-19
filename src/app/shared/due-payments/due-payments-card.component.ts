import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appLocale } from '../../i18n/i18n.service';
import { environment } from '../../../environment/environment';
import { SessionPaymentService } from '../../services/session-payment.service';

export interface DuePayment {
  sessionId: number; sport: string | null; gameDate: string; amount: number; method: string;
  /** MB WAY only: the number to pay. */
  mbwayPhone?: string | null;
}

/**
 * «Tens jogos por pagar»: at the top of the feed once payment opens (1h after the start).
 * MB WAY is paid right here (copy the number, open MB WAY, «Já pagaste?» on the way back);
 * in-app payments open Stripe; a bank transfer opens the game at its payment section.
 */
@Component({
  selector: 'app-due-payments-card',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (due.length) {
      <section class="dp" id="due-payments" [attr.aria-label]="'Jogos por pagar' | t">
        <strong class="dp__title">💳 {{ (due.length === 1 ? 'Tens 1 jogo por pagar' : 'Tens {{n}} jogos por pagar') | t:{ n: due.length } }}</strong>
        @for (d of due; track d.sessionId) {
          <div class="dp__item">
            <div class="dp__row">
              <span>{{ (d.sport || 'Jogo') | t }} · {{ when(d.gameDate) }} · <strong>{{ euros(d.amount) }}</strong></span>
              <a class="dp__link" [routerLink]="['/menu/events', d.sessionId]" fragment="session-payments">{{ 'Ver jogo' | t }}</a>
            </div>
            @if (d.method === 'MBWAY' && d.mbwayPhone) {
              @if (asking === d.sessionId) {
                <div class="dp__ask" role="group" [attr.aria-label]="'payments.askPaid' | t:{ amount: euros(d.amount) }">
                  <strong>{{ 'payments.askPaid' | t:{ amount: euros(d.amount) } }}</strong>
                  <div class="dp__actions">
                    <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy === d.sessionId" (click)="claim(d)">{{ 'payments.askPaidYes' | t }}</button>
                    <button type="button" class="jynlo-action" (click)="asking = null">{{ 'payments.askPaidNo' | t }}</button>
                  </div>
                </div>
              } @else {
                <div class="dp__pay">
                  <span class="dp__muted">{{ 'payments.payTo' | t:{ amount: euros(d.amount) } }}</span>
                  <strong class="dp__phone">{{ phone(d.mbwayPhone) }}</strong>
                  <div class="dp__actions">
                    <button type="button" class="jynlo-action jynlo-action--primary" (click)="copyAndOpen(d)">
                      {{ (copied === d.sessionId ? 'payments.copied' : 'payments.copy') | t }}</button>
                    <button type="button" class="jynlo-action" [disabled]="busy === d.sessionId" (click)="claim(d)">{{ 'payments.claim' | t }}</button>
                  </div>
                  <small class="dp__muted">{{ 'No MB WAY: Enviar dinheiro, colar o número e pôr {{amount}}.' | t:{ amount: euros(d.amount) } }}</small>
                </div>
              }
            } @else if (d.method === 'ONLINE') {
              <div class="dp__actions">
                <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy === d.sessionId" (click)="payOnline(d)">
                  {{ 'payments.payOnline' | t:{ amount: euros(d.amount) } }} ↗</button>
              </div>
            } @else {
              <div class="dp__actions">
                <a class="jynlo-action jynlo-action--primary" [routerLink]="['/menu/events', d.sessionId]" fragment="session-payments">{{ 'Pagar' | t }}</a>
              </div>
            }
            @if (error === d.sessionId) { <small class="dp__error" role="alert">{{ 'Não foi possível guardar. Tenta outra vez.' | t }}</small> }
          </div>
        }
      </section>
    }
  `,
  styles: [`
    .dp{display:grid;gap:10px;margin:0 0 14px;padding:14px 16px;border:1px solid rgba(252,211,77,.45);border-radius:16px;background:rgba(60,45,5,.25)}
    .dp__title{color:#fde68a}
    .dp__item{display:grid;gap:8px;padding-top:8px;border-top:1px solid rgba(252,211,77,.18)}
    .dp__item:first-of-type{border-top:0;padding-top:0}
    .dp__row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;color:#eafffb}
    .dp__link{color:#5ee6d4;font-weight:700;font-size:.9rem}
    .dp__pay,.dp__ask{display:grid;gap:6px}
    .dp__phone{font-size:1.25rem;letter-spacing:.04em;color:#fff}
    .dp__actions{display:flex;flex-wrap:wrap;gap:8px}
    .dp__muted{color:#b9d8da;font-size:.88rem}
    .dp__error{color:#fca5a5}
  `],
})
export class DuePaymentsCardComponent implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly payments = inject(SessionPaymentService, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  due: DuePayment[] = [];
  /** The game whose «Já pagaste?» question is showing. */
  asking: number | null = null;
  copied: number | null = null;
  busy: number | null = null;
  error: number | null = null;
  private awaitingReturn: number | null = null;
  private copiedTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { if (this.copiedTimer) clearTimeout(this.copiedTimer); }

  private load(): void {
    this.http?.get<DuePayment[]>(environment.apiUrl + '/api/payments/due').pipe(timeout(15000)).subscribe({
      next: list => { this.due = list ?? []; this.cdr.markForCheck(); },
      error: () => { /* the card is optional */ }
    });
  }

  /** Back from MB WAY (another tab or app): ask whether it was paid. */
  @HostListener('window:focus')
  @HostListener('document:visibilitychange')
  onReturn(): void {
    if (this.awaitingReturn == null || (typeof document !== 'undefined' && document.visibilityState === 'hidden')) return;
    this.asking = this.awaitingReturn;
    this.awaitingReturn = null;
    this.cdr.markForCheck();
  }

  async copyAndOpen(d: DuePayment): Promise<void> {
    const number = (d.mbwayPhone || '').replace(/\D/g, '');
    try { await navigator.clipboard?.writeText(number); } catch { /* the number stays on screen */ }
    this.copied = d.sessionId;
    if (this.copiedTimer) clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => { this.copied = null; this.cdr.markForCheck(); }, 2500);
    this.awaitingReturn = d.sessionId;
    // A phone browser can open the MB WAY app; on a computer the number is copied and the question waits.
    if (/Android/i.test(navigator.userAgent)) {
      window.location.href = 'intent://#Intent;package=pt.sibs.android.mbway;S.browser_fallback_url=' +
        encodeURIComponent('https://play.google.com/store/apps/details?id=pt.sibs.android.mbway') + ';end';
    } else if (/iPhone|iPad/i.test(navigator.userAgent)) {
      window.open('https://apps.apple.com/pt/app/mb-way/id918126133', '_blank', 'noopener');
    } else {
      // Nothing to open on a computer: ask right away.
      this.asking = d.sessionId;
      this.awaitingReturn = null;
    }
    this.cdr.markForCheck();
  }

  claim(d: DuePayment): void {
    if (!this.payments || this.busy) return;
    this.busy = d.sessionId;
    this.error = null;
    this.payments.claim(d.sessionId, true).pipe(timeout(15000)).subscribe({
      next: () => {
        this.busy = null;
        this.asking = null;
        this.due = this.due.filter(x => x.sessionId !== d.sessionId);
        this.cdr.markForCheck();
      },
      error: () => { this.busy = null; this.error = d.sessionId; this.cdr.markForCheck(); }
    });
  }

  payOnline(d: DuePayment): void {
    if (!this.payments || this.busy) return;
    this.busy = d.sessionId;
    this.error = null;
    this.payments.checkout(d.sessionId).pipe(timeout(20000)).subscribe({
      next: link => { this.busy = null; if (link?.url?.startsWith('https://')) window.location.href = link.url; },
      error: () => { this.busy = null; this.error = d.sessionId; this.cdr.markForCheck(); }
    });
  }

  phone(raw: string | null | undefined): string {
    const digits = (raw || '').replace(/\D/g, '');
    return digits.length === 9 ? digits.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : (raw || '');
  }
  when(iso: string): string {
    return new Intl.DateTimeFormat(appLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  }
  euros(n: number): string {
    return new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
  }
}
