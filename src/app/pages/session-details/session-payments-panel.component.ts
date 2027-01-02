import { RouterLink } from '@angular/router';
import { appTranslate, appLocale } from '../../i18n/i18n.service';
import { PaymentMethodGuideComponent } from '../../shared/payment-method-guide/payment-method-guide.component';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { FreeGameProgress, OnlinePaymentStatus, PayMethod, SessionPayments, SessionPaymentService } from '../../services/session-payment.service';

/**
 * "Quem já pagou?" for a paid session. Players pay the organiser by MB WAY,
 * outside Jynlo; this panel shows where to pay and keeps the list.
 */
import { IbanDetailsComponent } from '../../shared/iban-details/iban-details.component';
import { groupIban, normaliseIban, validIban } from '../../shared/iban';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-session-payments-panel',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, IbanDetailsComponent, JyIconComponent, PaymentMethodGuideComponent],
  template: `
    <section class="session-payments" aria-labelledby="session-payments-title">
      <div class="session-payments__head">
        <h2 id="session-payments-title"><jy-icon name="ion:cash-outline"></jy-icon> {{ 'payments.title' | t }}</h2>
        @if (data) {
          <span class="session-payments__count" role="status">
            {{ 'payments.confirmedCount' | t:{ done: data.confirmedCount, total: data.playerCount } }}
          </span>
          @if (data.organiser) {
            <!-- The organiser's list is long: open it when needed, closed otherwise. -->
            <button type="button" class="session-payments__toggle" [attr.aria-expanded]="expanded"
              aria-controls="session-payments-body" (click)="toggle()">{{ (expanded ? 'Esconder' : 'Mostrar') | t }}
              <span aria-hidden="true">{{ expanded ? '▴' : '▾' }}</span></button>
          }
        }
      </div>

      @if (loading && !data) {
        <p class="session-payments__muted">{{ 'payments.loading' | t }}</p>
      } @else if (data && data.organiser && !expanded) {
      } @else if (data) {
        @if (data.organiser) {
          <div class="session-payments__setup" role="radiogroup" [attr.aria-label]="'payments.howLabel' | t">
            <span class="session-payments__label">{{ 'payments.howLabel' | t }}</span>
            <div class="session-payments__row">
              <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'MBWAY'"
                [class.jynlo-action--primary]="methodDraft === 'MBWAY'" [disabled]="busy" (click)="methodDraft = 'MBWAY'">
                <jy-icon name="ion:phone-portrait-outline"></jy-icon> {{ 'payments.methodMbway' | t }}</button>
              <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'IN_PERSON'"
                [class.jynlo-action--primary]="methodDraft === 'IN_PERSON'" [disabled]="busy" (click)="chooseInPerson()">
                <jy-icon name="mdi:handshake-outline"></jy-icon> {{ 'payments.methodInPerson' | t }}</button>
              <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'TRANSFER'"
                [class.jynlo-action--primary]="methodDraft === 'TRANSFER'" [disabled]="busy" (click)="methodDraft = 'TRANSFER'">
                <jy-icon name="ion:business-outline"></jy-icon> {{ 'Transferência (fora da app)' | t }}</button>
              @if (online?.available) {
                <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="methodDraft === 'ONLINE'"
                  [class.jynlo-action--primary]="methodDraft === 'ONLINE'" [disabled]="busy" (click)="chooseOnline()">
                  {{ 'payments.methodOnline' | t }}</button>
              }
            </div>
            <app-payment-method-guide [method]="methodDraft"></app-payment-method-guide>
            @if (methodDraft === 'ONLINE') {
              @if (online?.chargesEnabled) {
                <small class="session-payments__muted">{{ (data.method === 'ONLINE' ? 'payments.onlineChosen' : 'payments.onlineHint') | t }}</small>
              } @else {
                <small class="session-payments__muted">{{ 'payments.onlineHint' | t }}</small>
                <div class="session-payments__row">
                  <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="activateOnline()">
                    {{ 'payments.onlineActivate' | t }} ↗</button>
                </div>
                <small class="session-payments__muted">{{ 'payments.onlineActivateHint' | t }}</small>
              }
            }
            @if (methodDraft === 'MBWAY') {
              <label for="session-mbway-phone">{{ 'payments.mbwayLabel' | t }}</label>
              <div class="session-payments__row">
                <input id="session-mbway-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20"
                  [placeholder]="'payments.mbwayPlaceholder' | t" [(ngModel)]="phoneDraft" [disabled]="busy">
                <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy || !phoneDraft.trim()"
                  (click)="saveMbway()">{{ 'payments.save' | t }}</button>
              </div>
              <small class="session-payments__muted">{{ 'payments.mbwayHint' | t }}</small>
            }
            @if (methodDraft === 'TRANSFER') {
              <label for="session-iban">{{ 'IBAN que recebe' | t }}</label>
              <input id="session-iban" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="42"
                placeholder="PT50 0000 0000 0000 0000 0000 0" [(ngModel)]="ibanDraft" [disabled]="busy">
              <label for="session-iban-holder">{{ 'Nome do titular da conta' | t }}</label>
              <div class="session-payments__row">
                <input id="session-iban-holder" type="text" autocomplete="name" maxlength="70" [(ngModel)]="ibanHolderDraft" [disabled]="busy">
                <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy || !ibanDraft.trim() || !ibanHolderDraft.trim()"
                  (click)="saveTransfer()">{{ 'payments.save' | t }}</button>
              </div>
              <small class="session-payments__muted">{{ 'Só os jogadores inscritos veem o IBAN a partir do início do jogo. Pagam-te por transferência, marcam "Já paguei" e confirmas tu quando o dinheiro chegar. Sem comissões.' | t }}</small>
            }
          </div>
          @if (data.players.length === 0) {
            <p class="session-payments__muted">{{ 'payments.noPlayers' | t }}</p>
          } @else {
            <!-- «Na app»: Stripe marks each payment by itself, nothing to mark by hand. -->
            @if (data.method === 'MBWAY') {
              <p class="session-payments__muted session-payments__tip"><jy-icon name="ion:bulb-outline"></jy-icon>
                {{ 'Dica: no MB WAY, usa «Dividir conta» para pedir o dinheiro a todos de uma vez. Cada um só tem de aceitar.' | t }}</p>
            }
            @if (data.method !== 'ONLINE' && claimedPending().length > 1) {
              <div class="session-payments__row session-payments__all">
                <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="confirmClaimed()">
                  ✓ {{ 'Confirmar os que dizem que pagaram ({{n}})' | t:{ n: claimedPending().length } }}</button>
              </div>
            }
            @if (data.method !== 'ONLINE' && data.confirmedCount < data.playerCount) {
              <div class="session-payments__row session-payments__all">
                <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="confirmAll()">
                  ✓ {{ 'Marcar todos como pago ({{n}})' | t:{ n: data.playerCount - data.confirmedCount } }}</button>
              </div>
            } @else if (lastBatch.length) {
              <div class="session-payments__row session-payments__all" role="status">
                <span>{{ (lastBatch.length === 1 ? 'Marcaste 1 pagamento.' : 'Marcaste {{n}} pagamentos.') | t:{ n: lastBatch.length } }}</span>
                <button type="button" class="jynlo-action" [disabled]="busy" (click)="undoAll()">{{ 'Desfazer' | t }}</button>
              </div>
            }
            <ul class="session-payments__list">
              @for (player of data.players; track player.username) {
                <li>
                  <span class="session-payments__name">{{ player.guest ? (player.displayName || player.username) : '@' + player.username }}</span>
                  <span class="session-payments__state" [class.is-paid]="player.confirmedAt" [class.is-claimed]="!player.confirmedAt && player.claimedAt">
                    {{ (player.confirmedAt ? 'payments.stateConfirmed' : player.claimedAt ? 'payments.stateClaimed' : 'payments.stateUnpaid') | t }}
                  </span>
                  @if (player.paidOnline) {
                    @if (refundAsk === player.username) {
                      <button type="button" class="jynlo-action jynlo-action--danger" [disabled]="busy" (click)="refund(player.username)">
                        {{ 'Sim, devolver' | t }}</button>
                      <button type="button" class="jynlo-action" [disabled]="busy" (click)="refundAsk = null">{{ 'Cancelar' | t }}</button>
                    } @else {
                      <button type="button" class="jynlo-action" [disabled]="busy" (click)="refundAsk = player.username"
                        [title]="'Pago na app. Devolve o dinheiro pelo Stripe.' | t">{{ 'Devolver' | t }}</button>
                    }
                  } @else if (data.method !== 'ONLINE' || player.confirmedAt) {
                    <button type="button" class="jynlo-action" [class.jynlo-action--primary]="!player.confirmedAt" [disabled]="busy"
                      (click)="confirm(player.username, !player.confirmedAt)">
                      {{ (player.confirmedAt ? 'payments.undoConfirm' : 'payments.confirm') | t }}
                    </button>
                    @if (player.claimedAt && !player.confirmedAt && !player.guest) {
                      <button type="button" class="jynlo-action session-payments__not-received" [disabled]="busy"
                        (click)="notReceived(player.username)">{{ 'Não recebi' | t }}</button>
                    }
                  }
                </li>
              }
            </ul>
            @if (data.method && data.confirmedCount < data.playerCount) {
              <div class="session-payments__row">
                <button type="button" class="jynlo-action" [disabled]="busy || reminderBlocked()" (click)="remind()">
                  <jy-icon name="ion:notifications-outline"></jy-icon> {{ 'payments.remind' | t:{ count: data.playerCount - data.confirmedCount } }}</button>
                @if (reminderBlocked()) { <small class="session-payments__muted">{{ 'payments.remindedRecently' | t }}</small> }
              </div>
            }
            @if (showStripeNudge()) {
              <div class="session-payments__nudge">
                <strong>{{ 'Poupa trabalho a cobrar' | t }}</strong>
                <p>{{ 'Ainda faltam {{n}} pagamentos. Com os pagamentos na app, cada jogador paga na Jynlo (MB WAY ou cartão) e fica marcado como pago sozinho.' | t:{ n: data.playerCount - data.confirmedCount } }}</p>
                <div class="session-payments__row">
                  <a class="jynlo-action jynlo-action--primary" routerLink="/menu/edit-profile" fragment="online-payments-heading">{{ 'Ver como ativar' | t }}</a>
                  <button type="button" class="jynlo-action" (click)="snoozeStripeNudge()">{{ 'Agora não' | t }}</button>
                </div>
              </div>
            }
            @if (data.method) {
              <label class="session-payments__auto">
                <input type="checkbox" [checked]="!data.autoRemindersOff" [disabled]="busy"
                  (change)="setAutoReminders(!$any($event.target).checked)">
                <span>{{ 'Lembrar automaticamente quem falta pagar' | t }}
                  <small class="session-payments__muted">{{ 'No dia seguinte e 3 dias depois do jogo, às 19h. Depois recebes um resumo.' | t }}</small></span>
              </label>
            }
          }
        } @else {
          @if (data.me?.confirmedAt) {
            <p class="session-payments__ok">✅ {{ (paidByJynlo ? 'Este jogo foi por conta da Jynlo. Bom jogo!' : data.method === 'ONLINE' ? 'Pagamento recebido. Obrigado!' : 'payments.youConfirmed') | t }}</p>
          } @else {
            @if (data.method === 'ONLINE' && payNotYet(data.payOpensAt)) {
              <p><jy-icon name="ion:card-outline"></jy-icon> {{ 'Pagas {{amount}} aqui na app (MB WAY ou cartão). O botão para pagar aparece quando o jogo começar.' | t:{ amount: amountLabel() } }}</p>
            } @else if (data.method === 'ONLINE') {
              @if (checking) {
                <p class="session-payments__muted" role="status"><jy-icon name="ion:hourglass-outline"></jy-icon> {{ 'payments.onlineChecking' | t }}</p>
              } @else {
                @if (cancelled) { <p class="session-payments__muted">{{ 'payments.onlineCancelled' | t }}</p> }
                @if (freeGameCovers()) {
                  <p class="session-payments__ok" data-test="free-game">🎁 {{ 'Este jogo é por conta da Jynlo: completaste {{n}} jogos pagos na app.' | t:{ n: freeGame!.every } }}</p>
                  <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="payOnline()">
                    {{ 'Jogar por conta da Jynlo' | t }}</button>
                } @else {
                  <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="payOnline()">
                    <jy-icon name="ion:card-outline"></jy-icon> {{ 'payments.payOnline' | t:{ amount: amountLabel() } }} ↗</button>
                  <small class="session-payments__muted">{{ 'payments.payOnlineHint' | t }}</small>
                  @if (freeGame?.enabled && freeGame!.towardsNext > 0 && !freeGame!.available) {
                    <small class="session-payments__muted" data-test="free-game-progress">{{ '{{n}} de {{total}} jogos pagos na app para o próximo jogo por conta da Jynlo.' | t:{ n: freeGame!.towardsNext, total: freeGame!.every } }}</small>
                  } @else if (freeGame?.blockedReason && freeGame!.towardsNext >= freeGame!.every) {
                    <small class="session-payments__muted">{{ freeGame!.blockedReason | t }}</small>
                  }
                }
              }
            } @else if (data.method === 'MBWAY' && payNotYet(data.payOpensAt)) {
              <p><jy-icon name="ion:phone-portrait-outline"></jy-icon> {{ 'Pagas {{amount}} por MB WAY. O número para pagar aparece quando o jogo começar.' | t:{ amount: amountLabel() } }}</p>
            } @else if (data.method === 'TRANSFER' && payNotYet(data.payOpensAt)) {
              <p><jy-icon name="ion:business-outline"></jy-icon> {{ 'Pagas {{amount}} por transferência. O IBAN aparece quando o jogo começar.' | t:{ amount: amountLabel() } }}</p>
            } @else if (data.method === 'TRANSFER' && data.iban) {
              <app-iban-details [iban]="data.iban" [holder]="data.ibanHolder ?? null" [amount]="amountLabel()" [reference]="transferReference"></app-iban-details>
            } @else if (data.method === 'IN_PERSON') {
              <p>{{ 'payments.payInPerson' | t:{ amount: amountLabel() } }}</p>
            } @else if (data.mbwayPhone) {
              <p>{{ 'payments.payTo' | t:{ amount: amountLabel() } }}</p>
              <div class="session-payments__row">
                <strong class="session-payments__phone">{{ phoneLabel(data.mbwayPhone) }}</strong>
                <button type="button" class="jynlo-action" (click)="copyPhone(data.mbwayPhone)">
                  {{ (copied ? 'payments.copied' : 'payments.copy') | t }}
                </button>
              </div>
              <small class="session-payments__muted">{{ 'No MB WAY: Enviar dinheiro, colar o número e pôr {{amount}}.' | t:{ amount: amountLabel() } }}</small>
            } @else {
              <p class="session-payments__muted">{{ 'payments.noMbway' | t }}</p>
            }
            @if (data.method === 'ONLINE' || payNotYet(data.payOpensAt)) {
            } @else if (askPaid && !data.me?.claimedAt) {
              <div class="session-payments__ask" role="status">
                <strong>{{ 'payments.askPaid' | t:{ amount: amountLabel() } }}</strong>
                <div class="session-payments__row">
                  <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="claim(true)">{{ 'payments.askPaidYes' | t }}</button>
                  <button type="button" class="jynlo-action" [disabled]="busy" (click)="askPaid = false">{{ 'payments.askPaidNo' | t }}</button>
                </div>
              </div>
            } @else if (data.me?.claimedAt) {
              <p class="session-payments__muted"><jy-icon name="ion:hourglass-outline"></jy-icon> {{ 'payments.youClaimed' | t }}</p>
              <button type="button" class="jynlo-action" [disabled]="busy" (click)="claim(false)">{{ 'payments.undoClaim' | t }}</button>
            } @else {
              <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="claim(true)">{{ 'payments.claim' | t }}</button>
            }
          }
        }
        <small class="session-payments__muted">{{ 'payments.disclaimer' | t }}</small>
      }
      @if (error) { <p class="session-payments__error" role="alert">{{ error }}</p> }
    </section>`,
  styles: [`
    .session-payments__nudge{display:grid;gap:.4rem;padding:.8rem .9rem;border-radius:14px;border:1px solid rgba(46,230,200,.3);background:rgba(46,230,200,.07)}
    .session-payments__nudge p{margin:0;font-size:.9rem;opacity:.85}
    .session-payments__auto{display:flex;gap:.55rem;align-items:flex-start;font-size:.9rem;cursor:pointer}
    .session-payments__auto input{margin-top:.2rem;accent-color:#3fd8b4}
    .session-payments__auto span{display:grid;gap:.15rem}
    .session-payments{display:grid;gap:.7rem;padding:1rem 1.1rem;border-radius:18px;border:1px solid rgba(63,216,180,.28);background:rgba(7,40,49,.55);margin:1rem 0}
    .session-payments__head{display:flex;justify-content:space-between;align-items:center;gap:.75rem;flex-wrap:wrap}
    .session-payments__head h2{margin-right:auto}
    .session-payments__toggle{border:1px solid rgba(95,227,192,.35);background:transparent;color:inherit;border-radius:999px;padding:4px 12px;font-size:.8rem;cursor:pointer}
    .session-payments h2{margin:0;font-size:1.05rem}
    .session-payments__count{font-size:.85rem;font-weight:800;color:#6ff0d4}
    .session-payments__setup{display:grid;gap:.35rem}
    .session-payments__setup label,.session-payments__label{font-size:.85rem;font-weight:700}
    .session-payments__row{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
    .session-payments__row input{flex:1 1 12rem;min-height:44px;padding:0 .8rem;border-radius:12px;border:1px solid rgba(63,216,180,.35);background:#0a3340;color:#effffb;font:inherit}
    .session-payments__list{list-style:none;margin:0;padding:0;display:grid;gap:.4rem}
    .session-payments__list li{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;padding:.5rem .6rem;border-radius:12px;background:rgba(255,255,255,.04)}
    .session-payments__name{flex:1 1 8rem;font-weight:700;overflow-wrap:anywhere}
    .session-payments__state{font-size:.8rem;opacity:.8}
    .session-payments__state.is-paid{color:#6ff0d4;opacity:1;font-weight:800}
    .session-payments__state.is-claimed{color:#ffd27a;opacity:1}
    .session-payments__tip{display:flex;gap:.4rem;align-items:flex-start;margin:.2rem 0 .6rem}
    .session-payments__phone{font-size:1.2rem;letter-spacing:.04em}
    .session-payments__muted{opacity:.75;font-size:.82rem;margin:0}
    .session-payments__ask{display:grid;gap:.5rem;padding:.8rem;border-radius:14px;background:rgba(111,240,212,.12);border:1px solid rgba(111,240,212,.4)}
    .session-payments__ok{color:#6ff0d4;font-weight:800;margin:0}
    .session-payments__error{color:#ffb4a8;margin:0}
    .session-payments p{margin:0}
  `]
})
export class SessionPaymentsPanelComponent implements OnChanges, OnDestroy {
  /** Organiser view starts closed (remembered per browser); players always see how to pay. */
  expanded = (() => { try { return localStorage.getItem('jynlo:payments-open') === '1'; } catch { return false; } })();
  toggle(): void {
    this.expanded = !this.expanded;
    try { localStorage.setItem('jynlo:payments-open', this.expanded ? '1' : '0'); } catch { /* not remembered */ }
  }
  @Input({ required: true }) sessionId!: number;
  @Input() priceAmount: number | null = null;
  /** The latest payment details, so the page around it (price, MB WAY number) updates without a refresh. */
  @Output() changed = new EventEmitter<SessionPayments>();
  /** Opened from a "Pagamentos" button: show the list straight away. */
  @Input() set startOpen(value: boolean) { if (value) this.expanded = true; }

  data: SessionPayments | null = null;
  loading = false;
  busy = false;
  error = '';
  copied = false;
  /** After copying the MB WAY number: once they come back, ask "Já pagaste?" with a one-tap answer. */
  askPaid = false;
  phoneDraft = '';
  methodDraft: PayMethod | null = null;
  online: OnlinePaymentStatus | null = null;
  checking = false;
  cancelled = false;
  freeGame: FreeGameProgress | null = null;
  paidByJynlo = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('pagamento') === 'jynlo';
  private polls: ReturnType<typeof setTimeout>[] = [];
  private load?: Subscription;
  private loadedId = 0;

  constructor(private readonly payments: SessionPaymentService, private readonly cdr: ChangeDetectorRef) {}

  ngOnChanges(_changes: SimpleChanges): void {
    if (!this.sessionId || this.sessionId === this.loadedId) return;
    this.loadedId = this.sessionId;
    this.data = null;
    this.loading = true;
    this.load?.unsubscribe();
    this.load = this.payments.get(this.sessionId).pipe(timeout(10000)).subscribe({
      next: data => { this.apply(data); this.afterReturn(data); },
      error: () => { this.loading = false; this.error = appTranslate('Não foi possível carregar os pagamentos.'); this.cdr.markForCheck(); }
    });
  }

  ngOnDestroy(): void { this.load?.unsubscribe(); this.polls.forEach(clearTimeout); }

  chooseOnline(): void {
    this.methodDraft = 'ONLINE';
    if (this.online?.chargesEnabled && this.data?.method !== 'ONLINE') this.run(this.payments.setMethod(this.sessionId, 'ONLINE', null));
  }

  /** Stripe's own form for the organiser's account; it sends them back to this game. */
  activateOnline(): void {
    if (this.busy) return;
    this.busy = true;
    this.payments.onlineOnboarding('/menu/events/' + this.sessionId).pipe(timeout(20000)).subscribe({
      next: link => { this.busy = false; if (link?.url?.startsWith('https://')) window.location.href = link.url; },
      error: failure => { this.busy = false; this.fail(failure); }
    });
  }

  payOnline(): void {
    if (this.busy) return;
    this.busy = true;
    this.cancelled = false;
    this.payments.checkout(this.sessionId).pipe(timeout(20000)).subscribe({
      next: link => { this.busy = false; if (link?.url?.startsWith('https://')) window.location.href = link.url; },
      error: failure => { this.busy = false; this.fail(failure); }
    });
  }

  /** Back from Stripe: the confirmation arrives a moment later, so check again a few times. */
  private afterReturn(data: SessionPayments): void {
    const result = new URLSearchParams(window.location.search).get('pagamento');
    if (result === 'cancelado') { this.cancelled = true; this.cdr.markForCheck(); return; }
    if (result !== 'ok' || data.organiser || data.me?.confirmedAt || data.method !== 'ONLINE') return;
    this.checking = true;
    for (const wait of [2000, 5000, 10000, 20000]) {
      this.polls.push(setTimeout(() => this.payments.get(this.sessionId).subscribe({
        next: fresh => { this.apply(fresh); if (fresh.me?.confirmedAt || wait === 20000) { this.checking = false; this.cdr.markForCheck(); } },
        error: () => { if (wait === 20000) { this.checking = false; this.cdr.markForCheck(); } }
      }), wait));
    }
  }

  private fail(failure: { error?: { message?: unknown; reason?: unknown } } | null): void {
    const message = failure?.error?.message || failure?.error?.reason;
    this.error = typeof message === 'string' && message.length < 200 ? message : appTranslate('Não foi possível guardar. Tenta outra vez.');
    this.cdr.markForCheck();
  }

  amountLabel(): string {
    const value = Number(this.data?.priceAmount ?? this.priceAmount ?? 0);
    return value.toLocaleString(appLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }

  phoneLabel(phone: string): string {
    return /^\d{9}$/.test(phone) ? phone.slice(0, 3) + ' ' + phone.slice(3, 6) + ' ' + phone.slice(6) : phone;
  }

  copyPhone(phone: string): void {
    this.askPaid = true;
    const done = () => { this.copied = true; this.cdr.markForCheck(); setTimeout(() => { this.copied = false; this.cdr.markForCheck(); }, 2000); };
    try { void navigator.clipboard?.writeText(phone).then(done, () => {}); } catch { /* clipboard unavailable */ }
  }

  ibanDraft = '';
  ibanHolderDraft = '';
  /** Suggested transfer description, e.g. "Jynlo jogo 1652". */
  @Input() transferReference: string | null = null;

  saveTransfer(): void {
    if (!validIban(this.ibanDraft)) { this.error = appTranslate('IBAN inválido. Confirma se o copiaste bem.'); this.cdr.markForCheck(); return; }
    const iban = normaliseIban(this.ibanDraft);
    try { localStorage.setItem('jynlo.lastIban', iban); localStorage.setItem('jynlo.lastIbanHolder', this.ibanHolderDraft.trim()); } catch { /* not remembered */ }
    this.run(this.payments.setMethod(this.sessionId, 'TRANSFER', null, iban, this.ibanHolderDraft.trim()));
  }

  saveMbway(): void { this.run(this.payments.setMethod(this.sessionId, 'MBWAY', this.phoneDraft.trim())); }
  chooseInPerson(): void {
    this.methodDraft = 'IN_PERSON';
    if (this.data?.method !== 'IN_PERSON') this.run(this.payments.setMethod(this.sessionId, 'IN_PERSON', null));
  }
  /** Paying in the app opens after the game. */
  payNotYet(opensAt?: string | null): boolean {
    const at = opensAt ? Date.parse(opensAt) : NaN;
    return Number.isFinite(at) && Date.now() < at;
  }

  /**
   * Organiser still collecting by hand (MB WAY, transfer or in person) with 3+ places unpaid after payment
   * opened, and in-app payments available but not on: suggest them. "Agora não" hides it for 30 days.
   */
  showStripeNudge(): boolean {
    const d = this.data;
    if (!d?.organiser || !this.online?.available || this.online.chargesEnabled) return false;
    if (!d.method || d.method === 'ONLINE' || this.payNotYet(d.payOpensAt)) return false;
    if (d.playerCount - d.confirmedCount < SessionPaymentsPanelComponent.NUDGE_MIN_PENDING) return false;
    return !(this.nudgeSnoozedUntil() > Date.now());
  }
  snoozeStripeNudge(): void {
    try { localStorage.setItem(SessionPaymentsPanelComponent.NUDGE_KEY, String(Date.now() + 30 * 86400000)); } catch { /* shown again next time */ }
    this.nudgeHidden = true;
    this.cdr.markForCheck();
  }
  private nudgeHidden = false;
  private nudgeSnoozedUntil(): number {
    if (this.nudgeHidden) return Number.MAX_SAFE_INTEGER;
    try { return Number(localStorage.getItem(SessionPaymentsPanelComponent.NUDGE_KEY)) || 0; } catch { return 0; }
  }
  static readonly NUDGE_KEY = 'jynlo-stripe-nudge-until';
  static readonly NUDGE_MIN_PENDING = 3;

  remind(): void { this.run(this.payments.remind(this.sessionId)); }
  setAutoReminders(off: boolean): void { this.run(this.payments.setAutoReminders(this.sessionId, off)); }
  reminderBlocked(): boolean {
    const last = this.data?.lastReminderAt ? Date.parse(this.data.lastReminderAt) : NaN;
    return Number.isFinite(last) && Date.now() - last < 12 * 3600_000;
  }
  claim(paid: boolean): void { this.run(this.payments.claim(this.sessionId, paid)); }
  /** Asked inline (no browser dialog) before giving back an in-app payment. */
  refundAsk: string | null = null;
  refund(username: string): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.payments.refund(this.sessionId, username).pipe(timeout(20000)).subscribe({
      next: () => { this.busy = false; this.refundAsk = null; this.run(this.payments.get(this.sessionId)); },
      error: failure => {
        this.busy = false;
        const message = failure?.error?.message || failure?.error?.reason;
        this.error = typeof message === 'string' && message.length < 200 ? message : appTranslate('Não foi possível devolver. Tenta outra vez.');
        this.cdr.markForCheck();
      }
    });
  }
  confirm(username: string, paid: boolean): void { this.lastBatch = []; this.run(this.payments.confirm(this.sessionId, username, paid)); }
  /** Who "Marcar todos como pago" just marked, so "Desfazer" only touches those. */
  lastBatch: string[] = [];
  confirmAll(): void {
    if (this.busy || !this.data) return;
    this.lastBatch = this.data.players.filter(player => !player.confirmedAt).map(player => player.username);
    this.run(this.payments.confirmMany(this.sessionId, this.lastBatch, true));
  }
  /** Players who said "Já paguei" and wait for the organiser. */
  claimedPending(): string[] {
    return (this.data?.players ?? []).filter(p => p.claimedAt && !p.confirmedAt && !p.paidOnline).map(p => p.username);
  }
  confirmClaimed(): void {
    if (this.busy || !this.data) return;
    this.lastBatch = this.claimedPending();
    if (this.lastBatch.length) this.run(this.payments.confirmMany(this.sessionId, this.lastBatch, true));
  }
  /** "Não recebi": clears the player's claim and tells them to check the MB WAY. */
  notReceived(username: string): void {
    this.lastBatch = [];
    this.run(this.payments.notReceived(this.sessionId, username));
  }
  undoAll(): void {
    if (this.busy || !this.lastBatch.length) return;
    const undo = this.lastBatch;
    this.lastBatch = [];
    this.run(this.payments.confirmMany(this.sessionId, undo, false));
  }

  private run(request: ReturnType<SessionPaymentService['get']>): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    request.pipe(timeout(10000)).subscribe({
      next: data => { this.busy = false; this.apply(data); },
      error: failure => {
        this.busy = false;
        const message = failure?.error?.message || failure?.error?.reason;
        this.error = typeof message === 'string' && message.length < 200 ? message : appTranslate('Não foi possível guardar. Tenta outra vez.');
        this.cdr.markForCheck();
      }
    });
  }

  /** The next game is free and this one fits in the limit. */
  freeGameCovers(): boolean {
    const f = this.freeGame;
    return !!f && f.enabled && f.available && this.priceAmount != null && Math.round(this.priceAmount * 100) <= f.maxCents;
  }

  private apply(data: SessionPayments): void {
    this.data = data;
    if (!data.organiser && data.method === 'ONLINE' && !data.me?.confirmedAt && !this.freeGame) {
      this.payments.freeGame().pipe(timeout(10000)).subscribe({
        next: progress => { this.freeGame = progress; this.cdr.markForCheck(); },
        error: () => { /* the normal pay button stays */ }
      });
    }
    this.changed.emit(data);
    this.loading = false;
    if (data.organiser) {
      this.phoneDraft = data.mbwayPhone ? this.phoneLabel(data.mbwayPhone) : this.phoneDraft;
      if (data.iban) this.ibanDraft = groupIban(data.iban);
      if (data.ibanHolder) this.ibanHolderDraft = data.ibanHolder;
      if (!this.ibanDraft) { try { this.ibanDraft = groupIban(localStorage.getItem('jynlo.lastIban')); this.ibanHolderDraft = this.ibanHolderDraft || (localStorage.getItem('jynlo.lastIbanHolder') ?? ''); } catch { /* no memory */ } }
      this.methodDraft = data.method ?? this.methodDraft;
      if (!this.online) {
        this.payments.onlineStatus().pipe(timeout(10000)).subscribe({
          next: status => { this.online = status; this.cdr.markForCheck(); },
          error: () => { /* in-app payments simply stay hidden */ }
        });
      }
    }
    this.cdr.markForCheck();
  }
}
