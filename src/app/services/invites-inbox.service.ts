import { Injectable, inject } from '@angular/core';
import { Observable, Subject, forkJoin, of } from 'rxjs';
import { catchError, map, timeout } from 'rxjs/operators';
import { SessionService, PendingSessionInvite } from './session.service';
import { CommunityGroupsService } from './community-groups.service';
import { CommunityInvite } from '../pages/model/community-group';
import { FollowRequestSummary, ProfilePrivacyService } from './profile-privacy.service';

export type InboxRow =
  | { key: string; kind: 'game'; invite: PendingSessionInvite }
  | { key: string; kind: 'community'; invite: CommunityInvite }
  | { key: string; kind: 'follow'; request: FollowRequestSummary };

/**
 * «Convites e pedidos» (same as the app): game invites, community invites and requests to follow
 * a private profile, in one place. Each source fails on its own, so one slow API never hides the rest.
 */
@Injectable({ providedIn: 'root' })
export class InvitesInboxService {
  private readonly sessions = inject(SessionService);
  private readonly communities = inject(CommunityGroupsService);
  private readonly privacy = inject(ProfilePrivacyService, { optional: true });

  /** Fires after an invite or request is answered, so the menu counter refreshes. */
  readonly changed$ = new Subject<void>();
  notifyChanged(): void { this.changed$.next(); }

  load(includeFollows = true): Observable<InboxRow[]> {
    const safe = <T>(source: Observable<T[]> | undefined | null): Observable<T[]> =>
      source ? source.pipe(timeout(10_000), map(v => Array.isArray(v) ? v : []), catchError(() => of([] as T[]))) : of([] as T[]);
    return forkJoin([
      safe<PendingSessionInvite>(this.sessions.pendingInvites()),
      safe<CommunityInvite>(this.communities.myInvites()),
      includeFollows && this.privacy ? safe<FollowRequestSummary>(this.privacy.requests()) : of([] as FollowRequestSummary[])
    ]).pipe(map(([games, communities, follows]) => [
      ...games.map(invite => ({ key: 'g' + invite.id, kind: 'game' as const, invite })),
      ...communities.map(invite => ({ key: 'c' + invite.id, kind: 'community' as const, invite })),
      ...follows.map(request => ({ key: 'f' + request.id, kind: 'follow' as const, request }))
    ]));
  }
}
