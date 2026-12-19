import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { environment } from '../../../environment/environment';

interface Item { id: number; sessionId: number; player: string; amountCents: number; createdAt: string; reimbursedAt: string | null; }
interface Payout { method: 'MBWAY' | 'TRANSFER'; mbwayPhone: string | null; iban: string | null; ibanHolder: string | null; }
interface OrganiserDue { organiser: string; fullName: string | null; email: string | null; games: number; totalCents: number; pendingCents: number; items: Item[]; payout: Payout | null; }
interface Month { month: string; totalCents: number; pendingCents: number; capCents: number; organisers: OrganiserDue[]; }

/** «Jogos por conta da Jynlo»: who to reimburse this month, and marking them as paid. */
@Component({
  selector: 'app-admin-free-games',
  standalone: true,
  imports: [TranslatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="afg">
      <a routerLink="/menu/admin" class="afg__back">← {{ 'Administração' | t }}</a>
      <h1>{{ 'Jogos por conta da Jynlo' | t }}</h1>
      <p class="afg__lead">{{ 'A cada 10 jogos pagos na app, o jogador tem um jogo grátis (até 5 €). O organizador recebe-o como pago; reembolsa-o no fim do mês e marca aqui.' | t }}</p>
      <div class="afg__months" role="group">
        @for (m of months; track m) {
          <button type="button" class="jynlo-action jynlo-action--compact" [class.jynlo-action--primary]="m === month" (click)="load(m)">{{ m }}</button>
        }
      </div>
      @if (error) { <p role="alert">{{ error | t }}</p> }
      @if (data) {
        <div class="afg__totals">
          <div><strong>{{ eur(data.totalCents) }}</strong><span>{{ 'Oferecido' | t }}</span></div>
          <div><strong>{{ eur(data.pendingCents) }}</strong><span>{{ 'Por reembolsar' | t }}</span></div>
          <div><strong>{{ eur(data.capCents) }}</strong><span>{{ 'Teto do mês' | t }}</span></div>
        </div>
        @if (!data.organisers.length) { <p class="afg__muted">{{ 'Ainda não há jogos por conta da Jynlo neste mês.' | t }}</p> }
        @for (o of data.organisers; track o.organiser) {
          <article class="afg__card">
            <header>
              <div><strong>{{ o.fullName || ('@' + o.organiser) }}</strong> <span class="afg__muted">&#64;{{ o.organiser }}{{ o.email ? ' · ' + o.email : '' }}</span></div>
              <strong>{{ eur(o.pendingCents) }}</strong>
            </header>
            @if (o.payout) {
              <p class="afg__pay">{{ o.payout.method === 'MBWAY' ? 'MB WAY' : 'IBAN' }}:
                <strong>{{ o.payout.method === 'MBWAY' ? o.payout.mbwayPhone : groupIban(o.payout.iban) }}</strong>
                @if (o.payout.method === 'TRANSFER') { <span class="afg__muted">({{ o.payout.ibanHolder }})</span> }
                <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="copy(o)">{{ copied === o.organiser ? ('Copiado' | t) : ('Copiar' | t) }}</button>
              </p>
            } @else {
              <p class="afg__muted">⏳ {{ 'A aguardar que o organizador indique onde quer receber.' | t }}</p>
            }
            <ul>
              @for (i of o.items; track i.id) {
                <li><a [routerLink]="['/menu/events', i.sessionId]">{{ 'Jogo' | t }} #{{ i.sessionId }}</a> · &#64;{{ i.player }} · {{ eur(i.amountCents) }}
                  @if (i.reimbursedAt) { <span class="afg__ok">✓ {{ 'Reembolsado' | t }}</span> }</li>
              }
            </ul>
            @if (o.pendingCents > 0 && o.payout) {
              <button type="button" class="jynlo-action jynlo-action--primary jynlo-action--compact" [disabled]="busy" (click)="reimbursed(o)">
                {{ 'Já paguei {{amount}} a este organizador' | t:{ amount: eur(o.pendingCents) } }}</button>
            }
          </article>
        }
      }
    </section>
  `,
  styles: [`
    .afg { max-width: 760px; margin: 0 auto; padding: 16px; display: grid; gap: 14px; }
    .afg__back { opacity: .8; }
    .afg h1 { margin: 0; }
    .afg__lead, .afg__muted { opacity: .75; margin: 0; }
    .afg__months { display: flex; gap: 6px; flex-wrap: wrap; }
    .afg__totals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
    .afg__totals div { display: grid; padding: 12px; border-radius: 12px; border: 1px solid rgba(124, 245, 200, .25); }
    .afg__totals span { font-size: 12px; opacity: .75; }
    .afg__card { padding: 12px 14px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, .12); display: grid; gap: 8px; }
    .afg__card header { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
    .afg__card ul { margin: 0; padding-left: 18px; display: grid; gap: 4px; }
    .afg__ok { color: #2EE6C8; font-weight: 600; }
    .afg__pay { margin: 0; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  `]
})
export class AdminFreeGamesComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  data: Month | null = null;
  month = '';
  months: string[] = [];
  busy = false;
  error = '';

  ngOnInit(): void {
    const now = new Date();
    for (let i = 0; i < 4; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      this.months.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
    }
    this.load(this.months[0]);
  }

  load(month: string): void {
    this.month = month;
    this.error = '';
    this.http.get<Month>(environment.apiUrl + '/api/admin/free-games', { params: { month } }).pipe(timeout(15000)).subscribe({
      next: d => { this.data = d; this.cdr.markForCheck(); },
      error: () => { this.error = 'Não foi possível carregar. Tenta de novo.'; this.cdr.markForCheck(); }
    });
  }

  reimbursed(o: OrganiserDue): void {
    if (this.busy) return;
    this.busy = true;
    this.http.post<Month>(environment.apiUrl + '/api/admin/free-games/reimbursed', { organiser: o.organiser, month: this.month })
      .pipe(timeout(15000)).subscribe({
        next: d => { this.busy = false; this.data = d; this.cdr.markForCheck(); },
        error: () => { this.busy = false; this.error = 'Não foi possível marcar. Tenta de novo.'; this.cdr.markForCheck(); }
      });
  }

  copied = '';

  copy(o: OrganiserDue): void {
    const value = o.payout?.method === 'MBWAY' ? o.payout.mbwayPhone : o.payout?.iban;
    if (!value) return;
    try { void navigator.clipboard?.writeText(value); } catch { /* copy by hand */ }
    this.copied = o.organiser;
    this.cdr.markForCheck();
  }

  groupIban(iban: string | null): string { return (iban ?? '').replace(/(.{4})(?!$)/g, '$1 '); }

  eur(cents: number): string {
    return (cents / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' });
  }
}
