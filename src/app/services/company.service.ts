import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { EMPTY, Observable, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';

export type CompanyKind = 'COMPANY' | 'COUNCIL' | 'CLUB';
export type CompanyRole = 'OWNER' | 'MANAGER';
export interface CompanyInput {
  name: string; kind: CompanyKind; nif: string; description: string; contactEmail: string;
  contactPhone: string; website: string; billingAddress: string;
}
export interface CompanyMemberView { username: string; role: CompanyRole; since: string; }
export interface CompanyVenueView { venueId: number; name: string; city: string; pendingRequests: number; acceptsBookings: boolean; }
export interface CompanyView extends Omit<CompanyInput, 'nif' | 'description' | 'contactEmail' | 'contactPhone' | 'website' | 'billingAddress'> {
  id: number; nif: string | null; description: string | null; contactEmail: string | null; contactPhone: string | null;
  website: string | null; billingAddress: string | null; verified: boolean; myRole: CompanyRole | null;
  members: CompanyMemberView[]; venues: CompanyVenueView[];
}
export interface MyCompany { id: number; name: string; role: CompanyRole; verified: boolean; venues: number; }
export interface CompanyVenueSummary {
  venueId: number; name: string; city: string; pendingRequests: number; confirmed: number;
  occupancyPercent: number | null; estimatedRevenueCents: number; unpaidPastCents: number; players: number;
}
export interface CompanyOverview {
  companyId: number; days: number; confirmed: number; occupancyPercent: number | null; estimatedRevenueCents: number;
  unpaidPastCents: number; pendingRequests: number; venues: CompanyVenueSummary[];
}
export interface PublicCompany {
  id: number; name: string; kind: CompanyKind; description: string | null; website: string | null; verified: boolean;
  venues: { venueId: number; name: string; city: string }[];
}

export type CompanyRelation = 'NONE' | 'REQUESTED' | 'FOLLOWING' | 'MEMBER';
export interface CompanyPost {
  id: number; companyId: number; companyName: string; companyHandle: string | null; companyLogoUrl: string | null;
  body: string; createdAt: string; canDelete: boolean;
}
export interface CompanyProfile {
  id: number; handle: string | null; name: string; kind: CompanyKind; description: string | null; website: string | null;
  contactEmail: string | null; contactPhone: string | null; verified: boolean; visibility: 'PUBLIC' | 'PRIVATE';
  logoUrl: string | null; coverUrl: string | null; venues: { venueId: number; name: string; city: string; sports: string | null }[];
  followers: number; memberCount: number; members: { username: string; displayName: string; role: CompanyRole }[] | null;
  posts: CompanyPost[] | null; locked: boolean; relation: CompanyRelation; canManage: boolean; canEdit: boolean;
}
export interface CompanyFollowRequest { username: string; displayName: string; requestedAt: string; }
export interface CompanySearchResult { id: number; handle: string | null; name: string; kind: CompanyKind; logoUrl: string | null; venues: number; }

/** Company accounts: one business or council, several venues, managed with personal Jynlo accounts. */
@Injectable({ providedIn: 'root' })
export class CompanyService {
  private readonly http = inject(HttpClient, { optional: true });
  private url(p: string) { return environment.apiUrl + '/api' + p; }
  private read<T>(p: string): Observable<T> { return this.http ? this.http.get<T>(this.url(p)).pipe(timeout(15000)) : EMPTY; }
  private send<T>(method: 'POST' | 'PUT' | 'DELETE', p: string, body?: unknown): Observable<T> {
    return this.http ? this.http.request<T>(method, this.url(p), { body }).pipe(timeout(15000)) : EMPTY;
  }
  mine() { return this.read<MyCompany[]>('/companies/mine'); }
  get(id: number) { return this.read<CompanyView>(`/companies/${id}`); }
  create(input: CompanyInput) { return this.send<CompanyView>('POST', '/companies', input); }
  update(id: number, input: CompanyInput) { return this.send<CompanyView>('PUT', `/companies/${id}`, input); }
  overview(id: number, days: number) { return this.read<CompanyOverview>(`/companies/${id}/overview?days=${days}`); }
  addMember(id: number, username: string, role: CompanyRole) { return this.send<CompanyView>('POST', `/companies/${id}/members`, { username, role }); }
  changeRole(id: number, username: string, role: CompanyRole) {
    return this.send<CompanyView>('PUT', `/companies/${id}/members/${encodeURIComponent(username)}`, { role });
  }
  removeMember(id: number, username: string) { return this.send<CompanyView | null>('DELETE', `/companies/${id}/members/${encodeURIComponent(username)}`); }
  addVenue(id: number, venueId: number) { return this.send<CompanyView>('POST', `/companies/${id}/venues`, { venueId }); }
  removeVenue(id: number, venueId: number) { return this.send<CompanyView>('DELETE', `/companies/${id}/venues/${venueId}`); }
  publicCompany(id: number) { return this.read<PublicCompany>(`/public/companies/${id}`); }
  /** Company profile by id or @handle; signed in adds follow state and management buttons. */
  profile(key: string, signedIn: boolean) {
    const k = encodeURIComponent(key.replace(/^@/, ''));
    return this.read<CompanyProfile>(signedIn ? `/companies/profile/${k}` : `/public/companies/profile/${k}`);
  }
  follow(id: number) { return this.send<{ relation: CompanyRelation }>('POST', `/companies/${id}/follow`); }
  unfollow(id: number) { return this.send<{ relation: CompanyRelation }>('DELETE', `/companies/${id}/follow`); }
  followRequests(id: number) { return this.read<CompanyFollowRequest[]>(`/companies/${id}/follow-requests`); }
  acceptRequest(id: number, username: string) {
    return this.send<CompanyFollowRequest[]>('POST', `/companies/${id}/follow-requests/${encodeURIComponent(username)}/accept`);
  }
  declineRequest(id: number, username: string) {
    return this.send<CompanyFollowRequest[]>('DELETE', `/companies/${id}/follow-requests/${encodeURIComponent(username)}`);
  }
  publish(id: number, body: string) { return this.send<CompanyPost>('POST', `/companies/${id}/posts`, { body }); }
  deletePost(id: number, postId: number) { return this.send<void>('DELETE', `/companies/${id}/posts/${postId}`); }
  followingPosts() { return this.read<CompanyPost[]>('/companies/following/posts'); }
  saveProfileSettings(id: number, handle: string, visibility: 'PUBLIC' | 'PRIVATE') {
    return this.send<{ handle: string | null; visibility: 'PUBLIC' | 'PRIVATE' }>('PUT', `/companies/${id}/profile`, { handle, visibility });
  }
  uploadImage(id: number, kind: 'logo' | 'cover', file: File) {
    const form = new FormData();
    form.append('image', file);
    return this.http ? this.http.put<CompanyProfile>(this.url(`/companies/${id}/${kind}`), form).pipe(timeout(60000)) : EMPTY;
  }
  removeImage(id: number, kind: 'logo' | 'cover') { return this.send<CompanyProfile>('DELETE', `/companies/${id}/${kind}`); }
  search(q: string) { return this.read<CompanySearchResult[]>(`/public/companies/search?q=${encodeURIComponent(q)}`); }
  companyOfVenue(venueId: number) { return this.read<{ id?: number; name?: string }>(`/public/venues/${venueId}/company`); }
}

export function companyError(e: unknown, fallback: string): string {
  const m = (e as { error?: { message?: string } })?.error?.message;
  return typeof m === 'string' && m.trim() && m.length < 300 ? m : fallback;
}
