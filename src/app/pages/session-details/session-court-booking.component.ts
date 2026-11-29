import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { VenueBookingService } from '../../services/venue-booking.service';
import { finalize, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';

export interface CourtBooking {
  organiser: boolean; bookingUrl: string | null; suggestedUrl: string | null;
  venueName: string | null; booked: boolean; bookedAt: string | null; editable: boolean;
}

/**
 * "Campo": one tick for the organiser ("Já está reservado"); players see whether the
 * court is guaranteed. How it was booked (phone, club site, Jynlo) is not asked here.
 */
@Component({
  selector: 'app-session-court-booking',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (data; as booking) { @if (!past || booking.booked) {
      <section class="court-booking" [class.is-booked]="booking.booked" aria-labelledby="court-booking-title">
        <h2 id="court-booking-title">{{ 'Campo' | t }}</h2>
        @if (booking.editable && !past) {
          <label class="court-booking__check">
            <input type="checkbox" [checked]="booking.booked" [disabled]="saving" (change)="save(!booking.booked)">
            <span>{{ 'Já está reservado' | t }}</span>
          </label>
          @if (jynloBookable && !booking.booked) {
            <a class="court-booking__link" [routerLink]="['/menu/venues', venueId]" [queryParams]="{ session: sessionId }">
              {{ 'Reservar na Jynlo' | t }} →</a>
          }
        } @else {
          <span class="court-booking__state">{{ (booking.booked ? '✓ Campo reservado' : 'O organizador ainda vai reservar o campo.') | t }}</span>
        }
        @if (error) { <small role="alert">{{ error }}</small> }
      </section>
    } }
  `,
  styles: [`
    .court-booking { display:flex; align-items:center; gap:.5rem 1rem; flex-wrap:wrap; margin:.75rem 0; padding:.7rem 1rem;
      border-radius:14px; border:1px solid rgba(96,176,182,.3); background:rgba(10,41,55,.65); }
    .court-booking.is-booked { border-color:rgba(94,230,200,.55); }
    .court-booking h2 { margin:0; font-size:1rem; line-height:1.2; }
    .court-booking__check { display:inline-flex; align-items:center; gap:.45rem; margin:0; padding:0; font-weight:700; line-height:1.2; cursor:pointer; }
    .court-booking__check span { margin:0; padding:0; }
    .court-booking__check input { width:18px; height:18px; min-height:0; margin:0; padding:0; flex:none; accent-color:#2ce0c6; }
    .court-booking__state { font-size:.88rem; color:#b9d4d6; }
    .court-booking.is-booked .court-booking__state { color:#7ae5c5; font-weight:800; }
    .court-booking__link { margin-left:auto; color:#5fe3c0; font-weight:700; font-size:.85rem; }
    small[role=alert] { color:#ffb4b4; width:100%; }
  `]
})
export class SessionCourtBookingComponent implements OnChanges {
  @Input() sessionId: number | null = null;
  /** Only organisers and players who joined can see the court booking. */
  @Input() allowed = false;
  /** Venue of the game: when it takes Jynlo bookings the organiser books it here. */
  @Input() venueId: number | null = null;
  /** After kick-off a booking reminder makes no sense: hide it unless the court was booked. */
  @Input() past = false;
  jynloBookable = false;
  private readonly bookingsApi = inject(VenueBookingService, { optional: true });

  data: CourtBooking | null = null;
  draftUrl = '';
  saving = false;
  error = '';
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  get openUrl(): string | null {
    const raw = (this.draftUrl.trim() || this.data?.bookingUrl || this.data?.suggestedUrl || '').trim();
    if (!raw) return null;
    const url = /^[a-z]+:\/\//i.test(raw) ? raw : 'https://' + raw;
    return /^https:\/\/[^\s/]+\.[^\s/]+/i.test(url) ? url : null;
  }

  ngOnChanges(): void {
    this.data = null;
    this.jynloBookable = false;
    const venueId = this.venueId;
    if (venueId && this.bookingsApi) {
      this.bookingsApi.accepting().subscribe(ids => {
        this.jynloBookable = venueId === this.venueId && ids.includes(venueId);
        this.cdr.markForCheck();
      });
    }
    if (!this.sessionId || !this.allowed) return;
    this.http.get<CourtBooking>(this.url()).pipe(timeout(10000)).subscribe({
      next: data => { this.apply(data); },
      error: () => { /* optional panel: stay hidden */ }
    });
  }

  save(booked: boolean): void {
    if (!this.sessionId || this.saving) return;
    this.saving = true;
    this.error = '';
    this.http.put<CourtBooking>(this.url(), { bookingUrl: this.data?.bookingUrl ?? null, booked })
      .pipe(timeout(10000), finalize(() => { this.saving = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: data => this.apply(data),
        error: (e: HttpErrorResponse) => {
          this.error = typeof e?.error?.message === 'string' && e.status < 500 ? e.error.message : t('Não foi possível guardar. Tenta novamente.');
        }
      });
  }

  private apply(data: CourtBooking): void {
    this.data = data;
    this.draftUrl = data.bookingUrl || data.suggestedUrl || '';
    this.cdr.markForCheck();
  }

  private url(): string {
    return environment.apiUrl + '/api/sessions/' + this.sessionId + '/court-booking';
  }
}
