import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t, appLocale } from '../../i18n/i18n.service';
import { VenueBookingService, VenueStats } from '../../services/venue-booking.service';

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const WEEKDAY_NAMES = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

type Delta = { text: string; up: boolean } | null;

/** Venue statistics for its managers: counts only, never who booked. */
@Component({
  selector: 'app-venue-stats',
  standalone: true,
  imports: [TranslatePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="vm__card vs" aria-labelledby="vm-stats">
      <div class="vs__head">
        <h2 id="vm-stats">{{ 'Estatísticas' | t }}</h2>
        <div class="vm__toggle" role="group" [attr.aria-label]="'Período' | t">
          @for (d of periods; track d) {
            <button type="button" class="jynlo-action" [class.jynlo-action--primary]="days === d"
              [attr.aria-pressed]="days === d" (click)="load(d, courtId)">{{ '{{n}} dias' | t:{ n: d } }}</button>
          }
        </div>
      </div>
      @if (courtId && courtName) {
        <p class="vs__filter">{{ 'A ver só: {{c}}' | t:{ c: courtName } }}
          <button type="button" class="vs__link" (click)="load(days, null)">{{ 'Ver todos os campos' | t }}</button></p>
      }
      @if (error) { <p class="vm__error" role="alert">{{ error }}</p> }
      @if (stats; as s) {
        <div class="vs__tiles">
          <div class="vs__tile">
            <span>{{ 'Reservas confirmadas' | t }} <i class="vs__info" tabindex="0" [attr.title]="info.confirmed | t" [attr.aria-label]="info.confirmed | t">ⓘ</i></span>
            <strong>{{ s.confirmed }}</strong>
            @if (delta(s.confirmed, s.previous?.confirmed); as d) { <em class="vs__delta" [class.is-down]="!d.up">{{ d.text }}</em> }
            <small>{{ '{{r}} pedidos · {{c}} canceladas · {{d}} recusadas' | t:{ r: s.requested, c: s.cancelled, d: s.declined } }}</small>
          </div>
          <div class="vs__tile">
            <span>{{ 'Ocupação' | t }} <i class="vs__info" tabindex="0" [attr.title]="info.occupancy | t" [attr.aria-label]="info.occupancy | t">ⓘ</i></span>
            <strong>{{ s.occupancyPercent === null ? '—' : s.occupancyPercent + '%' }}</strong>
            @if (pointsDelta(s.occupancyPercent, s.previous?.occupancyPercent); as d) { <em class="vs__delta" [class.is-down]="!d.up">{{ d.text }}</em> }
            <small>{{ s.occupancyPercent === null ? ('Define o horário e os campos para calcular.' | t)
              : ('{{a}} h reservadas por campo, por dia' | t:{ a: decimal(s.averageBookedHoursPerCourtPerDay ?? 0) }) }}</small>
          </div>
          <div class="vs__tile">
            <span>{{ 'Receita estimada' | t }} <i class="vs__info" tabindex="0" [attr.title]="info.revenue | t" [attr.aria-label]="info.revenue | t">ⓘ</i></span>
            <strong>{{ euros(s.estimatedRevenueCents) }}</strong>
            @if (delta(s.estimatedRevenueCents, s.previous?.estimatedRevenueCents); as d) { <em class="vs__delta" [class.is-down]="!d.up">{{ d.text }}</em> }
            <small>{{ '{{p}} reservas marcadas como pagas' | t:{ p: s.paidConfirmed } }}</small>
          </div>
          <div class="vs__tile" [class.vs__tile--warn]="(s.unpaidPast ?? 0) > 0">
            <span>{{ 'Por cobrar' | t }} <i class="vs__info" tabindex="0" [attr.title]="info.unpaid | t" [attr.aria-label]="info.unpaid | t">ⓘ</i></span>
            <strong>{{ euros(s.unpaidPastCents ?? 0) }}</strong>
            <small>{{ '{{n}} reservas já jogadas sem pagamento marcado' | t:{ n: s.unpaidPast ?? 0 } }}</small>
          </div>
          <div class="vs__tile">
            <span>{{ 'Jogadores' | t }} <i class="vs__info" tabindex="0" [attr.title]="info.players | t" [attr.aria-label]="info.players | t">ⓘ</i></span>
            <strong>{{ s.players }}</strong>
            @if (delta(s.players, s.previous?.players); as d) { <em class="vs__delta" [class.is-down]="!d.up">{{ d.text }}</em> }
            <small>{{ '{{r}} reservaram mais de uma vez' | t:{ r: s.returningPlayers } }}</small>
          </div>
          @if (!courtId) {
            <div class="vs__tile">
              <span>{{ 'Jogos no recinto' | t }}</span><strong>{{ s.games }}</strong>
              <small>{{ 'Jogos criados na Jynlo com este recinto' | t }}</small>
            </div>
          }
        </div>
        @if (s.previous) { <p class="vm__muted vs__compare">{{ 'Comparado com os {{n}} dias anteriores.' | t:{ n: s.days } }}</p> }

        @if (s.daily?.length) {
          <h3 class="vs__title">{{ (hasOccupancy(s) ? 'Ocupação por dia' : 'Reservas por dia') | t }}</h3>
          <div class="vs__cols vs__cols--days" role="img" [attr.aria-label]="dailySummary(s)">
            @for (p of s.daily; track p.date; let i = $index) {
              <div class="vs__col" [title]="dayLabel(p.date) + ': ' + (hasOccupancy(s) ? (p.occupancyPercent ?? 0) + '%' : p.confirmed)">
                <span class="vs__colbar" [style.height.%]="dailyHeight(s, i)"></span>
                <small>{{ dailyTick(s, i) }}</small>
              </div>
            }
          </div>
        }

        @if (s.courts.length && !courtId) {
          <h3 class="vs__title">{{ 'Ocupação por campo' | t }}</h3>
          <ul class="vs__bars" role="list">
            @for (c of s.courts; track c.courtId) {
              <li>
                <button type="button" class="vs__barbtn" (click)="load(days, c.courtId, c.name)"
                  [attr.aria-label]="('Ver só {{c}}' | t:{ c: c.name }) + ': ' + (c.occupancyPercent ?? 0) + '%'"
                  [title]="c.name + ': ' + (c.occupancyPercent ?? 0) + '% · ' + c.confirmed + ' ' + ('reservas' | t)">
                  <span class="vs__label">{{ c.name }}</span>
                  <span class="vs__track"><span class="vs__fill" [style.width.%]="c.occupancyPercent ?? 0"></span></span>
                  <span class="vs__value">{{ c.occupancyPercent === null ? '—' : c.occupancyPercent + '%' }}</span>
                </button>
              </li>
            }
          </ul>
          <p class="vm__muted vs__hint">{{ 'Carrega num campo para ver os números só desse campo.' | t }}</p>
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

        @if (s.quietSlots?.length) {
          <h3 class="vs__title">{{ 'Horas vazias' | t }}</h3>
          <p class="vm__muted">{{ 'Horários em que o recinto está aberto mas quase ninguém reserva. Um jogo aberto nestas horas aparece a quem procura jogo na zona.' | t }}</p>
          <ul class="vs__quiet" role="list">
            @for (q of s.quietSlots; track q.dayOfWeek + q.startTime) {
              <li>
                <span><strong>{{ weekdayName(q.dayOfWeek) | t }}</strong>, {{ q.startTime }}–{{ q.endTime }}
                  <small>· {{ '{{p}}% de ocupação' | t:{ p: q.occupancyPercent ?? 0 } }}</small></span>
                <a class="jynlo-action jynlo-action--neutral" [routerLink]="['/menu/createEvent']"
                  [queryParams]="{ venue: venueId > 0 ? venueId : null, when: q.nextDate + 'T' + q.startTime, sport: sport || null }">
                  {{ 'Criar jogo aberto' | t }}</a>
              </li>
            }
          </ul>
        }
        <p class="vm__muted vs__note">{{ 'A receita é estimada a partir do preço das reservas confirmadas. Só contagens: ninguém vê aqui quem reservou.' | t }}</p>
      } @else if (!error) {
        <p class="vm__muted">{{ 'A carregar…' | t }}</p>
      }
    </section>
  `,
  styles: [`
    .vs__head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
    .vs__filter{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0 0;color:#d6efee}
    .vs__link{background:none;border:0;padding:0;color:#5ef1d6;text-decoration:underline;cursor:pointer;font:inherit}
    .vs__tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0 6px}
    .vs__tile{display:grid;align-content:start;gap:3px;padding:12px 14px;border:1px solid rgba(90,206,189,.22);border-radius:12px;background:rgba(2,29,39,.46)}
    .vs__tile--warn{border-color:rgba(252,211,77,.45)}
    .vs__tile span{font-size:.8rem;color:#a9cfd2}
    .vs__tile strong{font-size:1.6rem;line-height:1.15;color:#f2fffc}
    .vs__tile small{font-size:.78rem;color:#9bbcc2;line-height:1.35}
    .vs__info{font-style:normal;cursor:help;opacity:.8;margin-left:2px}
    .vs__delta{font-style:normal;font-size:.8rem;font-weight:800;color:#7ae5c5}
    .vs__delta.is-down{color:#fca5a5}
    .vs__compare{margin:4px 0 0;font-size:.8rem}
    .vs__title{font-size:.95rem;margin:16px 0 8px;color:#e6fbf7}
    .vs__bars{list-style:none;margin:0;padding:0;display:grid;gap:6px}
    .vs__barbtn{width:100%;display:grid;grid-template-columns:minmax(90px,180px) 1fr 44px;align-items:center;gap:10px;font:inherit;font-size:.86rem;
      background:none;border:0;border-radius:8px;padding:4px 6px;color:inherit;cursor:pointer;text-align:left}
    .vs__barbtn:hover,.vs__barbtn:focus-visible{background:rgba(120,190,190,.1);outline:1px solid #22d9c5}
    .vs__hint{font-size:.78rem;margin:6px 0 0}
    .vs__label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#d6efee}
    .vs__track{height:12px;border-radius:4px;background:rgba(120,190,190,.14);overflow:hidden}
    .vs__fill{display:block;height:100%;border-radius:0 4px 4px 0;background:#22d3b8}
    .vs__value{text-align:right;color:#e6fbf7;font-variant-numeric:tabular-nums}
    .vs__split{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}
    .vs__cols{display:flex;align-items:flex-end;gap:4px;height:120px;padding-top:4px;border-bottom:1px solid rgba(120,190,190,.25)}
    .vs__cols--days{gap:2px}
    .vs__col{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
    .vs__colbar{display:block;width:100%;max-width:26px;min-height:2px;border-radius:4px 4px 0 0;background:#22d3b8}
    .vs__col small{font-size:.7rem;color:#9bbcc2;height:1.1em;margin-top:3px;white-space:nowrap}
    .vs__cols--hours{gap:2px}
    .vs__quiet{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:8px}
    .vs__quiet li{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;
      border:1px solid rgba(90,206,189,.22);border-radius:12px;color:#e6fbf7}
    .vs__quiet small{color:#9bbcc2}
    .vs__note{margin-top:12px}
  `]
})
export class VenueStatsComponent implements OnChanges {
  @Input({ required: true }) venueId = 0;
  /** Sport of the venue's courts, to prefill an open game in a quiet slot. */
  @Input() sport: string | null = null;
  private readonly api = inject(VenueBookingService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly periods = [7, 30, 90];
  readonly weekdays = WEEKDAYS;
  readonly info = {
    confirmed: 'Reservas com início neste período que confirmaste.',
    occupancy: 'Horas reservadas a dividir pelas horas em que os campos ativos estão abertos, segundo o horário de funcionamento.',
    revenue: 'Soma do preço das reservas confirmadas. O valor que recebes por MB WAY ou no local pode ser diferente.',
    unpaid: 'Reservas confirmadas que já aconteceram e em que ainda não marcaste «Pagamento recebido».',
    players: 'Jogadores diferentes com reservas confirmadas neste período.',
  };
  days = 30;
  courtId: number | null = null;
  courtName = '';
  stats: VenueStats | null = null;
  error = '';

  ngOnChanges(): void { if (this.venueId) this.load(this.days, this.courtId); }

  load(days: number, courtId: number | null, courtName = ''): void {
    this.days = days;
    if (courtId !== this.courtId) this.courtName = courtName;
    this.courtId = courtId;
    if (!courtId) this.courtName = '';
    this.error = '';
    this.api.stats(this.venueId, days, courtId).subscribe({
      next: s => { this.stats = s; this.cdr.markForCheck(); },
      error: () => { this.stats = null; this.error = t('Não foi possível carregar as estatísticas.'); this.cdr.markForCheck(); }
    });
  }

  decimal(n: number): string { return new Intl.NumberFormat(appLocale(), { maximumFractionDigits: 1 }).format(n); }

  euros(cents: number): string {
    return new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100);
  }

  /** «+12%» against the previous window; nothing when there is no base to compare with. */
  delta(now: number, before: number | null | undefined): Delta {
    if (before === null || before === undefined || before <= 0) return null;
    const change = Math.round((now - before) * 100 / before);
    if (change === 0) return { text: '=', up: true };
    return { text: (change > 0 ? '+' : '') + change + '%', up: change > 0 };
  }

  /** Occupancy changes are in percentage points («+3 p.p.»), not a percentage of a percentage. */
  pointsDelta(now: number | null, before: number | null | undefined): Delta {
    if (now === null || before === null || before === undefined) return null;
    const change = now - before;
    if (change === 0) return { text: '=', up: true };
    return { text: (change > 0 ? '+' : '') + change + ' p.p.', up: change > 0 };
  }

  pct(n: number, all: number[]): number {
    const max = Math.max(...all, 0);
    return max ? Math.round(n * 100 / max) : 0;
  }

  hasOccupancy(s: VenueStats): boolean { return (s.daily ?? []).some(p => p.occupancyPercent !== null); }

  dailyHeight(s: VenueStats, i: number): number {
    const days = s.daily ?? [];
    if (this.hasOccupancy(s)) return Math.min(100, days[i]?.occupancyPercent ?? 0);
    return this.pct(days[i]?.confirmed ?? 0, days.map(p => p.confirmed));
  }

  dayLabel(iso: string): string {
    return new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
  }

  /** A few dates under the evolution chart so it stays readable at 90 days. */
  dailyTick(s: VenueStats, i: number): string {
    const n = s.daily?.length ?? 0;
    const step = n <= 7 ? 1 : n <= 31 ? 7 : 30;
    return i % step === 0 ? this.dayLabel(s.daily![i].date) : '';
  }

  /** Hours from the first to the last with any booking (at least 8h–23h), so the chart is not mostly empty. */
  visibleHours(s: VenueStats): number[] {
    const used = s.confirmedByHour.map((n, h) => n ? h : -1).filter(h => h >= 0);
    const first = Math.min(8, ...used), last = Math.max(23, ...used);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  }

  weekdayName(isoDay: number): string { return WEEKDAY_NAMES[isoDay - 1] ?? ''; }

  weekdaySummary(s: VenueStats): string {
    return s.confirmedByWeekday.map((n, i) => `${t(WEEKDAYS[i])}: ${n}`).join(', ');
  }

  hourSummary(s: VenueStats): string {
    return s.confirmedByHour.map((n, h) => n ? `${h}h: ${n}` : '').filter(Boolean).join(', ') || t('Sem reservas');
  }

  dailySummary(s: VenueStats): string {
    const occ = this.hasOccupancy(s);
    return (s.daily ?? []).map(p => `${this.dayLabel(p.date)}: ${occ ? (p.occupancyPercent ?? 0) + '%' : p.confirmed}`).join(', ');
  }
}
