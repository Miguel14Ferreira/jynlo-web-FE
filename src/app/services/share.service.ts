import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';

export type ShareKind = 'direct' | 'private' | 'community';
export interface ShareTarget { kind: ShareKind; id: string; title: string; subtitle: string; photoUrl: string | null; }
export interface ShareResult { kind: ShareKind; id: string; sent: boolean; error: string | null; }

/** «Partilhar»: conversations to send something to, and sending it to several at once (same as the app). */
@Injectable({ providedIn: 'root' })
export class ShareService {
  private readonly http = inject(HttpClient);
  private readonly url = environment.apiUrl + '/api/share';

  targets(q: string): Observable<ShareTarget[]> {
    return this.http.get<ShareTarget[]>(this.url + '/targets', { params: new HttpParams().set('q', q.trim()) }).pipe(timeout(10000));
  }

  send(text: string, targets: Pick<ShareTarget, 'kind' | 'id'>[]): Observable<ShareResult[]> {
    return this.http.post<ShareResult[]>(this.url + '/send', { text, targets: targets.map(t => ({ kind: t.kind, id: t.id })) }).pipe(timeout(20000));
  }
}
