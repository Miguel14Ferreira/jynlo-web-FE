import { appLocale } from '../i18n/i18n.service';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, EMPTY, of, timeout, shareReplay, catchError } from 'rxjs';
import { environment } from 'src/environment/environment';

/** ONLINE: paid in the app into the venue's own Stripe account and marked paid automatically. */
export type VenuePayMethod = 'MBWAY' | 'IN_PERSON' | 'ONLINE';
export interface VenueCourtStats {
  courtId: number; name: string; sport: string | null; confirmed: number;
  bookedMinutes: number; openMinutes: number; occupancyPercent: number | null;
}
/** Counts for the venue's managers; never player identities. */
export interface VenueStats {
  venueId: number; days: number; from: string; to: string;
  requested: number; confirmed: number; declined: number; cancelled: number; pending: number;
  bookedMinutes: number; openMinutes: number; occupancyPercent: number | null;
  estimatedRevenueCents: number; paidConfirmed: number;
  players: number; returningPlayers: number; games: number;
  courts: VenueCourtStats[]; confirmedByWeekday: number[]; confirmedByHour: number[];
  courtId?: number | null;
  averageBookedHoursPerCourtPerDay?: number | null;
  unpaidPast?: number; unpaidPastCents?: number;
  daily?: { date: string; confirmed: number; bookedMinutes: number; occupancyPercent: number | null }[];
  previous?: { confirmed: number; occupancyPercent: number | null; estimatedRevenueCents: number; players: number } | null;
  quietSlots?: { dayOfWeek: number; startTime: string; endTime: string; occupancyPercent: number | null; nextDate: string }[];
}

export interface VenueOnlineStatus { available: boolean; connected: boolean; chargesEnabled: boolean; }
export interface VenueBlock { id: number; username: string; reason: 'NOT_PAID' | 'NO_SHOW' | 'BEHAVIOUR' | 'OTHER'; createdAt: string; createdBy: string; }
export interface BookingCourt { id: number; name: string; sport: string | null; priceCents: number | null; slotMinutes: number; active: boolean; }
export interface BookingHours { dayOfWeek: number; openTime: string; closeTime: string; }
export interface BookingOffer { venueId: number; acceptsBookings: boolean; courts: BookingCourt[]; hours: BookingHours[];
  paymentMethod?: VenuePayMethod | null; mbwayPhone?: string | null;
  /** The venue's cancellation rules: hours before the start a player can still cancel (0 = until it starts). */
  cancelHours?: number; refundMode?: RefundMode;
  /** Someone already runs this venue on Jynlo. */
  managed?: boolean; }
export type RefundMode = 'ALWAYS' | 'NEVER' | 'MANUAL';
export interface BookingSlot { start: string; end: string; free: boolean; }
export interface CourtSlots { courtId: number; name: string; sport: string | null; priceCents: number | null; slotMinutes: number; slots: BookingSlot[]; }
export interface DaySlots { venueId: number; date: string; courts: CourtSlots[]; }
export interface ManagementStatus { manager: boolean; claimStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null; decisionNote: string | null; acceptsBookings: boolean; adminSetup?: boolean; paused?: boolean; upcomingConfirmed?: number; companyId?: number | null; }
export interface VenueClaim {
  id: number; venueId: number; venueName: string | null; venueCity: string | null; username: string;
  roleDescription: string; contactPhone: string | null; status: string; createdAt: string;
  decidedAt: string | null; decidedBy: string | null; decisionNote: string | null;
  companyId?: number | null; companyName?: string | null;
}
/** Proof that the person runs the venue: a code sent to the venue's public email. */
export interface ClaimVerification { claimId: number; status: 'CODE_SENT' | 'VERIFIED' | 'WAITING_FOR_JYNLO'; sentTo: string | null; sentAt: string | null; verifiedAt: string | null; }
export interface ClaimCheck {
  claimId: number; venueId: number; venueName: string | null; venueCity: string | null; username: string;
  fullName: string | null; roleType: 'OWNER' | 'MANAGER' | 'STAFF' | null; roleDescription: string; contactPhone: string | null;
  certidaoCode: string | null; venueContact: string | null; venueWebsite: string | null; publicEmail: string | null;
  codeSentTo: string | null; codeSentAt: string | null; verifiedAt: string | null; accountCreatedAt: string | null; createdAt: string;
}
export interface ClaimDetails { fullName: string; roleType: 'OWNER' | 'MANAGER' | 'STAFF'; certidaoCode: string | null; companyId?: number | null; }
export interface VenueBooking {
  id: number; venueId: number; venueName: string | null; courtId: number; courtName: string | null;
  requesterUsername: string; startAt: string; endAt: string; status: 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';
  priceCents: number | null; playerNote: string | null; ownerNote: string | null; sessionId: number | null;
  createdAt: string; decidedAt: string | null;
  paymentMethod?: VenuePayMethod | null; mbwayPhone?: string | null; paidClaimedAt?: string | null; paidConfirmedAt?: string | null;
  /** Automatic payment: the request holds its slot until this time while the player pays. */
  payBy?: string | null;
}
export interface VenueAvailability {
  venueId: number; name: string; city: string | null; district: string | null; latitude: number | null; longitude: number | null;
  paymentMethod: VenuePayMethod | null; courts: CourtSlots[];
  cancelHours?: number; refundMode?: RefundMode;
}
export interface VenueTeamMember { username: string; since: string | null; }
export interface VenueTeam { venueId: number; venueName: string; members: VenueTeamMember[]; pendingClaims: VenueClaim[]; }
export interface ManagedVenue { venueId: number; name: string; city: string; pendingRequests: number; acceptsBookings: boolean; }
export interface CourtInput { id?: number | null; name: string; sport?: string | null; priceCents?: number | null; slotMinutes: number; active: boolean; }

/** Jynlo court bookings: venue claims, courts and hours, free slots and booking requests. */
@Injectable({ providedIn: 'root' })
export class VenueBookingService {
  // Optional so pages that render the booking panel keep working in tests without HttpClient.
  private readonly http = inject(HttpClient, { optional: true });
  private accepting$: Observable<number[]> | null = null;

  private url(path: string): string { return environment.apiUrl + '/api' + path; }
  private get<T>(path: string): Observable<T> { return this.http ? this.http.get<T>(this.url(path)).pipe(timeout(15000)) : EMPTY; }
  private post<T>(path: string, body: unknown): Observable<T> { return this.http ? this.http.post<T>(this.url(path), body).pipe(timeout(15000)) : EMPTY; }
  private put<T>(path: string, body: unknown): Observable<T> { return this.http ? this.http.put<T>(this.url(path), body).pipe(timeout(15000)) : EMPTY; }

  offer(venueId: number) { return this.get<BookingOffer>(`/venues/${venueId}/booking-offer`); }
  slots(venueId: number, date: string) { return this.get<DaySlots>(`/venues/${venueId}/booking-slots?date=${encodeURIComponent(date)}`); }
  status(venueId: number) { return this.get<ManagementStatus>(`/venues/${venueId}/management`); }
  /** Pause or resume new bookings; the setup stays as it is. */
  pause(venueId: number, paused: boolean) { return this.put<ManagementStatus>(`/venues/${venueId}/management/pause`, { paused }); }
  /** Stop managing the venue (no costs, no lock-in). */
  leave(venueId: number) {
    return this.http ? this.http.delete<void>(this.url(`/venues/${venueId}/management`)).pipe(timeout(15000)) : EMPTY;
  }
  claim(venueId: number, roleDescription: string, contactPhone: string | null, details?: ClaimDetails) {
    return this.post<VenueClaim>(`/venues/${venueId}/claims`, { roleDescription, contactPhone, ...(details ?? {}) });
  }
  claimVerification(venueId: number) { return this.get<ClaimVerification | null>(`/venues/${venueId}/claims/verification`); }
  verifyClaim(venueId: number, code: string) { return this.post<ClaimVerification>(`/venues/${venueId}/claims/verification`, { code }); }
  resendClaimCode(venueId: number) { return this.post<ClaimVerification>(`/venues/${venueId}/claims/verification/resend`, {});
  }
  request(venueId: number, courtId: number, startAt: string, note: string | null, sessionId: number | null) {
    return this.post<VenueBooking>(`/venues/${venueId}/booking-requests`, { courtId, startAt, note, sessionId });
  }
  search(date: string, sport: string, place: string, from: string, to: string) {
    const q = new URLSearchParams({ date });
    if (sport.trim()) q.set('sport', sport.trim());
    if (place.trim()) q.set('place', place.trim());
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    return this.get<VenueAvailability[]>('/venue-bookings/search?' + q.toString());
  }
  linkSession(bookingId: number, sessionId: number) {
    return this.post<VenueBooking>(`/venue-bookings/${bookingId}/session`, { sessionId });
  }
  stats(venueId: number, days: number, courtId?: number | null) {
    return this.get<VenueStats>(`/venues/${venueId}/management/stats?days=${days}` + (courtId ? `&courtId=${courtId}` : ''));
  }
  managerOffer(venueId: number) { return this.get<BookingOffer>(`/venues/${venueId}/management/offer`); }
  saveCourts(venueId: number, courts: CourtInput[]) { return this.put<BookingOffer>(`/venues/${venueId}/management/courts`, courts); }
  saveHours(venueId: number, hours: BookingHours[]) { return this.put<BookingOffer>(`/venues/${venueId}/management/hours`, hours); }
  savePayment(venueId: number, method: VenuePayMethod | null, phone: string | null) {
    return this.put<BookingOffer>(`/venues/${venueId}/management/payment`, { method, phone });
  }
  onlineStatus(venueId: number) { return this.get<VenueOnlineStatus>(`/venues/${venueId}/management/online-payments`); }
  onlineOnboarding(venueId: number) { return this.post<{ url: string }>(`/venues/${venueId}/management/online-payments/onboarding`, {}); }
  checkout(bookingId: number) { return this.post<{ url: string }>(`/venue-bookings/${bookingId}/checkout`, {}); }
  /** The venue's team: its managers approve requests, add and remove each other (Jynlo only approves the first one). */
  team(venueId: number) { return this.get<VenueTeam>(`/venues/${venueId}/management/team`); }
  decideTeamClaim(venueId: number, claimId: number, approve: boolean) {
    return this.post<VenueTeam>(`/venues/${venueId}/management/team/claims/${claimId}`, { approve });
  }
  addTeamMember(venueId: number, username: string) { return this.post<VenueTeam>(`/venues/${venueId}/management/team`, { username }); }
  removeTeamMember(venueId: number, username: string) {
    return this.http ? this.http.delete<VenueTeam>(this.url(`/venues/${venueId}/management/team/${encodeURIComponent(username)}`)).pipe(timeout(15000)) : EMPTY;
  }
  blocked(venueId: number) { return this.get<VenueBlock[]>(`/venues/${venueId}/management/blocked`); }
  blockRequester(bookingId: number, reason: string) { return this.post<VenueBlock>(`/venue-bookings/${bookingId}/block-requester`, { reason }); }
  unblock(venueId: number, blockId: number) {
    return this.http ? this.http.delete<VenueBlock[]>(this.url(`/venues/${venueId}/management/blocked/${blockId}`)).pipe(timeout(15000)) : EMPTY;
  }
  markPaid(id: number, paid: boolean) { return this.post<VenueBooking>(`/venue-bookings/${id}/paid`, { paid }); }
  confirmPaid(id: number, paid: boolean) { return this.post<VenueBooking>(`/venue-bookings/${id}/payment-received`, { paid }); }
  venueRequests(venueId: number) { return this.get<VenueBooking[]>(`/venues/${venueId}/management/requests`); }
  mine() { return this.get<VenueBooking[]>('/venue-bookings/mine'); }
  managed() { return this.get<ManagedVenue[]>('/venue-bookings/managed'); }
  cancel(id: number) { return this.post<VenueBooking>(`/venue-bookings/${id}/cancel`, {}); }
  /** The venue cancels a booking with a reason and decides whether an in-app payment goes back. */
  cancelByVenue(id: number, reason: string, refund: boolean) {
    return this.post<VenueBooking>(`/venue-bookings/${id}/venue-cancel`, { reason, refund });
  }
  saveCancellation(venueId: number, cancelHours: number, refundMode: RefundMode) {
    return this.put<BookingOffer>(`/venues/${venueId}/management/cancellation`, { cancelHours, refundMode });
  }
  confirm(id: number, note: string | null) { return this.post<VenueBooking>(`/venue-bookings/${id}/confirm`, { note }); }
  decline(id: number, note: string | null) { return this.post<VenueBooking>(`/venue-bookings/${id}/decline`, { note }); }
  pendingClaims() { return this.get<VenueClaim[]>('/admin/venue-claims'); }
  claimChecks() { return this.get<ClaimCheck[]>('/admin/venue-claims/checks'); }
  sendClaimCode(id: number, email: string) { return this.post<ClaimCheck>(`/admin/venue-claims/${id}/verification`, { email }); }
  claimHistory() { return this.get<VenueClaim[]>('/admin/venue-claims/history'); }
  approveClaim(id: number, note: string | null) { return this.post<VenueClaim>(`/admin/venue-claims/${id}/approve`, { note }); }
  rejectClaim(id: number, note: string | null) { return this.post<VenueClaim>(`/admin/venue-claims/${id}/reject`, { note }); }

  /** Ids of venues that take Jynlo bookings, fetched once per page load. */
  accepting(): Observable<number[]> {
    if (!this.http) return of([]);
    if (!this.accepting$) {
      this.accepting$ = this.get<number[]>('/venue-bookings/accepting').pipe(
        catchError(() => of([] as number[])), shareReplay(1));
    }
    return this.accepting$;
  }
}

/** "24,00 €" from cents; null when the price is set at the venue. */
export function formatPrice(cents: number | null | undefined, language: 'pt' | 'en' | 'es' = 'pt'): string | null {
  if (cents === null || cents === undefined) return null;
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : language === 'es' ? 'es-ES' : 'pt-PT', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

/** Time of day in Lisbon, "18:00". */
export function lisbonTime(iso: string): string {
  return new Intl.DateTimeFormat(appLocale(), { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' }).format(new Date(iso));
}

/** "26/11, 18:00" in Lisbon. */
export function lisbonDateTime(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat(appLocale(), { day: '2-digit', month: '2-digit', timeZone: 'Europe/Lisbon' }).format(d);
  return day + ', ' + lisbonTime(iso);
}

/** Today and the next days as YYYY-MM-DD in Lisbon. */
export function nextLisbonDays(count: number, from = new Date()): string[] {
  const fmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Lisbon' });
  const days: string[] = [];
  for (let i = 0; i < count; i++) days.push(fmt.format(new Date(from.getTime() + i * 86400000)));
  return [...new Set(days)];
}
