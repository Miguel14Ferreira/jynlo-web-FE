import { StripeOnboardingTipsComponent } from '../../shared/stripe-onboarding-tips/stripe-onboarding-tips.component';
import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from 'src/app/i18n/translate.pipe';
import { appTranslate as t } from 'src/app/i18n/i18n.service';
import { OnlinePaymentStatus, SessionPaymentService } from 'src/app/services/session-payment.service';
import { FreeGamePayoutComponent } from './free-game-payout.component';

/** "Pagamentos na app": whether the organiser can receive payments in the app, and where to manage them (Stripe). */
@Component({
  selector: 'app-account-online-payments',
  standalone: true,
  // Angular 22 defaults to OnPush; these update plain fields from HTTP callbacks.
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CommonModule, TranslatePipe, FreeGamePayoutComponent, StripeOnboardingTipsComponent],
  styles: [`
    .online-payments__fee { margin: .35rem 0 0; font-size: .82rem; opacity: .8; }
    .online-payments__actions { display: flex; margin-top: .85rem; }
  `],
  template: `
    @if (status?.available) {
      <section class="account-box" aria-labelledby="online-payments-heading">
        <span class="section-kicker">{{ 'Organizar jogos' | t }}</span>
        <h2 id="online-payments-heading">{{ 'Pagamentos na app' | t }}</h2>
        @if (status?.chargesEnabled) {
          <p>✅ {{ 'Ativos. Os jogadores dos teus jogos podem pagar na app (MB WAY ou cartão) e o dinheiro vai direto para a tua conta Stripe.' | t }}</p>
          <p>{{ 'Na Stripe vês os pagamentos recebidos, as transferências para o teu banco e podes mudar o IBAN.' | t }}</p>
          <div class="online-payments__actions">
            <a class="jynlo-action jynlo-action--neutral" href="https://dashboard.stripe.com" target="_blank" rel="noopener">{{ 'Gerir na Stripe' | t }} ↗</a>
          </div>
          <app-free-game-payout></app-free-game-payout>
        } @else {
          <p>{{ status?.connected
            ? ('Começaste a ativar mas falta terminar o registo na Stripe.' | t)
            : ('Ainda não ativaste. Para receberes pagamentos na app precisas de uma conta Stripe (gratuita), para onde vai o dinheiro.' | t) }}</p>
          <p class="online-payments__fee">{{ 'A Stripe cobra 1,5% + 0,25 € por cada pagamento. A Jynlo não cobra nada.' | t }}</p>
          @if (!status?.connected) { <p class="online-payments__fee">{{ 'É opcional. Sem conta Stripe continuas a receber em mão ou por MB WAY fora da app e a marcar quem já pagou.' | t }}</p> }
          <app-stripe-onboarding-tips></app-stripe-onboarding-tips>
          <div class="online-payments__actions">
            <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="activate()">
              {{ (busy ? 'A abrir…' : (status?.connected ? 'Terminar registo na Stripe' : 'Ativar pagamentos na app')) | t }} ↗</button>
          </div>
        }
        @if (error) { <p class="account-box__error" role="alert">{{ error }}</p> }
      </section>
    }
  `
})
export class AccountOnlinePaymentsComponent implements OnInit {
  status: OnlinePaymentStatus | null = null;
  busy = false;
  error = '';

  constructor(private readonly payments: SessionPaymentService) {}

  ngOnInit(): void { this.load(); }

  private load(): void {
    this.payments.onlineStatus().subscribe({ next: s => this.status = s, error: () => this.status = null });
  }

  activate(): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    const opened = window.open('', '_blank');
    this.payments.onlineOnboarding(window.location.pathname).subscribe({
      next: link => {
        this.busy = false;
        if (link?.url?.startsWith('https://')) {
          if (opened) opened.location.href = link.url; else window.location.href = link.url;
          window.addEventListener('focus', () => this.load(), { once: true });
        } else { opened?.close(); }
      },
      error: () => { this.busy = false; opened?.close(); this.error = t('Não foi possível abrir a Stripe. Tenta outra vez.'); }
    });
  }
}
