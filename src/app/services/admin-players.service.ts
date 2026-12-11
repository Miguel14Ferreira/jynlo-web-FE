import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';

export interface AdminPlayer {
  id: number;
  username: string;
  fullName: string | null;
  nickname: string | null;
  role: string | null;
  enabled: boolean | null;
  notLocked: boolean | null;
  moderationSuspendedAt?: string | null;
  /** Registered email (admin list only). */
  email?: string | null;
  /** When the account was created (the list is newest first). */
  joinDate?: string | null;
  reviewAccount?: boolean;
}
export interface AdminPlayerSearch {
  players: AdminPlayer[];
  page: number;
  hasMore: boolean;
}

export interface CommunityQuota {
  owned: number;
  limit: number;
  canCreate: boolean;
}

export interface RecentAccount {
  id: number; username: string; fullName: string | null; email: string | null;
  joinedAt: string | null; lastLoginAt: string | null; emailConfirmed: boolean; hasPhoto: boolean;
  suspendedAt: string | null; locked: boolean; flags: string[];
  loginCountry?: string | null; loginCity?: string | null;
  signInMethod?: 'GOOGLE' | 'APPLE' | 'FACEBOOK' | 'EMAIL' | null; devices?: string[] | null;
}

export type ModerationAction = 'SUSPEND' | 'REINSTATE' | 'DELETE';
export interface ModerationResult {
  id: number;
  action: ModerationAction;
  moderationSuspendedAt: string | null;
  notLocked: boolean;
}

@Injectable({ providedIn: 'root' })
export class AdminPlayersService {
  constructor(private http: HttpClient) {}
  communityLimit(id: number): Observable<CommunityQuota> {
    return this.http.get<CommunityQuota>(
      environment.apiUrl + '/api/admin/players/' + id + '/community-limit');
  }

  updateCommunityLimit(id: number, limit: number | null, reason: string): Observable<CommunityQuota> {
    return this.http.put<CommunityQuota>(
      environment.apiUrl + '/api/admin/players/' + id + '/community-limit',
      { limit, reason });
  }

  changeRole(id: number, role: string, expectedRole: string): Observable<{ id: number; role: string }> {
    return this.http.put<{ id: number; role: string }>(
      environment.apiUrl + '/api/admin/players/' + id + '/role', { role, expectedRole });
  }

  moderate(id: number, action: ModerationAction, expectedUsername: string,
           expectedSuspended: boolean, reason: string): Observable<ModerationResult> {
    return this.http.post<ModerationResult>(
      environment.apiUrl + '/api/admin/players/' + id + '/moderation',
      { action, expectedUsername, expectedSuspended, reason });
  }

  sendAdminMessage(id: number, message: string): Observable<{ notificationId: number }> {
    return this.http.post<{ notificationId: number }>(
      environment.apiUrl + '/api/admin/players/' + id + '/message',
      { message });
  }

  recentAccounts(days = 14): Observable<RecentAccount[]> {
    return this.http.get<RecentAccount[]>(environment.apiUrl + '/api/admin/players/recent',
      { params: new HttpParams().set('days', String(days)) });
  }

  /** storeTests: also list the Google/Apple review robot accounts (hidden by default). */
  search(name: string, page: number, storeTests = false): Observable<AdminPlayerSearch> {
    let params = new HttpParams().set('name', name.trim()).set('page', String(page));
    if (storeTests) params = params.set('storeTests', 'true');
    return this.http.get<AdminPlayerSearch>(environment.apiUrl + '/api/admin/players', { params });
  }
}
