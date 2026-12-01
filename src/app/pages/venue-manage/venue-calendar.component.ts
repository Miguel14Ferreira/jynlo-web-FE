import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, OnInit, Output } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { BookingCourt, BookingHours, VenueBooking } from '../../services/venue-booking.service';
import { CalendarLayout, addDays, calendarLayout, hhmm, weekStart } from './venue-calendar';

const DAY_SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** Bookings of a venue on a week calendar (one day at a time on narrow screens). */
@Component({
  selector: 'app-venue-calendar',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vc">
      <div class="vc__bar">
        <button type="button" class="jynlo-action jynlo-action--neutral" [attr.aria-label]="(narrow ? 'Dia anterior' : 'Semana anterior') | t" (click)="move(-1)">‹</button>
        <button type="button" class="jynlo-action jynlo-action--neutral" (click)="today()">{{ 'Hoje' | t }}</button>
        <button type="button" class="jynlo-action jynlo-action--neutral" [attr.aria-label]="(narrow ? 'Dia seguinte' : 'Semana seguinte') | t" (click)="move(1)">›</button>
        <strong class="vc__range">{{ rangeLabel }}</strong>
        <select [value]="courtId ?? ''" (change)="pickCourt($any($event.target).value)" [attr.aria-label]="'Campo' | t">
          <option value="">{{ 'Todos os campos' | t }}</option>
          @for (c of activeCourts; track c.id) { <option [value]="c.id">{{ c.name }}</option> }
        </select>
      </div>
      @if (layout.lanes > 1) {
        <p class="vc__legend">{{ 'Cada coluna do dia é um campo, pela ordem:' | t }} {{ laneNames }}</p>
      }
      <div class="vc__grid" [style.--vc-days]="layout.columns.length">
        <div class="vc__head"></div>
        @for (col of layout.columns; track col.date) {
          <div class="vc__head" [class.is-today]="col.date === todayDate">{{ dayName(col.day) }} <span>{{ col.date.slice(8, 10) }}/{{ col.date.slice(5, 7) }}</span></div>
        }
        <div class="vc__axis" [style.height.px]="height">
          @for (tk of layout.ticks; track tk.minutes) { <span [style.top.%]="tk.top">{{ tk.label }}</span> }
        </div>
        @for (col of layout.columns; track col.date) {
          <div class="vc__day" [style.height.px]="height">
            @for (tk of layout.ticks; track tk.minutes) { <i [style.top.%]="tk.top"></i> }
            @for (b of col.blocks; track b.id) {
              <button type="button" class="vc__block" [attr.data-status]="b.status" [class.is-paid]="b.paid" [class.is-selected]="b.id === selectedId"
                [style.top.%]="b.top" [style.height.%]="b.height"
                [style.left.%]="b.lane / b.lanes * 100" [style.width.%]="100 / b.lanes"
                [attr.aria-label]="blockLabel(b)" (click)="select.emit(b.id)">
                <strong>{{ time(b.startMin) }}@if (b.paid) { ✓ }</strong>
                <span>{{ b.courtName }}</span>
                <span>&#64;{{ b.user }}</span>
              </button>
            }
          </div>
        }
      </div>
      <p class="vc__keys">
        <span class="vc__key" data-status="PENDING">{{ 'Por responder' | t }}</span>
        <span class="vc__key" data-status="CONFIRMED">{{ 'Confirmada' | t }}</span>
        <span class="vc__key is-paid" data-status="CONFIRMED">{{ 'Paga' | t }} ✓</span>
      </p>
    </div>
  `,
  styles: [`
    .vc { display:grid; gap:.6rem; }
    .vc__bar { display:flex; flex-wrap:wrap; gap:.4rem; align-items:center; }
    .vc__bar .jynlo-action { min-width:44px; }
    .vc__range { margin-right:auto; }
    .vc__bar select { min-height:44px; border-radius:10px; border:1px solid rgba(63,216,180,.35); background:#0a3340; color:#eafff9; padding:0 .7rem; }
    .vc__legend, .vc__keys { margin:0; color:#b9d4d6; font-size:.8rem; }
    .vc__grid { display:grid; grid-template-columns:3rem repeat(var(--vc-days), minmax(0, 1fr)); column-gap:4px; }
    .vc__head { text-align:center; font-size:.8rem; font-weight:800; color:#b9d4d6; padding:.2rem 0 .4rem; }
    .vc__head span { font-weight:600; opacity:.8; }
    .vc__head.is-today { color:#62e6c4; }
    .vc__axis, .vc__day { position:relative; }
    .vc__axis span { position:absolute; right:.3rem; transform:translateY(-50%); font-size:.72rem; color:#8fb3b8; }
    .vc__day { border-radius:8px; background:rgba(10,41,55,.55); border:1px solid rgba(96,176,182,.18); overflow:hidden; }
    .vc__day i { position:absolute; left:0; right:0; border-top:1px solid rgba(96,176,182,.12); }
    .vc__block { position:absolute; box-sizing:border-box; padding:.2rem .3rem; border-radius:7px; border:1px solid; overflow:hidden; text-align:left;
      display:flex; flex-direction:column; gap:1px; font:inherit; font-size:.7rem; line-height:1.15; cursor:pointer; color:#0b1d26; }
    .vc__block span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .vc__block[data-status=PENDING], .vc__key[data-status=PENDING] { background:#fcd34d; border-color:#f59e0b; }
    .vc__block[data-status=CONFIRMED], .vc__key[data-status=CONFIRMED] { background:#7ae5c5; border-color:#2ce0c6; }
    .vc__block.is-paid, .vc__key.is-paid { background:#34d399; border-color:#059669; }
    .vc__block.is-selected { outline:3px solid #fff; outline-offset:-1px; z-index:2; }
    .vc__block:focus-visible { outline:3px solid #fff; }
    .vc__keys { display:flex; gap:.5rem; flex-wrap:wrap; }
    .vc__key { color:#0b1d26; font-weight:700; padding:.1rem .5rem; border-radius:999px; border:1px solid; }
  `]
})
export class VenueCalendarComponent implements OnInit, OnChanges {
  @Input() bookings: VenueBooking[] = [];
  @Input() courts: BookingCourt[] = [];
  @Input() hours: BookingHours[] = [];
  @Input() selectedId = 0;
  @Output() select = new EventEmitter<number>();

  narrow = false;
  /** First shown date: a Monday on wide screens, any day on narrow ones. */
  from = weekStart(new Date());
  courtId: number | null = null;
  layout: CalendarLayout = calendarLayout({ bookings: [], courts: [], hours: [], dates: [], courtId: null });
  readonly todayDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());

  ngOnInit(): void { this.measure(); if (this.narrow) this.from = this.todayDate; this.refresh(); }
  ngOnChanges(): void { this.refresh(); }

  @HostListener('window:resize')
  onResize(): void {
    const was = this.narrow; this.measure();
    if (was !== this.narrow) { this.from = this.narrow ? this.todayDate : weekStart(new Date(this.from + 'T12:00:00Z')); this.refresh(); }
  }

  get activeCourts(): BookingCourt[] { return this.courts.filter(c => c.active !== false); }
  get laneNames(): string { return this.activeCourts.map(c => c.name).join(' · '); }
  get height(): number { return Math.max(360, (this.layout.end - this.layout.start) / 60 * 44); }
  get rangeLabel(): string {
    const cols = this.layout.columns; if (!cols.length) return '';
    const d = (s: string) => s.slice(8, 10) + '/' + s.slice(5, 7);
    return cols.length === 1 ? d(cols[0].date) : d(cols[0].date) + ' – ' + d(cols[cols.length - 1].date);
  }
  dayName(day: number): string { return t(DAY_SHORT[day - 1]); }
  time(min: number): string { return hhmm(min); }
  blockLabel(b: { startMin: number; endMin: number; courtName: string; user: string; status: string; paid: boolean }): string {
    const state = b.status === 'PENDING' ? t('Por responder') : b.paid ? t('Paga') : t('Confirmada');
    return `${hhmm(b.startMin)}–${hhmm(b.endMin)} · ${b.courtName} · @${b.user} · ${state}`;
  }
  move(step: number): void { this.from = addDays(this.from, step * (this.narrow ? 1 : 7)); this.refresh(); }
  today(): void { this.from = this.narrow ? this.todayDate : weekStart(new Date()); this.refresh(); }
  pickCourt(value: string): void { this.courtId = value ? Number(value) : null; this.refresh(); }

  private measure(): void { this.narrow = typeof window !== 'undefined' && window.innerWidth < 640; }
  private refresh(): void {
    const dates = Array.from({ length: this.narrow ? 1 : 7 }, (_, i) => addDays(this.from, i));
    this.layout = calendarLayout({ bookings: this.bookings, courts: this.courts, hours: this.hours, dates, courtId: this.courtId });
  }
}
