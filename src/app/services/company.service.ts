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
  companyOfVenue(venueId: number) { return this.read<{ id?: number; name?: string }>(`/public/venues/${venueId}/company`); }
}

export function companyError(e: unknown, fallback: string): string {
  const m = (e as { error?: { message?: string } })?.error?.message;
  return typeof m === 'string' && m.trim() && m.length < 300 ? m : fallback;
}
