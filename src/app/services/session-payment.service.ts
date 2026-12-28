import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';

export interface SessionPaymentPlayer {
  username: string; profilePicUrl: string | null; claimedAt: string | null; confirmedAt: string | null;
  /** Set for players who confirmed through the WhatsApp link (no account): username is "guest:<id>". */
  displayName?: string | null; guest?: boolean;
  /** Paid inside the app (Stripe): the organiser can refund it. */
  paidOnline?: boolean;
  /** Guests only (organiser view, unpaid): personal payment link token to send to the guest. */
  payToken?: string | null;
}
export type PayMethod = 'MBWAY' | 'IN_PERSON' | 'ONLINE' | 'TRANSFER';
export interface SessionPayments {
  priceAmount: number | null;
  organiser: boolean;
  method: PayMethod | null;
  mbwayPhone: string | null;
  /** TRANSFER: bank transfer outside the app (shown when the MB WAY number would be). */
  iban?: string | null;
  ibanHolder?: string | null;
  me: { claimedAt: string | null; confirmedAt: string | null } | null;
  confirmedCount: number;
  playerCount: number;
  players: SessionPaymentPlayer[];
  lastReminderAt: string | null;
  /** Organiser only: automatic follow-ups (day after and three days after the game) turned off for this game. */
  autoRemindersOff?: boolean | null;
  /** Paying in the app opens after the game. */
  payOpensAt?: string | null;
  /** The organiser who receives the money (older backends omit it). */
  payee?: { username: string | null; fullName: string | null; profilePicUrl: string | null } | null;
}

/** In-app payments (MB WAY or card through the organiser's own Stripe account). */
export interface OnlinePaymentStatus { available: boolean; connected: boolean; chargesEnabled: boolean; }

export interface PreviousUnpaid { sessionId: number | null; gameDate: string | null; sport: string | null; unpaid: string[]; }

/** MB WAY goes straight to the organiser; Jynlo only keeps "who already paid". */
@Injectable({ providedIn: 'root' })
export class SessionPaymentService {
  constructor(private readonly http: HttpClient) {}

  private url(sessionId: number): string {
    return environment.apiUrl + '/api/sessions/' + sessionId + '/payments';
  }

  get(sessionId: number): Observable<SessionPayments> {
    return this.http.get<SessionPayments>(this.url(sessionId));
  }
  setMethod(sessionId: number, method: PayMethod | null, phone: string | null,
            iban: string | null = null, ibanHolder: string | null = null): Observable<SessionPayments> {
    return this.http.put<SessionPayments>(this.url(sessionId) + '/method', { method, phone, iban, ibanHolder });
  }
  previousUnpaid(sessionId: number): Observable<PreviousUnpaid> {
    return this.http.get<PreviousUnpaid>(this.url(sessionId) + '/previous-unpaid');
  }
  /** Organiser: give back one player's in-app payment (Stripe). */
  refund(sessionId: number, username: string): Observable<{ refunded: number }> {
    return this.http.post<{ refunded: number }>(this.url(sessionId) + '/refund', { username });
  }
  setAutoReminders(sessionId: number, off: boolean): Observable<SessionPayments> {
    return this.http.put<SessionPayments>(this.url(sessionId) + '/auto-reminders', { off });
  }

  remind(sessionId: number): Observable<SessionPayments> {
    return this.http.post<SessionPayments>(this.url(sessionId) + '/remind', {});
  }
  claim(sessionId: number, paid: boolean): Observable<SessionPayments> {
    return this.http.put<SessionPayments>(this.url(sessionId) + '/me', { paid });
  }
  /** «Jogo por conta da Jynlo»: progress towards the next free game. */
  freeGame(): Observable<FreeGameProgress> {
    return this.http.get<FreeGameProgress>(environment.apiUrl + '/api/payments/free-game');
  }
  onlineStatus(): Observable<OnlinePaymentStatus> {
    return this.http.get<OnlinePaymentStatus>(environment.apiUrl + '/api/payments/online/status');
  }
  onlineOnboarding(returnPath: string): Observable<{ url: string }> {
    return this.http.post<{ url: string }>(environment.apiUrl + '/api/payments/online/onboarding', { returnPath });
  }
  checkout(sessionId: number, returnPath: string | null = null): Observable<{ url: string }> {
    return this.http.post<{ url: string }>(this.url(sessionId) + '/checkout', returnPath ? { returnPath } : {});
  }
  confirm(sessionId: number, username: string, paid: boolean): Observable<SessionPayments> {
    return this.http.put<SessionPayments>(this.url(sessionId) + '/players/' + encodeURIComponent(username), { paid });
  }
  /** Organiser: "Não recebi" — clears the player's "Já paguei" and tells them. */
  notReceived(sessionId: number, username: string): Observable<SessionPayments> {
    return this.http.post<SessionPayments>(this.url(sessionId) + '/players/' + encodeURIComponent(username) + '/not-received', {});
  }
  /** Marks every unpaid player (or only the usernames given, e.g. to undo) in one request. */
  confirmMany(sessionId: number, usernames: string[] | null, paid: boolean): Observable<SessionPayments> {
    return this.http.post<SessionPayments>(this.url(sessionId) + '/players/batch', { usernames, paid });
  }
}

export interface FreeGameProgress {
  enabled: boolean;
  counted: number;
  every: number;
  towardsNext: number;
  available: boolean;
  maxCents: number;
  blockedReason: string | null;
}
