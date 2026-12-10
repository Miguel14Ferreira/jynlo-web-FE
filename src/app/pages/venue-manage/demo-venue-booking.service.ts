import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { delay } from 'rxjs/operators';
import {
  BookingHours, BookingOffer, CourtInput, ManagedVenue, ManagementStatus, VenueBlock, VenueTeam, VenueBooking,
  VenueBookingService, VenueOnlineStatus, VenuePayMethod, RefundMode, VenueStats
} from '../../services/venue-booking.service';

/** Id used by the demonstration panel; never a real venue. */
export const DEMO_VENUE_ID = -1;
const NAME = 'Clube Exemplo (demonstração)';

/**
 * In-memory venue for the demonstration panel ("Gerir reservas · demonstração").
 * Same screens as a real venue, example data only: nothing reaches the server and it resets on reload.
 */
@Injectable()
export class DemoVenueBookingService extends VenueBookingService {
  private nextId = 1000;
  private offerState: BookingOffer = {
    venueId: DEMO_VENUE_ID, acceptsBookings: true,
    courts: [
      { id: 1, name: 'Campo 1', sport: 'Padel', priceCents: 2400, slotMinutes: 90, active: true },
      { id: 2, name: 'Campo 2 (coberto)', sport: 'Padel', priceCents: 2800, slotMinutes: 90, active: true },
      { id: 3, name: 'Campo de ténis', sport: 'Ténis', priceCents: 1500, slotMinutes: 60, active: true },
    ],
    hours: [1, 2, 3, 4, 5].map(d => ({ dayOfWeek: d, openTime: '09:00', closeTime: '23:00' }))
      .concat([6, 7].map(d => ({ dayOfWeek: d, openTime: '08:00', closeTime: '20:00' }))),
    paymentMethod: 'MBWAY', mbwayPhone: '912345678',
  };
  private requestsState: VenueBooking[] = demoRequests();
  private blockedState: VenueBlock[] = [];

  override stats(_venueId: number, days: number, courtId?: number | null): Observable<VenueStats> {
    const scale = Math.max(1, Math.round(days / 30));
    const open = 24240 * scale;
    return this.reply({
      venueId: DEMO_VENUE_ID, days, from: '', to: '',
      requested: 250 * scale, confirmed: 227 * scale, declined: 9 * scale, cancelled: 11 * scale, pending: 3,
      bookedMinutes: 19200 * scale, openMinutes: 3 * open, occupancyPercent: 26,
      estimatedRevenueCents: 498000 * scale, paidConfirmed: 214 * scale,
      players: 96 * scale, returningPlayers: 41 * scale, games: 58 * scale,
      courts: [
        { courtId: 1, name: 'Campo 1', sport: 'Padel', confirmed: 100 * scale, bookedMinutes: 9000 * scale, openMinutes: open, occupancyPercent: 37 },
        { courtId: 2, name: 'Campo 2 (coberto)', sport: 'Padel', confirmed: 87 * scale, bookedMinutes: 7800 * scale, openMinutes: open, occupancyPercent: 32 },
        { courtId: 3, name: 'Campo de ténis', sport: 'Ténis', confirmed: 40 * scale, bookedMinutes: 2400 * scale, openMinutes: open, occupancyPercent: 10 },
      ],
      confirmedByWeekday: [28, 31, 34, 36, 41, 33, 24].map(n => n * scale),
      confirmedByHour: [0,0,0,0,0,0,0,0,0,4,5,6,5,4,4,5,7,12,30,38,40,34,20,13].map(n => n * scale),
      courtId: courtId ?? null,
      averageBookedHoursPerCourtPerDay: 3.6,
      unpaidPast: 4, unpaidPastCents: 9400,
      daily: Array.from({ length: days }, (_, i) => {
        const d = new Date(); d.setDate(d.getDate() - (days - 1 - i));
        const weekday = (d.getDay() + 6) % 7;
        const n = [6, 7, 8, 8, 10, 8, 5][weekday];
        return { date: d.toISOString().slice(0, 10), confirmed: n, bookedMinutes: n * 85, occupancyPercent: Math.round(n * 85 * 100 / (weekday >= 5 ? 2160 : 2520)) };
      }),
      previous: { confirmed: 203 * scale, occupancyPercent: 23, estimatedRevenueCents: 446000 * scale, players: 88 * scale },
      quietSlots: days >= 14 ? [
        { dayOfWeek: 2, startTime: '14:00', endTime: '17:00', occupancyPercent: 3, nextDate: nextWeekday(2) },
        { dayOfWeek: 4, startTime: '10:00', endTime: '13:00', occupancyPercent: 6, nextDate: nextWeekday(4) },
      ] : [],
    });
  }

  private reply<T>(value: T): Observable<T> { return of(structuredClone(value)).pipe(delay(250)); }
  private update(id: number, change: (b: VenueBooking) => VenueBooking): Observable<VenueBooking> {
    const current = this.requestsState.find(b => b.id === id);
    if (!current) return throwError(() => ({ status: 404 }));
    const next = change({ ...current });
    this.requestsState = this.requestsState.map(b => b.id === id ? next : b);
    return this.reply(next);
  }

  override managed(): Observable<ManagedVenue[]> {
    return this.reply([{ venueId: DEMO_VENUE_ID, name: NAME, city: 'Lisboa', acceptsBookings: true,
      pendingRequests: this.requestsState.filter(b => b.status === 'PENDING').length }]);
  }
  override managerOffer(): Observable<BookingOffer> { return this.reply(this.offerState); }
  override status(): Observable<ManagementStatus> {
    return this.reply({ manager: true, claimStatus: 'APPROVED', decisionNote: null,
      acceptsBookings: this.offerState.acceptsBookings && !this.pausedState, paused: this.pausedState, upcomingConfirmed: 2 });
  }
  private pausedState = false;
  override pause(_venueId: number, paused: boolean): Observable<ManagementStatus> {
    this.pausedState = paused;
    return this.reply({ manager: true, claimStatus: 'APPROVED', decisionNote: null,
      acceptsBookings: this.offerState.acceptsBookings && !paused, paused, upcomingConfirmed: 2 });
  }
  override venueRequests(): Observable<VenueBooking[]> { return this.reply(this.requestsState); }
  private teamState: VenueTeam = { venueId: DEMO_VENUE_ID, venueName: NAME,
    members: [{ username: 'demo.gestor', since: new Date().toISOString() }],
    pendingClaims: [{ id: 901, venueId: DEMO_VENUE_ID, venueName: NAME, venueCity: 'Lisboa', username: 'rita.rececao',
      roleDescription: 'Trabalho na receção ao fim de semana', contactPhone: null, status: 'PENDING',
      createdAt: new Date().toISOString(), decidedAt: null, decidedBy: null, decisionNote: null }] };
  override team(): Observable<VenueTeam> { return this.reply(this.teamState); }
  override decideTeamClaim(_venueId: number, claimId: number, approve: boolean): Observable<VenueTeam> {
    const claim = this.teamState.pendingClaims.find(c => c.id === claimId);
    this.teamState = { ...this.teamState, pendingClaims: this.teamState.pendingClaims.filter(c => c.id !== claimId),
      members: approve && claim ? [...this.teamState.members, { username: claim.username, since: new Date().toISOString() }] : this.teamState.members };
    return this.reply(this.teamState);
  }
  override addTeamMember(_venueId: number, username: string): Observable<VenueTeam> {
    const handle = username.trim().replace(/^@/, '');
    if (!handle) return throwError(() => ({ status: 400, error: { message: 'Indica o @utilizador da pessoa.' } }));
    if (this.teamState.members.some(m => m.username.toLowerCase() === handle.toLowerCase()))
      return throwError(() => ({ status: 409, error: { message: `@${handle} já faz parte da equipa.` } }));
    this.teamState = { ...this.teamState, members: [...this.teamState.members, { username: handle, since: new Date().toISOString() }] };
    return this.reply(this.teamState);
  }
  override removeTeamMember(_venueId: number, username: string): Observable<VenueTeam> {
    if (this.teamState.members.length <= 1)
      return throwError(() => ({ status: 409, error: { message: 'O recinto tem de ficar com pelo menos uma pessoa na equipa.' } }));
    this.teamState = { ...this.teamState, members: this.teamState.members.filter(m => m.username !== username) };
    return this.reply(this.teamState);
  }
  override blocked(): Observable<VenueBlock[]> { return this.reply(this.blockedState); }
  /** Automatic payments are shown here even while Stripe is off for real venues; linking the account is simulated. */
  private stripeLinked = false;
  override onlineStatus(): Observable<VenueOnlineStatus> {
    return this.reply({ available: true, connected: this.stripeLinked, chargesEnabled: this.stripeLinked });
  }
  override onlineOnboarding(): Observable<{ url: string }> {
    this.stripeLinked = true;
    return of({ url: '' }).pipe(delay(900));
  }

  override saveCourts(_venueId: number, courts: CourtInput[]): Observable<BookingOffer> {
    this.offerState = { ...this.offerState, courts: courts.map(c => ({
      id: c.id ?? this.nextId++, name: c.name, sport: c.sport ?? null, priceCents: c.priceCents ?? null, slotMinutes: c.slotMinutes, active: c.active })) };
    this.offerState.acceptsBookings = this.offerState.courts.some(c => c.active) && this.offerState.hours.length > 0;
    return this.reply(this.offerState);
  }
  override saveHours(_venueId: number, hours: BookingHours[]): Observable<BookingOffer> {
    this.offerState = { ...this.offerState, hours: [...hours] };
    this.offerState.acceptsBookings = this.offerState.courts.some(c => c.active) && hours.length > 0;
    return this.reply(this.offerState);
  }
  override savePayment(_venueId: number, method: VenuePayMethod | null, phone: string | null): Observable<BookingOffer> {
    this.offerState = { ...this.offerState, paymentMethod: method, mbwayPhone: phone ? phone.replace(/\D/g, '') : null };
    return this.reply(this.offerState);
  }
  override confirm(id: number, note: string | null): Observable<VenueBooking> {
    return this.update(id, b => ({ ...b, status: 'CONFIRMED', ownerNote: note, decidedAt: new Date().toISOString() }));
  }
  override decline(id: number, note: string | null): Observable<VenueBooking> {
    return this.update(id, b => ({ ...b, status: 'DECLINED', ownerNote: note, decidedAt: new Date().toISOString() }));
  }
  override saveCancellation(_venueId: number, cancelHours: number, refundMode: RefundMode): Observable<BookingOffer> {
    this.offerState = { ...this.offerState, cancelHours, refundMode };
    return this.reply(this.offerState);
  }
  override cancelByVenue(id: number, reason: string): Observable<VenueBooking> {
    return this.update(id, b => ({ ...b, status: 'CANCELLED', ownerNote: reason, decidedAt: new Date().toISOString() }));
  }
  override confirmPaid(id: number, paid: boolean): Observable<VenueBooking> {
    return this.update(id, b => ({ ...b, paidConfirmedAt: paid ? new Date().toISOString() : null }));
  }
  override blockRequester(bookingId: number, reason: string): Observable<VenueBlock> {
    const b = this.requestsState.find(x => x.id === bookingId);
    const block: VenueBlock = { id: this.nextId++, username: b?.requesterUsername ?? '', reason: reason as VenueBlock['reason'],
      createdAt: new Date().toISOString(), createdBy: 'demo' };
    this.blockedState = [...this.blockedState, block];
    return this.reply(block);
  }
  override unblock(_venueId: number, blockId: number): Observable<VenueBlock[]> {
    this.blockedState = this.blockedState.filter(x => x.id !== blockId);
    return this.reply(this.blockedState);
  }
}

/** Example requests over the next days, at Lisbon times. */
export function demoRequests(now = new Date()): VenueBooking[] {
  const at = (days: number, hour: number, minutes = 0) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days, hour, minutes));
    return d.toISOString();
  };
  const base = (id: number, court: [number, string], user: string, d: number, h: number, mins: number, price: number) => ({
    id, venueId: DEMO_VENUE_ID, venueName: NAME, courtId: court[0], courtName: court[1], requesterUsername: user,
    startAt: at(d, h), endAt: new Date(new Date(at(d, h)).getTime() + mins * 60000).toISOString(),
    priceCents: price, playerNote: null, ownerNote: null, sessionId: null, createdAt: at(-1, 10), decidedAt: null,
    paymentMethod: 'MBWAY' as VenuePayMethod, mbwayPhone: '912345678', paidClaimedAt: null, paidConfirmedAt: null,
  });
  return [
    { ...base(1, [1, 'Campo 1'], 'rui.silva', 1, 18, 90, 2400), status: 'PENDING', playerNote: 'Somos 4, trazemos bolas.' },
    { ...base(2, [2, 'Campo 2 (coberto)'], 'marta_padel', 1, 20, 90, 2800), status: 'PENDING' },
    { ...base(3, [3, 'Campo de ténis'], 'tiago.r', 2, 10, 60, 1500), status: 'PENDING', playerNote: 'Primeira vez no clube.' },
    { ...base(4, [1, 'Campo 1'], 'joao.costa', 2, 19, 90, 2400), status: 'CONFIRMED', decidedAt: at(0, 9), paidClaimedAt: at(0, 9, 30) },
    { ...base(5, [3, 'Campo de ténis'], 'ana.m', 3, 10, 60, 1500), status: 'CONFIRMED', decidedAt: at(0, 8),
      paidClaimedAt: at(0, 8, 20), paidConfirmedAt: at(0, 8, 40) },
    { ...base(6, [2, 'Campo 2 (coberto)'], 'pedro.lopes', 4, 21, 90, 2800), status: 'CONFIRMED', decidedAt: at(0, 11) },
  ] as VenueBooking[];
}

/** Next date (tomorrow or later) that falls on this ISO weekday, as YYYY-MM-DD. */
function nextWeekday(iso: number): string {
  const d = new Date(); d.setDate(d.getDate() + 1);
  while (((d.getDay() + 6) % 7) + 1 !== iso) d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}
