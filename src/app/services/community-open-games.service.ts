import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, finalize, map, timeout } from 'rxjs/operators';
import { environment } from 'src/environment/environment';
import { SessionSummary } from '../pages/model/session-summary';

/**
 * Open games of my communities that I am not in yet (next 14 days), shared by the feed
 * («Nas tuas comunidades») and the Comunidades badge in the menu. Same as the app.
 */
@Injectable({ providedIn: 'root' })
export class CommunityOpenGamesService {
  private readonly http = inject(HttpClient);
  private readonly subject = new BehaviorSubject<SessionSummary[]>([]);
  readonly games$: Observable<SessionSummary[]> = this.subject.asObservable();
  private loadedAt = 0;
  private loading = false;

  refresh(force = false): void {
    if (this.loading || (!force && Date.now() - this.loadedAt < 30_000)) return;
    this.loading = true;
    this.http.get<SessionSummary[]>(environment.apiUrl + '/api/communities/mine/open-sessions').pipe(
      timeout(10_000), map(list => Array.isArray(list) ? list : []), catchError(() => of(null as SessionSummary[] | null)),
      finalize(() => { this.loading = false; })
    ).subscribe(list => {
      if (list === null) return;
      this.loadedAt = Date.now();
      this.subject.next(list);
    });
  }

  clear(): void { this.loadedAt = 0; this.subject.next([]); }
}
