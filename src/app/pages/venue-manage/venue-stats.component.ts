import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t, appLocale } from '../../i18n/i18n.service';
import { VenueBookingService, VenueStats } from '../../services/venue-booking.service';

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** Venue statistics for its managers: counts only, never who booked. */
@Component({
  selector: 'app-venue-stats',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="vm__card vs" aria-labelledby="vm-stats">
      <div class="vs__head">
        <h2 id="vm-stats">{{ 'Estatísticas' | t }}</h2>
        <div class="vm__toggle" role="group" [attr.aria-label]="'Período' | t">
          @for (d of periods; track d) {
            <button type="button" class="jynlo-action" [class.jynlo-action--primary]="days === d"
              [attr.aria-pressed]="days === d" (click)="load(d)">{{ '{{n}} dias' | t:{ n: d } }}</button>
          }
        </div>
      </div>
      @if (error) { <p class="vm__error" role="alert">{{ error }}</p> }
      @if (stats; as s) {
        <div class="vs__tiles">
          <div class="vs__tile"><span>{{ 'Reservas confirmadas' | t }}</span><strong>{{ s.confirmed }}</strong>
            <small>{{ '{{r}} pedidos · {{c}} canceladas · {{d}} recusadas' | t:{ r: s.requested, c: s.cancelled, d: s.declined } }}</small></div>
          <div class="vs__tile"><span>{{ 'Ocupação' | t }}</span>
            <strong>{{ s.occupancyPercent === null ? '—' : s.occupancyPercent + '%' }}</strong>
            <small>{{ s.occupancyPercent === null ? ('Define o horário e os campos para calcular.' | t) : ('{{h}} h reservadas de {{o}} h abertas' | t:{ h: hoursOf(s.bookedMinutes), o: hoursOf(s.openMinutes) }) }}</small></div>
          <div class="vs__tile"><span>{{ 'Receita estimada' | t }}</span><strong>{{ euros(s.estimatedRevenueCents) }}</strong>
            <small>{{ '{{p}} reservas marcadas como pagas' | t:{ p: s.paidConfirmed } }}</small></div>
          <div class="vs__tile"><span>{{ 'Jogadores' | t }}</span><strong>{{ s.players }}</strong>
            <small>{{ '{{r}} reservaram mais de uma vez' | t:{ r: s.returningPlayers } }}</small></div>
          <div class="vs__tile"><span>{{ 'Jogos no recinto' | t }}</span><strong>{{ s.games }}</strong>
            <small>{{ 'Jogos criados na Jynlo com este recinto' | t }}</small></div>
        </div>

        @if (s.courts.length) {
          <h3 class="vs__title">{{ 'Ocupação por campo' | t }}</h3>
          <ul class="vs__bars" role="list">
            @for (c of s.courts; track c.courtId) {
              <li [title]="c.name + ': ' + (c.occupancyPercent ?? 0) + '% · ' + c.confirmed + ' ' + ('reservas' | t)">
                <span class="vs__label">{{ c.name }}</span>
                <span class="vs__track"><span class="vs__fill" [style.width.%]="c.occupancyPercent ?? 0"></span></span>
                <span class="vs__value">{{ c.occupancyPercent === null ? '—' : c.occupancyPercent + '%' }}</span>
              </li>
            }
          </ul>
        }

        <div class="vs__split">
          <div>
            <h3 class="vs__title">{{ 'Reservas por dia da semana' | t }}</h3>
            <div class="vs__cols" role="img" [attr.aria-label]="weekdaySummary(s)">
              @for (n of s.confirmedByWeekday; track $index) {
                <div class="vs__col" [title]="(weekdays[$index] | t) + ': ' + n">
                  <span class="vs__colbar" [style.height.%]="pct(n, s.confirmedByWeekday)"></span>
                  <small>{{ weekdays[$index] | t }}</small>
                </div>
              }
            </div>
          </div>
          <div>
            <h3 class="vs__title">{{ 'Reservas por hora de início' | t }}</h3>
            <div class="vs__cols vs__cols--hours" role="img" [attr.aria-label]="hourSummary(s)">
              @for (h of visibleHours(s); track h) {
                <div class="vs__col" [title]="h + 'h: ' + s.confirmedByHour[h]">
                  <span class="vs__colbar" [style.height.%]="pct(s.confirmedByHour[h], s.confirmedByHour)"></span>
                  <small>{{ h % 3 === 0 ? h + 'h' : '' }}</small>
                </div>
              }
            </div>
          </div>
        </div>
        <p class="vm__muted vs__note">{{ 'A receita é estimada a partir do preço das reservas confirmadas. Só contagens: ninguém vê aqui quem reservou.' | t }}</p>
      } @else if (!error) {
        <p class="vm__muted">{{ 'A carregar…' | t }}</p>
      }
    </section>
  `,
  styles: [`
    .vs__head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
    .vs__tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0 6px}
    .vs__tile{display:grid;gap:3px;padding:12px 14px;border:1px solid rgba(90,206,189,.22);border-radius:12px;background:rgba(2,29,39,.46)}
    .vs__tile span{font-size:.8rem;color:#a9cfd2}
    .vs__tile strong{font-size:1.6rem;line-height:1.15;color:#f2fffc}
    .vs__tile small{font-size:.78rem;color:#9bbcc2;line-height:1.35}
    .vs__title{font-size:.95rem;margin:16px 0 8px;color:#e6fbf7}
    .vs__bars{list-style:none;margin:0;padding:0;display:grid;gap:8px}
    .vs__bars li{display:grid;grid-template-columns:minmax(90px,180px) 1fr 44px;align-items:center;gap:10px;font-size:.86rem}
    .vs__label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#d6efee}
    .vs__track{height:12px;border-radius:4px;background:rgba(120,190,190,.14);overflow:hidden}
    .vs__fill{display:block;height:100%;border-radius:0 4px 4px 0;background:#22d3b8}
    .vs__value{text-align:right;color:#e6fbf7;font-variant-numeric:tabular-nums}
    .vs__split{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}
    .vs__cols{display:flex;align-items:flex-end;gap:4px;height:120px;padding-top:4px;border-bottom:1px solid rgba(120,190,190,.25)}
    .vs__col{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
    .vs__colbar{display:block;width:100%;max-width:26px;min-height:2px;border-radius:4px 4px 0 0;background:#22d3b8}
    .vs__col small{font-size:.7rem;color:#9bbcc2;height:1.1em;margin-top:3px;white-space:nowrap}
    .vs__cols--hours{gap:2px}
    .vs__note{margin-top:12px}
  `]
})
export class VenueStatsComponent implements OnChanges {
  @Input({ required: true }) venueId = 0;
  private readonly api = inject(VenueBookingService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly periods = [7, 30, 90];
  readonly weekdays = WEEKDAYS;
  days = 30;
  stats: VenueStats | null = null;
  error = '';

  ngOnChanges(): void { if (this.venueId) this.load(this.days); }

  load(days: number): void {
    this.days = days;
    this.error = '';
    this.api.stats(this.venueId, days).subscribe({
      next: s => { this.stats = s; this.cdr.markForCheck(); },
      error: () => { this.stats = null; this.error = t('Não foi possível carregar as estatísticas.'); this.cdr.markForCheck(); }
    });
  }

  hoursOf(minutes: number): string { return String(Math.round(minutes / 6) / 10).replace('.', ','); }

  euros(cents: number): string {
    return new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100);
  }

  pct(n: number, all: number[]): number {
    const max = Math.max(...all, 0);
    return max ? Math.round(n * 100 / max) : 0;
  }

  /** Hours from the first to the last with any booking (at least 8h–23h), so the chart is not mostly empty. */
  visibleHours(s: VenueStats): number[] {
    const used = s.confirmedByHour.map((n, h) => n ? h : -1).filter(h => h >= 0);
    const first = Math.min(8, ...used), last = Math.max(23, ...used);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  }

  weekdaySummary(s: VenueStats): string {
    return s.confirmedByWeekday.map((n, i) => `${t(WEEKDAYS[i])}: ${n}`).join(', ');
  }

  hourSummary(s: VenueStats): string {
    return s.confirmedByHour.map((n, h) => n ? `${h}h: ${n}` : '').filter(Boolean).join(', ') || t('Sem reservas');
  }
}
