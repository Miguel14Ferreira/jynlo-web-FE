import { StripeOnboardingTipsComponent } from '../stripe-onboarding-tips/stripe-onboarding-tips.component';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Observable, Subscription, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { parsePrice } from '../../pages/venue-manage/venue-manage.component';
import { bookingError, currentLang } from '../venue-jynlo-booking/venue-jynlo-booking.component';
import { formatPrice } from '../../services/venue-booking.service';
import { stripeFeeExample } from '../stripe-fee';
import { SessionPaymentService } from '../../services/session-payment.service';

import { IbanDetailsComponent } from '../iban-details/iban-details.component';
import { groupIban, normaliseIban, validIban } from '../iban';
export interface TournamentPayments {
  entryFeeCents: number | null; method: 'MBWAY' | 'IN_PERSON' | 'ONLINE' | 'TRANSFER' | null; mbwayPhone: string | null;
  iban?: string | null; ibanHolder?: string | null;
  onlineReady?: boolean; onlineAccountUsername?: string | null;
  perTeam?: boolean;
  teams?: { id: number; name: string; captain: string | null; paidAt: string | null; paidOnline: boolean }[];
  myTeam?: { id: number; name: string; paidAt: string | null } | null;
  organiser: boolean; participant: boolean; mine: { claimedAt: string | null; confirmedAt: string | null } | null;
  confirmedCount: number; playerCount: number;
  players: { username: string; fullName: string | null; claimedAt: string | null; confirmedAt: string | null; paidOnline?: boolean }[];
}

export function phoneLabel(phone: string): string {
  return /^\d{9}$/.test(phone) ? phone.slice(0, 3) + ' ' + phone.slice(3, 6) + ' ' + phone.slice(6) : phone;
}

/** Tournament entry fee: organisers choose MB WAY to their number or in person; players mark it paid. */
@Component({
  selector: 'app-tournament-payments-panel',
  standalone: true,
  imports: [FormsModule, TranslatePipe, IbanDetailsComponent, StripeOnboardingTipsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data && (data.organiser || data.method)) {
      <section class="tpp" aria-labelledby="tpp-title">
        <div class="tpp__head">
          <h2 id="tpp-title">💶 {{ 'Inscrição' | t }}@if (fee(); as f) { · {{ f }} }</h2>
          @if (data.method && data.playerCount) {
            <span class="tpp__count" role="status">{{ 'payments.confirmedCount' | t:{ done: data.confirmedCount, total: data.playerCount } }}</span>
          }
        </div>
        @if (data.organiser) {
          <div class="tpp__setup">
            <label for="tpp-fee">{{ (teamEntry ? 'Valor da inscrição por equipa (€)' : 'Valor da inscrição por jogador (€)') | t }}</label>
            <input id="tpp-fee" type="text" inputmode="decimal" maxlength="8" placeholder="10" [(ngModel)]="feeDraft" [disabled]="busy">
            <span class="tpp__label">{{ 'Como se paga a inscrição?' | t }}</span>
            <div class="tpp__row" role="radiogroup" [attr.aria-label]="'Como se paga a inscrição?' | t">
              <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'MBWAY'"
                [class.jynlo-action--primary]="methodDraft === 'MBWAY'" [disabled]="busy" (click)="methodDraft = 'MBWAY'">📱 {{ 'payments.methodMbway' | t }}</button>
              <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'IN_PERSON'"
                [class.jynlo-action--primary]="methodDraft === 'IN_PERSON'" [disabled]="busy" (click)="methodDraft = 'IN_PERSON'">🤝 {{ 'No local' | t }}</button>
              <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'TRANSFER'"
                [class.jynlo-action--primary]="methodDraft === 'TRANSFER'" [disabled]="busy" (click)="methodDraft = 'TRANSFER'">🏦 {{ 'Transferência (fora da app)' | t }}</button>
              <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'ONLINE'"
                [class.jynlo-action--primary]="methodDraft === 'ONLINE'" [disabled]="busy" (click)="pickOnline()">💳 {{ 'Na app (MB WAY ou cartão)' | t }}</button>
            </div>
            @if (methodDraft === 'ONLINE') {
              <small class="tpp__muted">{{ (teamEntry
                ? 'O capitão de cada equipa paga a inscrição da equipa. A equipa só fica inscrita depois de pagar, e o calendário só se gera com todas as equipas pagas. O dinheiro vai direto para a tua conta Stripe.'
                : 'Cada jogador paga ao inscrever-se e a inscrição só fica confirmada depois de pagar. O dinheiro vai direto para a tua conta Stripe.') | t }}</small>
              <small class="tpp__muted">💸 {{ 'A Stripe cobra 1,5% + 0,25 € por cada pagamento. Exemplo: numa inscrição de {{price}}, a Stripe fica com {{fee}} e recebes {{net}}. Se devolveres um pagamento, a comissão não é reembolsada. A Jynlo não cobra nada.' | t:feeExample() }}</small>
              @if (onlineAccount === false) {
                <p class="tpp__warn">⚠️ {{ 'Para receberes na app precisas de uma conta Stripe (gratuita). Cria-a uma vez e depois volta aqui.' | t }}</p>
                <app-stripe-onboarding-tips></app-stripe-onboarding-tips>
                <div class="tpp__row"><button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="activateOnline()">{{ 'Ativar pagamentos na app' | t }} ↗</button></div>
              }
            }
            @if (methodDraft === 'TRANSFER') {
              <label for="tpp-iban">{{ 'IBAN que recebe' | t }}</label>
              <input id="tpp-iban" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="42"
                placeholder="PT50 0000 0000 0000 0000 0000 0" [(ngModel)]="ibanDraft" [disabled]="busy">
              <label for="tpp-iban-holder">{{ 'Nome do titular da conta' | t }}</label>
              <input id="tpp-iban-holder" type="text" autocomplete="name" maxlength="70" [(ngModel)]="ibanHolderDraft" [disabled]="busy">
              <small class="tpp__muted">{{ 'Só os jogadores inscritos no torneio veem o IBAN.' | t }}</small>
            }
            @if (methodDraft === 'MBWAY') {
              <label for="tpp-phone">{{ 'payments.mbwayLabel' | t }}</label>
              <input id="tpp-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20"
                [placeholder]="'payments.mbwayPlaceholder' | t" [(ngModel)]="phoneDraft" [disabled]="busy">
              <small class="tpp__muted">{{ 'Só os jogadores inscritos no torneio veem este número.' | t }}</small>
            }
            <div class="tpp__row">
              <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy || !methodDraft" (click)="save()">{{ 'payments.save' | t }}</button>
              @if (data.method) {
                <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="clear()">{{ 'Sem inscrição paga' | t }}</button>
              }
            </div>
          </div>
          @if (data.perTeam) {
            @if (!data.teams?.length) {
              <p class="tpp__muted">{{ 'Ainda não há equipas inscritas.' | t }}</p>
            } @else {
              <ul class="tpp__list">
                @for (team of data.teams; track team.id) {
                  <li>
                    <span class="tpp__name">{{ team.name }}@if (team.captain) { <small class="tpp__muted"> · @{{ team.captain }}</small> }</span>
                    <span class="tpp__state" [class.is-paid]="team.paidAt">{{ (team.paidAt ? 'Inscrita · paga' : 'Por pagar') | t }}</span>
                    @if (team.paidOnline) {
                      @if (refundAsk === 'team:' + team.id) {
                        <button type="button" class="jynlo-action jynlo-action--danger" [disabled]="busy" (click)="refundTeam(team.id)">{{ 'Confirmar devolução' | t }}</button>
                        <button type="button" class="jynlo-action" [disabled]="busy" (click)="refundAsk = null">{{ 'common.cancel' | t }}</button>
                      } @else {
                        <button type="button" class="jynlo-action" [disabled]="busy" (click)="refundAsk = 'team:' + team.id">{{ 'Devolver' | t }}</button>
                      }
                    }
                  </li>
                }
              </ul>
            }
          } @else if (data.method) {
            @if (!data.players.length) {
              <p class="tpp__muted">{{ 'Ainda não há jogadores inscritos.' | t }}</p>
            } @else {
              <ul class="tpp__list">
                @for (p of data.players; track p.username) {
                  <li>
                    <span class="tpp__name">{{ p.fullName || p.username }}</span>
                    <span class="tpp__state" [class.is-paid]="p.confirmedAt" [class.is-claimed]="!p.confirmedAt && p.claimedAt">
                      {{ (p.paidOnline ? 'Pago na app' : p.confirmedAt ? 'payments.stateConfirmed' : p.claimedAt ? 'payments.stateClaimed' : 'payments.stateUnpaid') | t }}</span>
                    @if (p.paidOnline) {
                      @if (refundAsk === p.username) {
                        <button type="button" class="jynlo-action jynlo-action--danger" [disabled]="busy" (click)="refund(p.username)">{{ 'Confirmar devolução' | t }}</button>
                        <button type="button" class="jynlo-action" [disabled]="busy" (click)="refundAsk = null">{{ 'common.cancel' | t }}</button>
                      } @else {
                        <button type="button" class="jynlo-action" [disabled]="busy" (click)="refundAsk = p.username">{{ 'Devolver' | t }}</button>
                      }
                    } @else if (data.method !== 'ONLINE') {
                    <button type="button" class="jynlo-action" [class.jynlo-action--primary]="!p.confirmedAt" [disabled]="busy"
                      (click)="confirm(p.username, !p.confirmedAt)">{{ (p.confirmedAt ? 'payments.undoConfirm' : 'payments.confirm') | t }}</button>
                    }
                  </li>
                }
              </ul>
            }
          }
        } @else if (data.participant || data.myTeam) {
          @if (data.perTeam) {
            @if (data.myTeam?.paidAt) {
              <p class="tpp__ok">✅ {{ 'A tua equipa está inscrita e paga.' | t }}</p>
            } @else if (data.myTeam) {
              <p>{{ 'Como capitão, pagas a inscrição da equipa. A equipa só fica inscrita depois de pagar.' | t }}</p>
              @if (data.onlineReady) {
                <div class="tpp__row"><button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="pay()">💳 {{ 'Pagar inscrição da equipa' | t }}@if (fee(); as f) { · {{ f }} }</button></div>
              } @else {
                <p class="tpp__muted">{{ 'O organizador ainda está a ativar os pagamentos na app. Tenta mais tarde.' | t }}</p>
              }
            } @else {
              <p class="tpp__muted">{{ 'A inscrição da equipa é paga pelo capitão.' | t }}</p>
            }
          } @else if (data.mine?.confirmedAt) {
            <p class="tpp__ok">✅ {{ (data.method === 'ONLINE' ? 'Inscrição paga. Obrigado!' : 'O organizador confirmou o teu pagamento.') | t }}</p>
          } @else if (data.method === 'ONLINE') {
            @if (returned) {
              <p class="tpp__muted" role="status">⏳ {{ 'A confirmar o pagamento…' | t }}</p>
            }
            @if (data.onlineReady) {
              <p>{{ 'A tua inscrição só fica confirmada depois de pagares. Paga aqui na app, por MB WAY ou cartão.' | t }}</p>
              <div class="tpp__row"><button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="pay()">💳 {{ 'Pagar inscrição' | t }}@if (fee(); as f) { · {{ f }} }</button></div>
            } @else {
              <p class="tpp__muted">{{ 'O organizador ainda está a ativar os pagamentos na app. Tenta mais tarde.' | t }}</p>
            }
          } @else {
            @if (data.method === 'TRANSFER' && data.iban) {
              <app-iban-details [iban]="data.iban" [holder]="data.ibanHolder ?? null" [amount]="fee()" [reference]="'Jynlo torneio ' + tournamentId"></app-iban-details>
            } @else if (data.method === 'MBWAY' && data.mbwayPhone) {
              <p>{{ 'Paga a inscrição por MB WAY ao organizador:' | t }}</p>
              <div class="tpp__row">
                <strong class="tpp__phone">{{ phone(data.mbwayPhone) }}</strong>
                <button type="button" class="jynlo-action" (click)="copy(data.mbwayPhone)">{{ (copied ? 'payments.copied' : 'payments.copy') | t }}</button>
              </div>
            } @else {
              <p>{{ 'Paga a inscrição ao organizador, no local.' | t }}</p>
            }
            @if (data.mine?.claimedAt) {
              <p class="tpp__muted">⏳ {{ 'payments.youClaimed' | t }}</p>
              <button type="button" class="jynlo-action" [disabled]="busy" (click)="claim(false)">{{ 'payments.undoClaim' | t }}</button>
            } @else {
              <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="claim(true)">{{ 'payments.claim' | t }}</button>
            }
          }
        } @else {
          <p class="tpp__muted">{{ (data.method === 'ONLINE' ? 'Paga-se aqui na app (MB WAY ou cartão) quando te inscreveres.' : data.method === 'TRANSFER' ? 'Paga-se por transferência ao organizador depois de te inscreveres.' : data.method === 'MBWAY' ? 'Paga-se por MB WAY ao organizador depois de te inscreveres.' : 'Paga-se ao organizador, no local.') | t }}</p>
        }
        <small class="tpp__muted">{{ (data.method === 'ONLINE' ? 'O pagamento vai direto para a conta Stripe do organizador. A Jynlo não recebe nem guarda dinheiro.' : 'O pagamento é feito diretamente ao organizador. A Jynlo não recebe nem guarda dinheiro.') | t }}</small>
        @if (error) { <p class="tpp__error" role="alert">{{ error }}</p> }
      </section>
    }
  `,
  styles: [`
    .tpp{display:grid;gap:.7rem;padding:1rem 1.1rem;border-radius:18px;border:1px solid rgba(63,216,180,.28);background:rgba(7,40,49,.55);margin:1rem 0}
    .tpp__head{display:flex;justify-content:space-between;align-items:center;gap:.75rem;flex-wrap:wrap}
    .tpp h2{margin:0;font-size:1.05rem}
    .tpp__count{font-size:.85rem;font-weight:800;color:#6ff0d4}
    .tpp__setup{display:grid;gap:.4rem}
    .tpp__setup label,.tpp__label{font-size:.85rem;font-weight:700}
    .tpp__setup input{min-height:44px;padding:0 .8rem;border-radius:12px;border:1px solid rgba(63,216,180,.35);background:#0a3340;color:#effffb;font:inherit;max-width:20rem}
    .tpp__row{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
    .tpp__list{list-style:none;margin:0;padding:0;display:grid;gap:.4rem}
    .tpp__list li{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;padding:.5rem .6rem;border-radius:12px;background:rgba(255,255,255,.04)}
    .tpp__name{flex:1 1 8rem;font-weight:700;overflow-wrap:anywhere}
    .tpp__state{font-size:.8rem;opacity:.8}
    .tpp__state.is-paid{color:#6ff0d4;opacity:1;font-weight:800}
    .tpp__state.is-claimed{color:#ffd27a;opacity:1}
    .tpp__phone{font-size:1.2rem;letter-spacing:.04em}
    .tpp__muted{opacity:.75;font-size:.82rem;margin:0}
    .tpp__ok{color:#6ff0d4;font-weight:800;margin:0}
    .tpp__error{color:#ffb4a8;margin:0}
    .tpp__warn{color:#ffd27a;margin:0;font-size:.85rem}
    .tpp p{margin:0}
  `]
})
export class TournamentPaymentsPanelComponent implements OnChanges, OnDestroy {
  @Input() communityId: number | null = null;
  @Input() tournamentId: number | null = null;
  /** INDIVIDUAL or TEAM: in team tournaments paid in the app the fee is per team. */
  @Input() entryType: string | null = null;

  data: TournamentPayments | null = null;
  busy = false;
  error = '';
  copied = false;
  feeDraft = '';
  phoneDraft = '';
  methodDraft: 'MBWAY' | 'IN_PERSON' | 'ONLINE' | 'TRANSFER' | null = null;
  ibanDraft = '';
  ibanHolderDraft = '';
  /** Organiser's own Stripe account (null = not checked yet). */
  onlineAccount: boolean | null = null;
  refundAsk: string | null = null;
  returned = false;
  private polls = 0;
  private pollTimer?: ReturnType<typeof setTimeout>;
  private readonly payments = inject(SessionPaymentService, { optional: true });

  // Optional so pages that embed the panel keep working in tests without HttpClient.
  private readonly http = inject(HttpClient, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  private load?: Subscription;

  private get base(): string {
    return `${environment.apiUrl}/api/communities/${this.communityId}/tournaments/${this.tournamentId}/payments`;
  }

  ngOnChanges(): void {
    this.load?.unsubscribe();
    this.data = null;
    this.error = '';
    if (!this.http || !this.communityId || !this.tournamentId) return;
    this.returned = typeof window !== 'undefined' && /[?&]pagamento=ok\b/.test(window.location.search);
    this.polls = 0;
    this.fetch();
  }

  private fetch(): void {
    if (!this.http) return;
    this.load?.unsubscribe();
    this.load = this.http.get<TournamentPayments>(this.base).pipe(timeout(10000)).subscribe({
      next: data => {
        this.apply(data);
        // Back from Stripe: the webhook usually lands within seconds.
        if (this.returned && data.method === 'ONLINE' && data.participant && !data.mine?.confirmedAt && this.polls++ < 10) {
          this.pollTimer = setTimeout(() => this.fetch(), 3000);
        } else if (data.mine?.confirmedAt) {
          this.returned = false;
          this.cdr.markForCheck();
        }
      },
      error: () => { /* optional panel: hidden when it cannot load */ }
    });
  }

  ngOnDestroy(): void { this.load?.unsubscribe(); if (this.pollTimer) clearTimeout(this.pollTimer); }

  feeExample() { return stripeFeeExample(this.feeDraft || 10); }

  pickOnline(): void {
    this.methodDraft = 'ONLINE';
    if (this.onlineAccount === null && this.payments) {
      this.payments.onlineStatus().subscribe({
        next: s => { this.onlineAccount = !!s.chargesEnabled; this.cdr.markForCheck(); },
        error: () => { this.onlineAccount = null; }
      });
    }
  }

  activateOnline(): void {
    if (!this.payments) return;
    const tab = window.open('', '_blank');
    this.payments.onlineOnboarding(window.location.pathname).subscribe({
      next: r => { if (tab) tab.location.href = r.url; else window.location.href = r.url;
        const back = () => { window.removeEventListener('focus', back); this.onlineAccount = null; this.pickOnline(); };
        window.addEventListener('focus', back); },
      error: e => { tab?.close(); this.error = bookingError(e, 'Não foi possível abrir a Stripe. Tenta outra vez.'); this.cdr.markForCheck(); }
    });
  }

  pay(): void {
    if (this.busy || !this.http) return;
    this.busy = true; this.error = ''; this.cdr.markForCheck();
    this.http.post<{ url: string }>(this.base + '/checkout', {}).pipe(timeout(15000)).subscribe({
      next: r => { window.location.href = r.url; },
      error: e => { this.busy = false; this.error = bookingError(e, 'Não foi possível abrir o pagamento. Tenta outra vez.'); this.cdr.markForCheck(); }
    });
  }

  get teamEntry(): boolean { return !!this.data?.perTeam || this.entryType === 'TEAM'; }

  refundTeam(teamId: number): void {
    this.refundAsk = null;
    this.run(this.http!.post<TournamentPayments>(this.base + '/refund-team', { teamId }));
  }

  refund(username: string): void {
    this.refundAsk = null;
    this.run(this.http!.post<TournamentPayments>(this.base + '/refund', { username }));
  }

  fee(): string | null { return formatPrice(this.data?.entryFeeCents, currentLang()); }
  phone(value: string): string { return phoneLabel(value); }

  copy(phone: string): void {
    const done = () => { this.copied = true; this.cdr.markForCheck(); setTimeout(() => { this.copied = false; this.cdr.markForCheck(); }, 2000); };
    try { void navigator.clipboard?.writeText(phone).then(done, () => {}); } catch { /* clipboard unavailable */ }
  }

  save(): void {
    const cents = parsePrice(this.feeDraft);
    if (cents === undefined) { this.error = t('Indica o preço em euros, por exemplo 24 ou 24,50.'); return; }
    const transfer = this.methodDraft === 'TRANSFER';
    if (transfer && !validIban(this.ibanDraft)) { this.error = t('IBAN inválido. Confirma se o copiaste bem.'); return; }
    if (transfer && this.ibanHolderDraft.trim().length < 2) { this.error = t('Indica o nome do titular da conta.'); return; }
    this.run(this.http!.put<TournamentPayments>(this.base,
      { entryFeeCents: cents, method: this.methodDraft, phone: this.methodDraft === 'MBWAY' ? this.phoneDraft.trim() : null,
        iban: transfer ? normaliseIban(this.ibanDraft) : null, ibanHolder: transfer ? this.ibanHolderDraft.trim() : null }));
  }
  clear(): void { this.methodDraft = null; this.run(this.http!.put<TournamentPayments>(this.base, { method: null })); }
  claim(paid: boolean): void { this.run(this.http!.post<TournamentPayments>(this.base + '/claim', { paid })); }
  confirm(username: string, paid: boolean): void { this.run(this.http!.post<TournamentPayments>(this.base + '/confirm', { username, paid })); }

  private run(request: Observable<TournamentPayments>): void {
    if (this.busy || !this.http) return;
    this.busy = true;
    this.error = '';
    this.cdr.markForCheck();
    request.pipe(timeout(10000)).subscribe({
      next: data => { this.busy = false; this.apply(data); },
      error: e => { this.busy = false; this.error = bookingError(e, 'Não foi possível guardar. Tenta outra vez.'); this.cdr.markForCheck(); }
    });
  }

  private apply(data: TournamentPayments): void {
    this.data = data;
    if (data.organiser) {
      this.methodDraft = data.method ?? this.methodDraft;
      if (data.method === 'ONLINE' && this.onlineAccount === null) this.pickOnline();
      this.phoneDraft = data.mbwayPhone ? phoneLabel(data.mbwayPhone) : this.phoneDraft;
      if (data.iban) this.ibanDraft = groupIban(data.iban);
      if (data.ibanHolder) this.ibanHolderDraft = data.ibanHolder;
      this.feeDraft = data.entryFeeCents === null || data.entryFeeCents === undefined ? this.feeDraft
        : (data.entryFeeCents / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');
    }
    this.cdr.markForCheck();
  }
}
