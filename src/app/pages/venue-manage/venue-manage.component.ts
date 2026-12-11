import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable, finalize } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import {
  BookingHours, BookingOffer, VenueBooking, VenueBookingService, RefundMode, formatPrice, lisbonDateTime, lisbonTime, VenuePayMethod, VenueOnlineStatus, VenueBlock, VenueTeam } from '../../services/venue-booking.service';
import { VenueService } from '../../services/venue.service';
import { DEMO_VENUE_ID } from './demo-venue-booking.service';
import { VenueCalendarComponent } from './venue-calendar.component';
import { VenueStatsComponent } from './venue-stats.component';
import { bookingError, currentLang } from '../../shared/venue-jynlo-booking/venue-jynlo-booking.component';

interface CourtRow { id: number | null; name: string; sport: string; price: string; slotMinutes: number; active: boolean; }
interface DayRow { day: number; ranges: { open: string; close: string }[]; }

const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`).concat('23:59');

export const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

/** Courts, opening hours and booking requests of a venue the person manages. */
export type VenueManageTab = 'requests' | 'stats' | 'courts' | 'payments' | 'team' | 'settings';
const VENUE_MANAGE_TABS: { id: VenueManageTab; label: string }[] = [
  { id: 'requests', label: 'Pedidos' },
  { id: 'stats', label: 'Estatísticas' },
  { id: 'courts', label: 'Campos e horário' },
  { id: 'payments', label: 'Pagamentos e regras' },
  { id: 'team', label: 'Equipa' },
  { id: 'settings', label: 'Definições' },
];

@Component({
  selector: 'app-venue-manage',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, VenueCalendarComponent, VenueStatsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="vm">
      @if (demo) {
        <p class="vm__demo" role="note">🧪 {{ 'Demonstração: são os ecrãs que um recinto usa, com dados de exemplo. Podes experimentar tudo; nada fica guardado e ninguém vê.' | t }}</p>
      } @else {
        <a class="vm__back" [routerLink]="['/menu/venues', venueId]">← {{ 'Voltar ao recinto' | t }}</a>
      }
      <header class="vm__hero">
        <span class="vm__kicker">{{ 'Gestão do recinto' | t }}</span>
        <h1>{{ venueName || ('Recinto' | t) }}</h1>
        @if (offer && loaded) {
          @if (paused) {
            <p class="vm__state">⏸ {{ 'Reservas em pausa. Os jogadores não veem horários livres até retomares.' | t }}</p>
          } @else if (offer.acceptsBookings) {
            <p class="vm__state is-on">✓ {{ 'Aceita reservas na Jynlo. Os jogadores já veem os teus horários livres.' | t }}</p>
          } @else {
            <p class="vm__state">{{ 'Ainda não aceita reservas: adiciona pelo menos um campo e o horário de funcionamento.' | t }}</p>
          }
        }
      </header>
      @if (adminSetup) {
        <p class="vm__admin" role="note">{{ 'Estás a configurar este recinto como administração da Jynlo. As reservas só abrem quando o recinto tiver um responsável aprovado, e é ele que responde aos pedidos.' | t }}</p>
      }
      @if (loadError) { <p class="vm__error" role="alert">{{ loadError }}</p> }

      @if (loaded) {
      <nav class="vm__tabs" role="tablist" [attr.aria-label]="'Secções da gestão do recinto' | t">
        @for (x of tabs; track x.id) {
          <button type="button" role="tab" class="vm__tab" [class.is-active]="tab === x.id" [attr.aria-selected]="tab === x.id"
            (click)="selectTab(x.id)">
            {{ x.label | t }}
            @if (x.id === 'requests' && pendingRequests > 0) { <span class="vm__tab-badge">{{ pendingRequests }}</span> }
            @if (x.id === 'courts' && needsSetup) { <span class="vm__tab-warn" [attr.title]="'Falta configurar' | t">!</span> }
          </button>
        }
      </nav>
      @if (!adminSetup) {
      @if (tab === 'requests') {
      <section class="vm__card" aria-labelledby="vm-requests">
        <div class="vm__requests-head">
          <h2 id="vm-requests">{{ 'Pedidos de reserva' | t }}</h2>
          <div class="vm__toggle" role="group" [attr.aria-label]="'Ver pedidos como' | t">
            <button type="button" class="jynlo-action" [class.jynlo-action--primary]="view === 'list'" [attr.aria-pressed]="view === 'list'"
              (click)="view = 'list'; selectedId = 0">{{ 'Lista' | t }}</button>
            <button type="button" class="jynlo-action" [class.jynlo-action--primary]="view === 'calendar'" [attr.aria-pressed]="view === 'calendar'"
              (click)="view = 'calendar'">📅 {{ 'Calendário' | t }}</button>
          </div>
        </div>
        @if (view === 'calendar') {
          <app-venue-calendar [bookings]="requests" [courts]="offer?.courts ?? []" [hours]="offer?.hours ?? []"
            [selectedId]="selectedId" (select)="selectedId = $event"></app-venue-calendar>
          @if (!selectedId) { <p class="vm__muted">{{ 'Toca numa reserva para ver os detalhes e responder.' | t }}</p> }
        }
        @if (!requests.length) { <p class="vm__muted">{{ 'Ainda não há pedidos.' | t }}</p> }
        @for (r of shownRequests; track r.id) {
          <article class="vm__request" [attr.data-status]="r.status">
            <div class="vm__request-main">
              <strong>{{ when(r.startAt) }}–{{ time(r.endAt) }} · {{ r.courtName }}</strong>
              <span class="vm__muted">&#64;{{ r.requesterUsername }}@if (price(r.priceCents); as p) { · {{ p }} }</span>
              @if (r.playerNote) { <span class="vm__note">“{{ r.playerNote }}”</span> }
            </div>
            <span class="vm__chip">{{ r.status === 'PENDING' && r.payBy ? ('À espera de pagamento' | t) : statusLabel(r.status) }}</span>
            @if (r.status === 'CONFIRMED') {
              <div class="vm__actions">
                <span class="vm__muted">{{ (r.paidConfirmedAt ? 'payments.stateConfirmed' : r.paidClaimedAt ? 'payments.stateClaimed' : 'payments.stateUnpaid') | t }}</span>
                <button type="button" class="jynlo-action" [class.jynlo-action--primary]="!r.paidConfirmedAt" [disabled]="busy"
                  (click)="confirmPaid(r, !r.paidConfirmedAt)">{{ (r.paidConfirmedAt ? 'payments.undoConfirm' : 'Pagamento recebido') | t }}</button>
                @if (cancellingId !== r.id) {
                  <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="startCancel(r)">{{ 'Cancelar reserva' | t }}</button>
                }
              </div>
              @if (cancellingId === r.id) {
                <div class="vm__confirm" role="group" [attr.aria-label]="'Cancelar esta reserva' | t">
                  <p><strong>{{ 'Cancelar esta reserva?' | t }}</strong></p>
                  <p class="vm__muted">{{ 'O jogador é avisado com o motivo.' | t }}</p>
                  <input type="text" maxlength="300" [placeholder]="'Motivo (obrigatório)' | t" [(ngModel)]="cancelReason"
                    [attr.aria-label]="'Motivo do cancelamento' | t">
                  @if (payMethod === 'ONLINE') {
                    <label class="vm__check"><input type="checkbox" [(ngModel)]="cancelRefund"> {{ 'Devolver o pagamento feito na app' | t }}</label>
                  } @else {
                    <p class="vm__muted">{{ 'Se o jogador já pagou, combinas a devolução diretamente com ele.' | t }}</p>
                  }
                  <div class="vm__actions">
                    <button type="button" class="jynlo-action jynlo-action--neutral" (click)="cancellingId = 0">{{ 'Voltar' | t }}</button>
                    <button type="button" class="jynlo-action jynlo-action--danger" [disabled]="busy || cancelReason.trim().length < 3"
                      (click)="cancelByVenue(r)">{{ 'Cancelar reserva' | t }}</button>
                  </div>
                </div>
              }
            }
            @if (r.status === 'PENDING' && r.payBy) {
              <p class="vm__muted">⏳ {{ 'O jogador está a pagar. A reserva fica confirmada sozinha quando o pagamento chegar.' | t }}</p>
            } @else if (r.status === 'PENDING') {
              <div class="vm__actions">
                <input type="text" maxlength="300" [placeholder]="'Mensagem (opcional)' | t" [(ngModel)]="notes[r.id]"
                  [attr.aria-label]="'Mensagem para o jogador' | t">
                <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="decide(r, true)">{{ 'Confirmar' | t }}</button>
                <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="decide(r, false)">{{ 'Recusar' | t }}</button>
              </div>
            }
            @if (!isBlocked(r.requesterUsername)) {
              @if (blocking === r.id) {
                <div class="vm__block" role="group" [attr.aria-label]="'Deixar de aceitar reservas deste jogador' | t">
                  <strong>{{ 'Deixar de aceitar reservas de {{u}}?' | t:{ u: '@' + r.requesterUsername } }}</strong>
                  <span class="vm__muted">{{ 'Os pedidos pendentes dele são recusados e ele deixa de poder pedir reservas aqui. Não é avisado do motivo e podes desfazer quando quiseres.' | t }}</span>
                  <div class="vm__actions">
                    @for (reason of blockReasons; track reason.id) {
                      <button type="button" class="jynlo-action" [class.jynlo-action--primary]="blockReason === reason.id"
                        (click)="blockReason = reason.id">{{ reason.label | t }}</button>
                    }
                  </div>
                  <div class="vm__actions">
                    <button type="button" class="jynlo-action jynlo-action--danger" [disabled]="busy || !blockReason" (click)="block(r)">{{ 'Bloquear reservas' | t }}</button>
                    <button type="button" class="jynlo-action jynlo-action--neutral" (click)="blocking = 0">{{ 'Cancelar' | t }}</button>
                  </div>
                </div>
              } @else if (r.status !== 'PENDING') {
                <button type="button" class="vm__link" (click)="blocking = r.id; blockReason = r.status === 'CONFIRMED' && !r.paidConfirmedAt ? 'NOT_PAID' : ''">
                  {{ 'Não aceitar mais reservas deste jogador' | t }}</button>
              }
            } @else {
              <span class="vm__muted vm__blocked">🚫 {{ 'Este jogador já não pode reservar aqui.' | t }}</span>
            }
          </article>
        }
        @if (requestError) { <p class="vm__error" role="alert">{{ requestError }}</p> }
      </section>
      }
      @if (tab === 'stats') { <app-venue-stats [venueId]="venueId" [sport]="offer?.courts?.[0]?.sport ?? null"></app-venue-stats> }
      @if (tab === 'team' && blocked.length) {
        <section class="vm__card" aria-labelledby="vm-blocked">
          <h2 id="vm-blocked">{{ 'Jogadores que já não podem reservar' | t }}</h2>
          <p class="vm__muted">{{ 'Só o recinto vê esta lista.' | t }}</p>
          @for (x of blocked; track x.id) {
            <div class="vm__blocked-row">
              <span><strong>&#64;{{ x.username }}</strong> <span class="vm__muted">· {{ reasonLabel(x.reason) | t }}</span></span>
              <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="unblock(x)">{{ 'Voltar a aceitar' | t }}</button>
            </div>
          }
        </section>
      }
      }

      @if (tab === 'team') {
      <section class="vm__card" aria-labelledby="vm-team">
        <h2 id="vm-team">{{ 'Equipa do recinto' | t }}</h2>
        <p class="vm__muted">{{ 'Todas as pessoas da equipa gerem o recinto: reservas, campos, horários e a própria equipa. Quem pedir para gerir este recinto aparece aqui para aprovares.' | t }}</p>
        @if (team) {
          @for (c of team.pendingClaims; track c.id) {
            <div class="vm__team-claim">
              <p><strong>&#64;{{ c.username }}</strong> {{ 'pediu para fazer parte da equipa' | t }}</p>
              <p class="vm__muted">«{{ c.roleDescription }}»</p>
              <div class="vm__team-actions">
                <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="teamBusy" (click)="decideTeamClaim(c.id, true)">{{ 'Aprovar' | t }}</button>
                <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="teamBusy" (click)="decideTeamClaim(c.id, false)">{{ 'Recusar' | t }}</button>
              </div>
            </div>
          }
          @for (m of team.members; track m.username) {
            <div class="vm__blocked-row">
              <span><strong>&#64;{{ m.username }}</strong></span>
              @if (removingMember === m.username) {
                <span class="vm__team-actions" role="status">
                  {{ 'Retirar da equipa?' | t }}
                  <button type="button" class="jynlo-action jynlo-action--danger" [disabled]="teamBusy" (click)="removeMember(m.username)">{{ 'Sim, retirar' | t }}</button>
                  <button type="button" class="jynlo-action jynlo-action--neutral" (click)="removingMember = ''">{{ 'Voltar' | t }}</button>
                </span>
              } @else if (team.members.length > 1) {
                <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="teamBusy" (click)="removingMember = m.username">{{ 'Retirar' | t }}</button>
              }
            </div>
          }
          <form class="vm__team-add" (ngSubmit)="addMember()">
            <label for="vm-team-add">{{ 'Adicionar pessoa pelo @utilizador da Jynlo' | t }}</label>
            <div class="vm__team-actions">
              <input id="vm-team-add" name="teamAdd" [(ngModel)]="newMember" autocomplete="off" [placeholder]="'@utilizador' | t" maxlength="60">
              <button type="submit" class="jynlo-action jynlo-action--primary" [disabled]="teamBusy || !newMember.trim()">{{ 'Adicionar' | t }}</button>
            </div>
          </form>
        } @else if (!teamError) {
          <p class="vm__muted" role="status">{{ 'A carregar…' | t }}</p>
        }
        @if (teamError) { <p class="vm__error" role="status">{{ teamError }}</p> }
        @if (teamDone) { <p class="vm__muted" role="status">{{ teamDone }}</p> }
      </section>
      }

      @if (tab === 'courts') {
      <section class="vm__card" aria-labelledby="vm-courts">
        <h2 id="vm-courts">{{ 'Campos' | t }}</h2>
        <p class="vm__muted">{{ 'O preço é por reserva. Recebes por MB WAY ou no local, como escolheres em baixo. Deixa em branco se preferires combinar no local.' | t }}</p>
        @for (c of courts; track $index) {
          <div class="vm__court">
            <label><span>{{ 'Nome' | t }}</span><input type="text" maxlength="80" [(ngModel)]="c.name" [placeholder]="'Ex.: Campo 1' | t"></label>
            <label><span>{{ 'Modalidade' | t }}</span><input type="text" maxlength="80" [(ngModel)]="c.sport" [placeholder]="'Ex.: Padel' | t"></label>
            <label><span>{{ 'Preço (€)' | t }}</span><input type="text" inputmode="decimal" maxlength="8" [(ngModel)]="c.price" [placeholder]="'No local' | t"></label>
            <label><span>{{ 'Duração' | t }}</span>
              <select [(ngModel)]="c.slotMinutes">
                @for (m of durations; track m) { <option [ngValue]="m">{{ m }} min</option> }
              </select>
            </label>
            <label class="vm__check"><input type="checkbox" [(ngModel)]="c.active"> {{ 'Disponível' | t }}</label>
            <button type="button" class="vm__remove" (click)="removeCourt(c)" [attr.aria-label]="'Remover {{name}}' | t:{ name: c.name || ('campo' | t) }"
              [title]="'Remover campo' | t">✕</button>
          </div>
        }
        <div class="vm__actions">
          <button type="button" class="jynlo-action jynlo-action--neutral" (click)="addCourt()">＋ {{ 'Adicionar campo' | t }}</button>
          <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="savingCourts" (click)="saveCourts()">
            {{ (savingCourts ? 'A guardar…' : 'Guardar campos') | t }}</button>
        </div>
        @if (courtsMessage) { <p class="vm__ok" role="status">{{ courtsMessage }}</p> }
        @if (courtsError) { <p class="vm__error" role="alert">{{ courtsError }}</p> }
      </section>
      }

      @if (tab === 'payments') {
      <section class="vm__card" aria-labelledby="vm-payment">
        <h2 id="vm-payment">{{ 'Pagamento das reservas' | t }}</h2>
        <p class="vm__muted">{{ 'Como queres receber as reservas? A Jynlo não cobra nada e não recebe nem guarda dinheiro.' | t }}</p>
        <div class="vm__paytypes" role="radiogroup" [attr.aria-label]="'Pagamento das reservas' | t">
          <div class="vm__paytype" [class.is-on]="payMethod === 'MBWAY' || payMethod === 'IN_PERSON'">
            <button type="button" class="vm__paytype-head" role="radio" [attr.aria-checked]="payMethod === 'MBWAY' || payMethod === 'IN_PERSON'"
              (click)="payMethod !== 'MBWAY' && payMethod !== 'IN_PERSON' ? payMethod = 'MBWAY' : null">
              <strong>🤝 {{ 'Pagamento fora da app (manual)' | t }}</strong>
              <span>{{ 'Confirmas o pedido e o jogador paga-te fora da app, da forma que escolheres.' | t }}</span>
            </button>
            @if (payMethod === 'MBWAY' || payMethod === 'IN_PERSON') {
              <div class="vm__actions" role="radiogroup" [attr.aria-label]="'Como recebes' | t">
                <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="payMethod === 'MBWAY'"
                  [class.jynlo-action--primary]="payMethod === 'MBWAY'" (click)="payMethod = 'MBWAY'">📱 {{ 'MB WAY para o número do recinto' | t }}</button>
                <button type="button" class="jynlo-action" role="radio" [attr.aria-checked]="payMethod === 'IN_PERSON'"
                  [class.jynlo-action--primary]="payMethod === 'IN_PERSON'" (click)="payMethod = 'IN_PERSON'">💶 {{ 'No recinto (dinheiro, cartão…)' | t }}</button>
              </div>
              @if (payMethod === 'MBWAY') {
                <label class="vm__field"><span>{{ 'Número MB WAY do recinto' | t }}</span>
                  <input type="tel" inputmode="tel" maxlength="20" placeholder="912 345 678" [(ngModel)]="payPhone"></label>
                <p class="vm__muted">{{ 'Só quem tem uma reserva confirmada vê este número.' | t }}</p>
              }
              <p class="vm__muted">{{ 'Marcas «Pagamento recebido» quando o dinheiro chegar.' | t }}</p>
            }
          </div>
          @if (online?.available) {
            <div class="vm__paytype" [class.is-on]="payMethod === 'ONLINE'">
              <button type="button" class="vm__paytype-head" role="radio" [attr.aria-checked]="payMethod === 'ONLINE'" (click)="payMethod = 'ONLINE'">
                <strong>⚡ {{ 'Pagamento na app (automático)' | t }}</strong>
                <span>{{ 'O jogador paga na Jynlo ao reservar, por MB WAY ou cartão, e a reserva fica confirmada sozinha.' | t }}</span>
              </button>
              @if (payMethod === 'ONLINE') {
                <p class="vm__muted">{{ 'Precisas de uma conta Stripe: o dinheiro vai direto para ela. A Stripe desconta a comissão dela (cerca de 1,5% + 0,25 € por pagamento); a Jynlo não cobra nada.' | t }}</p>
                @if (online?.chargesEnabled) {
                  <p class="vm__ok">✅ {{ 'A conta Stripe do recinto está ativa.' | t }}</p>
                  @if (demo) { <p class="vm__muted">{{ 'Na demonstração a ligação à Stripe é simulada. Nos recintos reais os pagamentos automáticos ainda não estão ligados.' | t }}</p> }
                } @else if (adminSetup) {
                  <p class="vm__muted">{{ 'Só quem gere o recinto pode ligar a conta Stripe da empresa.' | t }}</p>
                } @else {
                  <p class="vm__muted">{{ online?.connected ? ('Falta acabar o registo na Stripe.' | t) : ('Primeiro liga a conta Stripe do recinto. Os dados da empresa e o IBAN ficam na Stripe, não na Jynlo.' | t) }}</p>
                  <button type="button" class="jynlo-action" [disabled]="onboarding" (click)="startOnboarding()">
                    {{ (onboarding ? 'A abrir…' : (online?.connected ? 'Continuar na Stripe' : 'Ligar conta Stripe do recinto')) | t }}</button>
                }
              }
            </div>
          }
        </div>
        <div class="vm__actions">
          <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="savingPayment || !payMethod" (click)="savePayment()">
            {{ (savingPayment ? 'A guardar…' : 'Guardar pagamento') | t }}</button>
        </div>
        @if (paymentMessage) { <p class="vm__ok" role="status">{{ paymentMessage }}</p> }
        @if (paymentError) { <p class="vm__error" role="alert">{{ paymentError }}</p> }
      </section>
      }

      @if (tab === 'payments') {
      <section class="vm__card" aria-labelledby="vm-cancel-rules">
        <h2 id="vm-cancel-rules">{{ 'Regras de cancelamento' | t }}</h2>
        <p class="vm__muted">{{ 'As regras são tuas. Os jogadores veem-nas antes de pedir a reserva.' | t }}</p>
        <label class="vm__field"><span>{{ 'Os jogadores podem cancelar uma reserva confirmada' | t }}</span>
          <select [(ngModel)]="cancelHours">
            @for (h of cancelHourOptions; track h) {
              <option [ngValue]="h">{{ (h === 0 ? 'Até à hora do jogo' : '{{n}} h antes') | t:{ n: h } }}</option>
            }
          </select></label>
        <fieldset class="vm__radios">
          <legend>{{ 'Se cancelarem dentro do prazo, o pagamento feito na app' | t }}</legend>
          @for (m of refundModes; track m.id) {
            <label class="vm__check"><input type="radio" name="refundMode" [value]="m.id" [(ngModel)]="refundMode"> {{ m.label | t }}</label>
          }
        </fieldset>
        <p class="vm__muted">{{ 'Pedidos ainda sem resposta podem sempre ser retirados, e o que tiver sido pago volta ao jogador.' | t }}</p>
        <div class="vm__actions">
          <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="savingRules" (click)="saveRules()">
            {{ (savingRules ? 'A guardar…' : 'Guardar regras') | t }}</button>
        </div>
        @if (rulesMessage) { <p class="vm__ok" role="status">{{ rulesMessage }}</p> }
        @if (rulesError) { <p class="vm__error" role="alert">{{ rulesError }}</p> }
      </section>
      }

      @if (tab === 'courts') {
      <section class="vm__card" aria-labelledby="vm-hours">
        <h2 id="vm-hours">{{ 'Horário de funcionamento' | t }}</h2>
        <p class="vm__muted">{{ 'Os horários livres são criados a partir deste horário e da duração de cada campo.' | t }}</p>
        @for (d of week; track d.day) {
          <div class="vm__day">
            <strong>{{ weekday(d.day) | t }}</strong>
            @if (!d.ranges.length) { <span class="vm__muted">{{ 'Fechado' | t }}</span> }
            @for (r of d.ranges; track $index) {
              <span class="vm__range">
                <select [(ngModel)]="r.open" [attr.aria-label]="'Abre' | t">
                  @for (h of timeOptions(r.open); track h) { <option [value]="h">{{ h }}</option> }
                </select>
                –
                <select [(ngModel)]="r.close" [attr.aria-label]="'Fecha' | t">
                  @for (h of timeOptions(r.close); track h) { <option [value]="h">{{ h }}</option> }
                </select>
                <button type="button" class="vm__remove" (click)="removeRange(d, $index)" [attr.aria-label]="'Retirar período' | t">×</button>
              </span>
            }
            @if (d.ranges.length < 3) {
              <button type="button" class="vm__add" (click)="addRange(d)">＋ {{ 'Período' | t }}</button>
            }
          </div>
        }
        <div class="vm__actions">
          <button type="button" class="jynlo-action jynlo-action--neutral" (click)="copyMonday()">{{ 'Copiar segunda para todos os dias' | t }}</button>
          <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="savingHours" (click)="saveHours()">
            {{ (savingHours ? 'A guardar…' : 'Guardar horário') | t }}</button>
        </div>
        @if (hoursMessage) { <p class="vm__ok" role="status">{{ hoursMessage }}</p> }
        @if (hoursError) { <p class="vm__error" role="alert">{{ hoursError }}</p> }
      </section>
      }
      @if (isManager) {
        @if (tab === 'settings') {
      <section class="vm__card vm__presence" aria-labelledby="vm-presence">
          <h2 id="vm-presence">{{ 'A tua presença na Jynlo' | t }}</h2>
          <p class="vm__hint">{{ 'Sem custos e sem fidelização. Podes pausar ou sair quando quiseres.' | t }}</p>
          <div class="vm__presence-row">
            <div>
              <strong>{{ (paused ? 'Reservas em pausa' : 'Pausar reservas') | t }}</strong>
              <p class="vm__hint">{{ (paused ? 'Os campos, o horário e o pagamento continuam guardados. Retoma quando quiseres.' : 'Deixas de receber pedidos novos. Os campos, o horário e o pagamento ficam guardados e as reservas já feitas mantêm-se.') | t }}</p>
            </div>
            <button type="button" class="jynlo-action" [class.jynlo-action--primary]="paused" [class.jynlo-action--neutral]="!paused"
                    [disabled]="pausing" (click)="togglePause()">
              {{ (pausing ? 'A guardar…' : paused ? 'Retomar reservas' : 'Pausar reservas') | t }}</button>
          </div>
          <div class="vm__presence-row">
            <div>
              <strong>{{ 'Deixar de gerir este recinto' | t }}</strong>
              <p class="vm__hint">{{ 'A página do recinto continua na Jynlo, só deixas de ser responsável por ela. Podes voltar a pedir a gestão mais tarde.' | t }}</p>
            </div>
            @if (!askLeave) {
              <button type="button" class="jynlo-action jynlo-action--danger" (click)="askLeave = true">{{ 'Deixar de gerir' | t }}</button>
            }
          </div>
          @if (askLeave) {
            <div class="vm__confirm" role="group" aria-labelledby="vm-leave-q">
              <p id="vm-leave-q"><strong>{{ 'Deixar de gerir este recinto?' | t }}</strong></p>
              @if (upcomingConfirmed > 0) {
                <p>{{ (upcomingConfirmed === 1 ? 'Tens 1 reserva confirmada para os próximos dias. Avisamos o jogador de que se mantém combinada contigo.' : 'Tens {n} reservas confirmadas para os próximos dias. Avisamos os jogadores de que se mantêm combinadas contigo.') | t: { n: upcomingConfirmed } }}</p>
              }
              <p>{{ 'Se fores o último responsável, os pedidos por responder são recusados e os jogadores são avisados.' | t }}</p>
              <div class="vm__actions">
                <button type="button" class="jynlo-action jynlo-action--neutral" (click)="askLeave = false">{{ 'Voltar' | t }}</button>
                <button type="button" class="jynlo-action jynlo-action--danger" [disabled]="leaving" (click)="leave()">
                  {{ (leaving ? 'A sair…' : 'Sim, deixar de gerir') | t }}</button>
              </div>
            </div>
          }
          @if (presenceError) { <p class="vm__error" role="alert">{{ presenceError }}</p> }
        </section>
      }
      }
      }
    </main>
  `,
  styles: [`
    .vm__tabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 14px;padding:4px;border:1px solid rgba(90,206,189,.22);border-radius:14px;background:rgba(2,29,39,.46);scrollbar-width:thin}
    .vm__tab{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:8px 14px;border:0;border-radius:10px;background:transparent;color:#cfe9ea;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}
    .vm__tab:hover{background:rgba(120,190,190,.12)}
    .vm__tab:focus-visible{outline:2px solid #22d9c5;outline-offset:1px}
    .vm__tab.is-active{background:#22d3b8;color:#04211f}
    .vm__tab-badge{min-width:20px;padding:0 6px;border-radius:999px;background:#fcd34d;color:#3b2a00;font-size:.75rem;line-height:20px;text-align:center}
    .vm__tab-warn{width:18px;height:18px;border-radius:50%;background:#fca5a5;color:#3b0000;font-size:.75rem;line-height:18px;text-align:center}

    .vm__remove { align-self:end; width:2.5rem; height:2.5rem; border-radius:12px; border:1px solid rgba(255,180,180,.35); background:transparent; color:inherit; cursor:pointer; }
    .vm__remove:hover { background:rgba(255,180,180,.1); }
    .vm__paytypes { display:grid; gap:.7rem; margin:.4rem 0 .8rem; }
    .vm__paytype { display:grid; gap:.55rem; padding:.85rem; border-radius:16px; border:1px solid rgba(148,190,200,.25); }
    .vm__paytype.is-on { border-color:#62e6c4; background:rgba(98,230,196,.06); }
    .vm__paytype-head { display:grid; gap:.25rem; text-align:left; background:none; border:0; padding:0; color:inherit; cursor:pointer; font:inherit; }
    .vm__paytype-head span { opacity:.8; font-size:.92rem; }
    .vm__check { display:flex; align-items:center; gap:.45rem; margin:.3rem 0; }
    .vm__radios { border:0; padding:0; margin:.6rem 0; min-width:0; }
    .vm__radios legend { padding:0; margin-bottom:.3rem; font-weight:700; font-size:.85rem; }
    .vm__radios .vm__check { min-height:0; padding:.2rem 0; }
    .vm__confirm input[type=text] { width:100%; box-sizing:border-box; }
    .vm__presence-row { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:.6rem 1rem; padding:.7rem 0; border-top:1px solid rgba(255,255,255,.08); }
    .vm__presence-row > div { flex:1 1 16rem; min-width:0; }
    .vm__presence-row p { margin:.2rem 0 0; }
    .vm__confirm { grid-column:1/-1; width:100%; box-sizing:border-box; padding:.8rem .9rem; border-radius:14px; border:1px solid rgba(255,180,180,.35); background:rgba(255,180,180,.06); }
    .vm__confirm p { margin:.2rem 0 .5rem; }
    .vm__requests-head { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:.5rem; }
    .vm__toggle { display:flex; gap:.4rem; }
    .vm__demo { margin:0; padding:.7rem .9rem; border-radius:14px; border:1px dashed rgba(252,211,77,.5); background:rgba(252,211,77,.08); color:#fde68a; font-weight:700; }
    :host { display:block; min-height:100vh; background:radial-gradient(circle at top right, rgba(99,102,241,.13), transparent 34rem), linear-gradient(145deg, #07111f, #102f46); }
    .vm { max-width:900px; margin:0 auto; padding:6.4rem 1rem 4rem; display:grid; grid-template-columns:minmax(0,1fr); gap:1rem; color:#eafff9; }
    .vm > * { min-width:0; }
    .vm__hero h1 { overflow-wrap:anywhere; }
    .vm__back { color:#7ae5c5; font-weight:700; text-decoration:none; min-height:44px; display:inline-flex; align-items:center; }
    .vm__kicker { color:#62e6c4; font-size:.78rem; font-weight:800; letter-spacing:.08em; text-transform:uppercase; }
    .vm__hero h1 { margin:.2rem 0 .4rem; font-size:1.9rem; }
    .vm__state { margin:0; color:#fcd34d; font-weight:700; }
    .vm__state.is-on { color:#7ae5c5; }
    .vm__admin { margin:0; padding:.8rem 1rem; border-radius:14px; background:rgba(252,211,77,.12); color:#fde68a; font-weight:600; }
    .vm__card { display:grid; gap:.7rem; padding:1.1rem; border-radius:18px; border:1px solid rgba(96,176,182,.3); background:rgba(10,41,55,.65); }
    .vm__card h2 { margin:0; font-size:1.15rem; }
    .vm__muted { color:#b9d4d6; font-size:.88rem; margin:0; }
    .vm__request { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:.5rem; padding:.75rem 0; border-top:1px solid rgba(96,176,182,.2); }
    .vm__request-main { display:grid; gap:.2rem; min-width:0; overflow-wrap:anywhere; }
    .vm__block { grid-column:1 / -1; display:grid; gap:.5rem; padding:.8rem; border-radius:12px; background:rgba(255,180,180,.08); border:1px solid rgba(255,180,180,.25); }
    .vm__link { grid-column:1 / -1; justify-self:start; background:none; border:0; padding:.3rem 0; min-height:44px; color:#ffb4b4; font-weight:700; cursor:pointer; text-decoration:underline; }
    .vm__blocked { grid-column:1 / -1; }
    .vm__team-claim { padding:.6rem .8rem; margin:.4rem 0; border-radius:12px; border:1px solid rgba(94,230,208,.35); background:rgba(94,230,208,.06); }
    .vm__team-claim p { margin:.15rem 0; }
    .vm__team-actions { display:flex; gap:.5rem; align-items:center; flex-wrap:wrap; }
    .vm__team-add { margin-top:.8rem; display:grid; gap:.35rem; }
    .vm__team-add input { flex:1 1 180px; min-width:0; }
    .vm__blocked-row { display:flex; justify-content:space-between; align-items:center; gap:.6rem; flex-wrap:wrap; padding:.5rem 0; border-top:1px solid rgba(96,176,182,.2); }
    .vm__note { color:#dff7f1; font-style:italic; }
    .vm__chip { align-self:start; font-size:.75rem; font-weight:800; padding:.2rem .6rem; border-radius:999px; background:rgba(98,230,196,.15); color:#7ae5c5; }
    .vm__request[data-status=PENDING] .vm__chip { background:rgba(252,211,77,.15); color:#fcd34d; }
    .vm__request[data-status=DECLINED] .vm__chip, .vm__request[data-status=CANCELLED] .vm__chip { background:rgba(255,180,180,.12); color:#ffb4b4; }
    .vm__request .vm__actions { grid-column:1 / -1; }
    .vm__actions { display:flex; flex-wrap:wrap; gap:.5rem; align-items:center; }
    .vm__actions input { flex:1 1 200px; min-height:44px; }
    .vm__court { display:grid; grid-template-columns:minmax(0,2fr) minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) auto auto; gap:.5rem; align-items:end; }
    .vm__court > * { min-width:0; }
    .vm__court input, .vm__court select { width:100%; box-sizing:border-box; min-width:0; }
    .vm__court label { display:grid; gap:.25rem; font-size:.78rem; font-weight:700; color:#bfe9df; }
    input, select { min-height:44px; padding:0 .7rem; border-radius:10px; border:1px solid rgba(63,216,180,.35); background:#0a3340;
      color:#effffb; font:inherit; color-scheme:dark; }
    .vm__check { display:flex !important; align-items:center; gap:.4rem; min-height:44px; }
    .vm__check input { min-height:auto; }
    .vm__day { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; padding:.45rem 0; border-top:1px solid rgba(96,176,182,.15); }
    .vm__day > strong { width:6.5rem; }
    .vm__range { display:inline-flex; align-items:center; gap:.3rem; }
    /* Room for the time and for the list arrow on the right, so the arrow never sits on the numbers. */
    .vm__range select { width:8.2rem !important; min-width:8.2rem !important; padding:0 2.5rem 0 .95rem !important; font-size:1rem; font-weight:700; text-align:left; background-position:right .7rem center !important; }
    .vm__remove, .vm__add { min-height:44px; min-width:44px; border-radius:10px; border:1px solid rgba(96,176,182,.35); background:transparent;
      color:#dff7f1; font:inherit; font-weight:700; cursor:pointer; padding:0 .6rem; }
    .vm__ok { margin:0; color:#7ae5c5; font-weight:700; }
    .vm__field { display:grid; gap:.25rem; font-size:.78rem; font-weight:700; color:#bfe9df; max-width:20rem; }
    .vm__error { margin:0; color:#ffb4b4; }
    @media (max-width:700px) { .vm__court { grid-template-columns:minmax(0,1fr) minmax(0,1fr); } .vm__court > * { min-width:0; } .vm__court input, .vm__court select { width:100%; box-sizing:border-box; min-width:0; } }
  `]
})
export class VenueManageComponent implements OnInit {
  venueId = 0;
  venueName = '';
  /** The management data loaded, so this person really manages the venue. */
  loaded = false;
  offer: BookingOffer | null = null;
  requests: VenueBooking[] = [];
  /** Sections as tabs, like communities; the open tab is kept in the address (?tab=). */
  tab: VenueManageTab = 'requests';
  get tabs(): { id: VenueManageTab; label: string }[] {
    return VENUE_MANAGE_TABS.filter(x => !(this.adminSetup && (x.id === 'requests' || x.id === 'stats'))
      && !(x.id === 'settings' && !this.isManager));
  }
  get pendingRequests(): number { return this.requests.filter(r => r.status === 'PENDING' && !r.payBy).length; }
  get needsSetup(): boolean { return !!this.offer && (!this.offer.courts.length || !this.offer.hours.length); }
  selectTab(id: VenueManageTab): void {
    this.tab = id;
    this.cdr.markForCheck();
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: id === 'requests' ? null : id },
      queryParamsHandling: 'merge', replaceUrl: true });
  }
  private fixTab(): void {
    if (!this.tabs.some(x => x.id === this.tab)) this.tab = this.tabs[0]?.id ?? 'courts';
  }
  notes: Record<number, string> = {};
  courts: CourtRow[] = [];
  week: DayRow[] = [];
  readonly durations = [30, 60, 90, 120];
  busy = false;
  savingCourts = false;
  savingHours = false;
  savingPayment = false;
  payMethod: VenuePayMethod | null = null;
  online: VenueOnlineStatus | null = null;
  onboarding = false;
  payPhone = '';
  paymentMessage = '';
  paymentError = '';
  loadError = '';
  adminSetup = false;
  blocked: VenueBlock[] = [];
  team: VenueTeam | null = null;
  teamBusy = false;
  teamError = '';
  teamDone = '';
  newMember = '';
  removingMember = '';
  blocking = 0;
  blockReason = '';
  readonly blockReasons = [
    { id: 'NOT_PAID', label: 'Não pagou' }, { id: 'NO_SHOW', label: 'Não apareceu' },
    { id: 'BEHAVIOUR', label: 'Comportamento' }, { id: 'OTHER', label: 'Outro motivo' }];
  requestError = '';
  courtsMessage = '';
  courtsError = '';
  hoursMessage = '';
  hoursError = '';

  private readonly api = inject(VenueBookingService);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly venues = inject(VenueService);
  private readonly router = inject(Router);

  /** The venue's presence on Jynlo: pause new bookings, or stop managing it. */
  isManager = false;
  paused = false;
  upcomingConfirmed = 0;
  pausing = false;
  askLeave = false;
  leaving = false;
  presenceError = '';

  togglePause(): void {
    if (this.pausing) return;
    this.pausing = true;
    this.presenceError = '';
    this.api.pause(this.venueId, !this.paused).pipe(finalize(() => { this.pausing = false; this.cdr.markForCheck(); })).subscribe({
      next: s => { this.paused = !!s.paused; },
      error: e => { this.presenceError = bookingError(e, 'Não foi possível guardar. Tenta outra vez.'); }
    });
  }

  leave(): void {
    if (this.leaving) return;
    if (this.demo) {
      this.askLeave = false;
      this.presenceError = t('Na demonstração nada é apagado. Num recinto real, deixavas de o gerir aqui.');
      return;
    }
    this.leaving = true;
    this.presenceError = '';
    this.api.leave(this.venueId).pipe(finalize(() => { this.leaving = false; this.cdr.markForCheck(); })).subscribe({
      next: () => { void this.router.navigate(['/menu/venues', this.venueId]); },
      error: e => { this.presenceError = bookingError(e, 'Não foi possível sair da gestão. Tenta outra vez.'); }
    });
  }

  /** Demonstration panel (example venue held in memory). */
  demo = false;
  /** Booking requests as a list or on a calendar; on the calendar only the tapped booking is detailed below. */
  view: 'list' | 'calendar' = 'list';
  selectedId = 0;
  get shownRequests(): VenueBooking[] {
    return this.view === 'list' ? this.requests : this.requests.filter(r => r.id === this.selectedId);
  }

  ngOnInit(): void {
    const requested = this.route.snapshot.queryParamMap.get('tab');
    if (VENUE_MANAGE_TABS.some(x => x.id === requested)) this.tab = requested as VenueManageTab;
    this.demo = !!this.route.snapshot.data['venueDemo'];
    this.venueId = this.demo ? DEMO_VENUE_ID : Number(this.route.snapshot.paramMap.get('id')) || 0;
    this.applyOffer({ venueId: this.venueId, acceptsBookings: false, courts: [], hours: [] }, false);
    this.api.managed().subscribe({
      next: list => { this.venueName = list.find(v => v.venueId === this.venueId)?.name ?? ''; this.cdr.markForCheck(); },
      error: () => { /* name is optional */ }
    });
    this.api.managerOffer(this.venueId).subscribe({
      next: offer => { this.loaded = true; this.applyOffer(offer, true); this.applyPayment(offer); this.applyRules(offer); },
      error: e => { this.loadError = bookingError(e, 'Não foi possível carregar a gestão do recinto.'); this.cdr.markForCheck(); }
    });
    this.api.status(this.venueId).subscribe({
      next: s => {
        this.adminSetup = !s.manager && !!s.adminSetup;
        this.isManager = !!s.manager;
        this.fixTab();
        this.paused = !!s.paused;
        this.upcomingConfirmed = s.upcomingConfirmed ?? 0;
        if (this.adminSetup && !this.venueName) {
          this.venues.get(this.venueId).subscribe({ next: v => { this.venueName = v?.name ?? ''; this.cdr.markForCheck(); }, error: () => {} });
        }
        this.cdr.markForCheck();
      },
      error: () => { /* the page still works for managers */ }
    });
    this.loadRequests();
    this.api.blocked(this.venueId).subscribe({ next: list => { this.blocked = list; this.cdr.markForCheck(); }, error: () => {} });
    this.api.team(this.venueId).subscribe({
      next: team => { this.team = team; this.cdr.markForCheck(); },
      error: e => { this.teamError = bookingError(e, 'Não foi possível carregar a equipa.'); this.cdr.markForCheck(); }
    });
    this.api.onlineStatus(this.venueId).subscribe({
      next: status => { this.online = status; this.cdr.markForCheck(); },
      error: () => { /* automatic payments stay hidden */ }
    });
  }

  isBlocked(username: string): boolean {
    return this.blocked.some(x => x.username.toLowerCase() === (username ?? '').toLowerCase());
  }

  reasonLabel(reason: string): string {
    return this.blockReasons.find(x => x.id === reason)?.label ?? 'Outro motivo';
  }

  block(r: VenueBooking): void {
    if (this.busy || !this.blockReason) return;
    this.busy = true;
    this.requestError = '';
    this.api.blockRequester(r.id, this.blockReason).pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); })).subscribe({
      next: added => {
        this.blocked = [added, ...this.blocked.filter(x => x.id !== added.id)];
        this.blocking = 0;
        this.loadRequests();
      },
      error: e => { this.requestError = bookingError(e, 'Não foi possível guardar. Tenta outra vez.'); }
    });
  }

  private teamCall(call: Observable<VenueTeam>, done: string): void {
    if (this.teamBusy) return;
    this.teamBusy = true;
    this.teamError = '';
    this.teamDone = '';
    call.pipe(finalize(() => { this.teamBusy = false; this.cdr.markForCheck(); })).subscribe({
      next: team => { this.team = team; this.teamDone = done; this.removingMember = ''; },
      error: e => { this.teamError = bookingError(e, 'Não foi possível guardar. Tenta outra vez.'); }
    });
  }

  decideTeamClaim(claimId: number, approve: boolean): void {
    this.teamCall(this.api.decideTeamClaim(this.venueId, claimId, approve),
      approve ? t('Pedido aprovado: já faz parte da equipa.') : t('Pedido recusado.'));
  }

  addMember(): void {
    const handle = this.newMember.trim().replace(/^@/, '');
    if (!handle) return;
    this.teamCall(this.api.addTeamMember(this.venueId, handle), t('@{{u}} foi adicionado à equipa.', { u: handle }));
    this.newMember = '';
  }

  removeMember(username: string): void {
    this.teamCall(this.api.removeTeamMember(this.venueId, username), t('@{{u}} saiu da equipa.', { u: username }));
  }

  unblock(x: VenueBlock): void {
    if (this.busy) return;
    this.busy = true;
    this.api.unblock(this.venueId, x.id).pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); })).subscribe({
      next: list => { this.blocked = list; },
      error: e => { this.requestError = bookingError(e, 'Não foi possível guardar. Tenta outra vez.'); }
    });
  }

  startOnboarding(): void {
    if (this.onboarding) return;
    this.onboarding = true;
    this.paymentError = '';
    this.api.onlineOnboarding(this.venueId).pipe(finalize(() => { this.onboarding = false; this.cdr.markForCheck(); })).subscribe({
      next: link => {
        if (this.demo) {
          this.api.onlineStatus(this.venueId).subscribe(status => { this.online = status; this.cdr.markForCheck(); });
          return;
        }
        if (link?.url?.startsWith('https://')) window.location.href = link.url;
      },
      error: e => { this.paymentError = bookingError(e, 'Não foi possível abrir a Stripe. Tenta outra vez.'); }
    });
  }

  /** 24-hour times every 30 minutes (plus the saved value if it is off the grid). */
  timeOptions(current: string): string[] {
    return current && !HALF_HOURS.includes(current) ? [...HALF_HOURS, current].sort() : HALF_HOURS;
  }

  weekday(day: number): string { return WEEKDAYS[day - 1] ?? ''; }
  when(iso: string): string { return lisbonDateTime(iso); }
  time(iso: string): string { return lisbonTime(iso); }
  price(cents: number | null): string | null { return formatPrice(cents, currentLang()); }

  statusLabel(status: VenueBooking['status']): string {
    return t({ PENDING: 'Por responder', CONFIRMED: 'Confirmada', DECLINED: 'Recusada', CANCELLED: 'Cancelada' }[status]);
  }

  /** Takes the court out of the list; it is removed when the courts are saved (not if it still has bookings). */
  removeCourt(court: unknown): void {
    this.courts = this.courts.filter(x => x !== court);
    this.courtsMessage = t('Carrega em «Guardar campos» para confirmar.');
  }

  addCourt(): void {
    this.courts.push({ id: null, name: t('Campo {{n}}', { n: this.courts.length + 1 }), sport: '', price: '', slotMinutes: 60, active: true });
  }

  addRange(d: DayRow): void { d.ranges.push({ open: '09:00', close: '22:00' }); }
  removeRange(d: DayRow, index: number): void { d.ranges.splice(index, 1); }

  copyMonday(): void {
    const monday = this.week[0]?.ranges ?? [];
    for (const d of this.week.slice(1)) d.ranges = monday.map(r => ({ ...r }));
  }

  saveCourts(): void {
    const input = [];
    for (const c of this.courts) {
      const price = parsePrice(c.price);
      if (price === undefined) { this.courtsError = t('Indica o preço em euros, por exemplo 24 ou 24,50.'); return; }
      input.push({ id: c.id, name: c.name.trim(), sport: c.sport.trim() || null, priceCents: price, slotMinutes: c.slotMinutes, active: c.active });
    }
    this.savingCourts = true;
    this.courtsError = '';
    this.courtsMessage = '';
    this.api.saveCourts(this.venueId, input)
      .pipe(finalize(() => { this.savingCourts = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: offer => { this.applyOffer(offer, false); this.courtsMessage = t('Campos guardados.'); },
        error: e => { this.courtsError = bookingError(e, 'Não foi possível guardar os campos.'); }
      });
  }

  saveHours(): void {
    const input: BookingHours[] = [];
    for (const d of this.week) {
      for (const r of d.ranges) input.push({ dayOfWeek: d.day, openTime: r.open, closeTime: r.close });
    }
    this.savingHours = true;
    this.hoursError = '';
    this.hoursMessage = '';
    this.api.saveHours(this.venueId, input)
      .pipe(finalize(() => { this.savingHours = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: offer => { this.applyOffer(offer, true); this.hoursMessage = t('Horário guardado.'); },
        error: e => { this.hoursError = bookingError(e, 'Não foi possível guardar o horário.'); }
      });
  }

  decide(r: VenueBooking, confirm: boolean): void {
    if (this.busy) return;
    this.busy = true;
    this.requestError = '';
    const note = (this.notes[r.id] ?? '').trim() || null;
    (confirm ? this.api.confirm(r.id, note) : this.api.decline(r.id, note))
      .pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: updated => { this.requests = this.requests.map(x => x.id === updated.id ? updated : x); },
        error: e => { this.requestError = bookingError(e, 'Não foi possível responder ao pedido.'); }
      });
  }

  savePayment(): void {
    this.savingPayment = true;
    this.paymentError = '';
    this.paymentMessage = '';
    this.api.savePayment(this.venueId, this.payMethod, this.payMethod === 'MBWAY' ? this.payPhone.trim() : null)
      .pipe(finalize(() => { this.savingPayment = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: offer => { this.applyPayment(offer); this.paymentMessage = t('Pagamento guardado.'); },
        error: e => { this.paymentError = bookingError(e, 'Não foi possível guardar. Tenta outra vez.'); }
      });
  }

  confirmPaid(r: VenueBooking, paid: boolean): void {
    if (this.busy) return;
    this.busy = true;
    this.requestError = '';
    this.api.confirmPaid(r.id, paid)
      .pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: updated => { this.requests = this.requests.map(x => x.id === updated.id ? updated : x); },
        error: e => { this.requestError = bookingError(e, 'Não foi possível guardar. Tenta outra vez.'); }
      });
  }

  /** Cancellation rules the venue sets. */
  readonly cancelHourOptions = [0, 2, 6, 12, 24, 48];
  readonly refundModes: { id: RefundMode; label: string }[] = [
    { id: 'MANUAL', label: 'Decido caso a caso' },
    { id: 'ALWAYS', label: 'É devolvido automaticamente' },
    { id: 'NEVER', label: 'Não é devolvido' }
  ];
  cancelHours = 0;
  refundMode: RefundMode = 'MANUAL';
  savingRules = false;
  rulesMessage = '';
  rulesError = '';
  cancellingId = 0;
  cancelReason = '';
  cancelRefund = false;

  saveRules(): void {
    if (this.savingRules) return;
    this.savingRules = true;
    this.rulesMessage = '';
    this.rulesError = '';
    this.api.saveCancellation(this.venueId, this.cancelHours, this.refundMode)
      .pipe(finalize(() => { this.savingRules = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: offer => { this.applyRules(offer); this.rulesMessage = t('Regras guardadas.'); },
        error: e => { this.rulesError = bookingError(e, 'Não foi possível guardar as regras.'); }
      });
  }

  startCancel(r: VenueBooking): void {
    this.cancellingId = r.id;
    this.cancelReason = '';
    this.cancelRefund = false;
  }

  cancelByVenue(r: VenueBooking): void {
    if (this.busy || this.cancelReason.trim().length < 3) return;
    this.busy = true;
    this.requestError = '';
    this.api.cancelByVenue(r.id, this.cancelReason.trim(), this.payMethod === 'ONLINE' && this.cancelRefund)
      .pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: updated => { this.cancellingId = 0; this.requests = this.requests.map(x => x.id === updated.id ? updated : x); },
        error: e => { this.requestError = bookingError(e, 'Não foi possível cancelar a reserva.'); }
      });
  }

  private applyRules(offer: BookingOffer): void {
    this.cancelHours = offer.cancelHours ?? 0;
    this.refundMode = offer.refundMode ?? 'MANUAL';
  }

  private applyPayment(offer: BookingOffer): void {
    // MB WAY comes pre-selected until the venue saves its choice.
    this.payMethod = offer.paymentMethod ?? 'MBWAY';
    this.payPhone = offer.mbwayPhone ? offer.mbwayPhone.replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3') : this.payPhone;
  }

  private loadRequests(): void {
    this.api.venueRequests(this.venueId).subscribe({
      next: list => { this.requests = list; this.cdr.markForCheck(); },
      error: e => { if (this.loaded) this.requestError = bookingError(e, 'Não foi possível carregar os pedidos.'); this.cdr.markForCheck(); }
    });
  }

  private applyOffer(offer: BookingOffer, withHours: boolean): void {
    this.offer = offer;
    this.courts = offer.courts.map(c => ({
      id: c.id, name: c.name, sport: c.sport ?? '', slotMinutes: c.slotMinutes, active: c.active,
      price: c.priceCents === null || c.priceCents === undefined ? '' : (c.priceCents / 100).toFixed(2).replace('.', ',').replace(/,00$/, '')
    }));
    if (withHours || !this.week.length) {
      this.week = [1, 2, 3, 4, 5, 6, 7].map(day => ({
        day, ranges: offer.hours.filter(h => h.dayOfWeek === day).map(h => ({ open: h.openTime, close: h.closeTime }))
      }));
    }
    this.cdr.markForCheck();
  }
}

/** "24", "24,5" or "24.50" → cents; '' → null (price at the venue); invalid → undefined. */
export function parsePrice(value: string): number | null | undefined {
  const raw = (value ?? '').trim().replace('€', '').trim();
  if (!raw) return null;
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(raw)) return undefined;
  return Math.round(Number(raw.replace(',', '.')) * 100);
}
