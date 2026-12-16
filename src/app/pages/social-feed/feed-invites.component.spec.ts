import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FeedInvitesComponent } from './feed-invites.component';
import { SessionService } from '../../services/session.service';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { ProfilePrivacyService } from '../../services/profile-privacy.service';

describe('FeedInvitesComponent', () => {
  let sessions: jasmine.SpyObj<SessionService>;
  let communities: jasmine.SpyObj<CommunityGroupsService>;
  let privacy: jasmine.SpyObj<ProfilePrivacyService>;

  beforeEach(async () => {
    try { sessionStorage.removeItem('jynlo.hiddenFeedInvites'); } catch { /* ignore */ }
    sessions = jasmine.createSpyObj<SessionService>('SessionService', ['pendingInvites', 'acceptInvite', 'declineInvite']);
    communities = jasmine.createSpyObj<CommunityGroupsService>('CommunityGroupsService', ['myInvites', 'acceptInvite', 'rejectInvite']);
    sessions.pendingInvites.and.returnValue(of([{ id: 7, sessionId: 70, inviterUsername: 'joao', createdAt: '2026-12-15T10:00:00Z', sport: 'Padel', city: 'Lisboa', gameDate: '2026-12-20T20:00:00Z' }]));
    communities.myInvites.and.returnValue(of([{ id: 9, communityId: 90, communityName: 'CNG', invitedByUsername: 'ana', createdAt: '2026-12-15T10:00:00Z' } as never]));
    privacy = jasmine.createSpyObj<ProfilePrivacyService>('ProfilePrivacyService', ['requests', 'decide']);
    privacy.requests.and.returnValue(of([]));
    privacy.decide.and.returnValue(of(void 0));
    sessions.acceptInvite.and.returnValue(of({ state: 'JOINED' } as unknown as never) as never);
    communities.rejectInvite.and.returnValue(of(void 0));
    await TestBed.configureTestingModule({
      imports: [FeedInvitesComponent],
      providers: [provideRouter([]), { provide: SessionService, useValue: sessions }, { provide: CommunityGroupsService, useValue: communities }, { provide: ProfilePrivacyService, useValue: privacy }]
    }).compileComponents();
  });

  it('shows game and community invites at the top of the feed until they are answered', () => {
    const f = TestBed.createComponent(FeedInvitesComponent);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-test="feed-invite"]').length).toBe(2);
    expect(el.textContent).toContain('Padel · Lisboa');
    expect(el.textContent).toContain('CNG');
    (el.querySelectorAll<HTMLButtonElement>('[data-test="feed-invite-accept"]')[0]).click();
    f.detectChanges();
    expect(sessions.acceptInvite).toHaveBeenCalledWith(70, 7);
    expect(el.querySelectorAll('[data-test="feed-invite"]').length).toBe(1);
    (el.querySelector<HTMLButtonElement>('[data-test="feed-invite-decline"]')!).click();
    f.detectChanges();
    expect(communities.rejectInvite).toHaveBeenCalledWith(9);
    expect(el.querySelectorAll('[data-test="feed-invite"]').length).toBe(0);
  });

  it('shows nothing when there are no invites', () => {
    sessions.pendingInvites.and.returnValue(of([]));
    communities.myInvites.and.returnValue(of([]));
    const f = TestBed.createComponent(FeedInvitesComponent);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[data-test="feed-invites"]')).toBeNull();
  });

  it('lists follow requests too, with Aceitar / Recusar', () => {
    privacy.requests.and.returnValue(of([{ id: 5, username: 'Vasco Coração', name: null, avatarUrl: null, createdAt: '2026-12-16T09:55:00Z' }]));
    const f = TestBed.createComponent(FeedInvitesComponent);
    f.componentRef.setInput('page', true);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-test="feed-invite"]').length).toBe(3);
    expect(el.textContent).toContain('@Vasco Coração');
    el.querySelectorAll<HTMLButtonElement>('[data-test="feed-invite-accept"]')[2].click();
    f.detectChanges();
    expect(privacy.decide).toHaveBeenCalledWith(5, true);
    expect(el.querySelectorAll('[data-test="feed-invite"]').length).toBe(2);
  });

  it('the «Convites e pedidos» page shows an empty state instead of disappearing', () => {
    sessions.pendingInvites.and.returnValue(of([]));
    communities.myInvites.and.returnValue(of([]));
    const f = TestBed.createComponent(FeedInvitesComponent);
    f.componentRef.setInput('page', true);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('[data-test="invites-empty"]')).not.toBeNull();
  });
});
