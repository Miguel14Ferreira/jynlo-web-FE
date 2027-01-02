import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { SocialFeedComponent } from './social-feed.component';
import { ProtectedMediaDirective } from '../../shared/protected-media.directive';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { SessionDetail } from '../model/session-detail';
import { SessionSummary } from '../model/session-summary';
import { SocialFeedService } from '../../services/social-feed.service';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';
import { SessionService } from '../../services/session.service';
import { CommunityService } from '../../services/community.service';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { AuthenticationService } from '../../services/authethication.service';
import { FeedItem } from '../model/feed-item';
import { appTranslate as t, preloadEnglishTranslations } from '../../i18n/i18n.service';
import { TEST_IMPORTS, TEST_PROVIDERS } from '../../testing/test-providers';
import { VenueSportsBadgesComponent } from '../../shared/venue-sports-badges/venue-sports-badges.component';
import { MovableTextComponent } from './movable-text.component';

@Component({ selector: 'app-first-steps-prompt', standalone: true, template: '' })
class StubFirstStepsPromptComponent {}

@Component({ selector: 'app-due-payments-card', standalone: true, template: '' })
class StubDuePaymentsCardComponent {}
@Component({ selector: 'app-email-confirm-banner', standalone: true, template: '' })
class StubEmailConfirmBannerComponent {}
@Component({ selector: 'app-company-posts-card', standalone: true, template: '' })
class StubCompanyPostsCardComponent {}
@Component({ selector: 'app-feed-invites', standalone: true, template: '' })
class StubFeedInvitesComponent {}
@Component({ selector: 'app-community-open-games', standalone: true, template: '' })
class StubCommunityOpenGamesComponent {}

@Component({ selector: 'app-community-suggestions', standalone: true, template: '' })
class StubCommunitySuggestionsComponent {}

@Component({ selector: 'app-social-stories', standalone: true, template: '' })
class StubStoriesComponent { @Input() lives: unknown[] = []; @Output() openLive = new EventEmitter<unknown>(); }

@Component({ selector: 'app-post-save-share', standalone: true, template: '' })
class StubPostSaveShareComponent {
  @Input() item: unknown;
  @Input() saved = false;
  @Output() savedChange = new EventEmitter<boolean>();
}

@Component({ selector: 'app-my-league-card', standalone: true, template: '' })
class StubMyLeagueCardComponent {}
@Component({ selector: 'app-mvp-vote-card', standalone: true, template: '' })
class StubMvpVoteCardComponent { @Input() sessionId: number | null = null; }

describe('SocialFeedComponent discovery sidebar', () => {
  let fixture: ComponentFixture<SocialFeedComponent>;
  let component: SocialFeedComponent;
  let feed: jasmine.SpyObj<SocialFeedService>;
  let sessions: jasmine.SpyObj<SessionService>;
  let community: jasmine.SpyObj<CommunityService>;
  let groups: jasmine.SpyObj<CommunityGroupsService>;
  let socialChanged: Subject<void>;
  let realtimeConnected: BehaviorSubject<boolean>;

  beforeEach(async () => {
    // Feed onboarding is persisted per user: isolate repeated component renders.
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('jynlo:feed-welcome:v1:')) localStorage.removeItem(key);
    }
    socialChanged = new Subject<void>();
    realtimeConnected = new BehaviorSubject<boolean>(false);
    feed = jasmine.createSpyObj<SocialFeedService>('SocialFeedService', ['feed', 'postById', 'createPost', 'createPostAlbum', 'editPost', 'editPostWithMedia', 'deletePost', 'hidePost', 'restoreHiddenPost', 'hiddenPosts', 'likers', 'editComment', 'likeComment', 'unlikeComment']);
    feed.feed.and.returnValue(of([]));
    feed.likers.and.returnValue(of([]));
    feed.deletePost.and.returnValue(of(undefined));
    feed.hidePost.and.returnValue(of(undefined));
    feed.restoreHiddenPost.and.returnValue(of(undefined));
    feed.hiddenPosts.and.returnValue(of([]));
    sessions = jasmine.createSpyObj<SessionService>('SessionService', ['discover', 'mine', 'detail', 'cancel']);
    sessions.discover.and.returnValue(of([]));
    sessions.mine.and.returnValue(of({ created: [], joined: [], waitlisted: [] }));
    sessions.cancel.and.returnValue(of(undefined));
    community = jasmine.createSpyObj<CommunityService>(
      'CommunityService', ['discoverProfiles', 'publicProfile', 'friends', 'searchProfiles']
    );
    community.discoverProfiles.and.returnValue(of([]));
    community.publicProfile.and.returnValue(of(null as any));
    community.friends.and.returnValue(of([]));
    community.searchProfiles.and.returnValue(of([]));
    groups = jasmine.createSpyObj<CommunityGroupsService>('CommunityGroupsService', ['mine']);
    groups.mine.and.returnValue(of([]));
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    Object.defineProperty(auth, 'loggedInPerfilname', { value: 'miguel', configurable: true });

    await TestBed.configureTestingModule({
      declarations: [SocialFeedComponent],
      imports: [JyIconComponent, StubMyLeagueCardComponent, StubMvpVoteCardComponent, SportNamePipe, ...TEST_IMPORTS, StubStoriesComponent, StubPostSaveShareComponent, StubFirstStepsPromptComponent, StubDuePaymentsCardComponent, StubEmailConfirmBannerComponent, StubCompanyPostsCardComponent, StubFeedInvitesComponent, StubCommunityOpenGamesComponent, StubCommunitySuggestionsComponent, VenueSportsBadgesComponent, MovableTextComponent, ProtectedMediaDirective],
      providers: [
        ...TEST_PROVIDERS,
        { provide: AuthenticationService, useValue: auth },
        { provide: SocialFeedService, useValue: feed },
        { provide: DirectChatRealtimeService, useValue: {
          connect: jasmine.createSpy('connect'),
          socialFeedInvalidated$: socialChanged.asObservable(),
          connected$: realtimeConnected.asObservable()
        } },
        { provide: SessionService, useValue: sessions },
        { provide: CommunityService, useValue: community },
        { provide: CommunityGroupsService, useValue: groups }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SocialFeedComponent);
    component = fixture.componentInstance;
  });

  const ownedSessionActivity: FeedItem = {
    type: 'SESSION_CREATED', postId: null, authorUsername: 'miguel',
    authorDisplayName: 'Miguel', authorProfilePicUrl: null, content: null, imageUrl: null,
    createdAt: '2026-11-14T18:00:00Z', sessionId: 515, sport: 'Futsal',
    city: 'Campo Grande', gameDate: '2026-11-20T21:00:00Z',
    likeCount: 0, likedByMe: false, commentCount: 0
  };

  it('shows relative creation times for sessions without changing scheduled game dates', () => {
    expect(component.feedCreatedWhen('2026-11-15T10:00:00Z', new Date(2026, 10, 15, 20))).toBe('Hoje');
    expect(component.feedCreatedWhen('2026-11-14T10:00:00Z', new Date(2026, 10, 15, 20))).toBe('Ontem');
    expect(component.feedCreatedWhen('2026-11-13T10:00:00Z', new Date(2026, 10, 15, 20))).toBe('Há 2 dias');
    expect(component.feedCreatedWhen('invalid', new Date(2026, 10, 15, 20))).toBe('');
  });

  it('shows cancellation only on owned session activity and requires confirmation', fakeAsync(() => {
    feed.feed.and.returnValue(of([ownedSessionActivity]));
    sessions.detail.and.returnValue(of({
      id: 515, creatorUsername: 'miguel', status: 'OPEN'
    } as SessionDetail));
    fixture.detectChanges();
    tick(351);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[aria-label="Cancelar o meu jogo de Futsal"]')).not.toBeNull();
    expect(sessions.cancel).not.toHaveBeenCalled();
    component.requestCancelSession(ownedSessionActivity);
    fixture.detectChanges();
    expect(root.querySelector('#feed-cancel-session-title')?.textContent).toContain('Cancelar jogo');
    component.dismissCancelSession();
    expect(sessions.cancel).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it('does not offer a cancellation button on someone else\'s session', fakeAsync(() => {
    const other = { ...ownedSessionActivity, authorUsername: 'rita' };
    feed.feed.and.returnValue(of([other]));
    fixture.detectChanges();
    tick(351);
    expect((fixture.nativeElement as HTMLElement).querySelector('[aria-label^="Cancelar o meu jogo"]')).toBeNull();
    component.requestCancelSession(other);
    expect(sessions.detail).not.toHaveBeenCalled();
    expect(sessions.cancel).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it('refuses cancellation when ownership or active status is no longer valid', () => {
    sessions.detail.and.returnValues(
      of({ id: 515, creatorUsername: 'rita', status: 'OPEN' } as SessionDetail),
      of({ id: 515, creatorUsername: 'miguel', status: 'CANCELLED' } as SessionDetail),
      of({ id: 515, creatorUsername: 'miguel', status: 'COMPLETED' } as SessionDetail)
    );
    component.requestCancelSession(ownedSessionActivity);
    component.requestCancelSession(ownedSessionActivity);
    component.requestCancelSession(ownedSessionActivity);
    expect(component.pendingCancelSession).toBeNull();
    expect(sessions.cancel).not.toHaveBeenCalled();
  });

  it('removes the cancelled activity only after the backend confirms cancellation', () => {
    sessions.detail.and.returnValue(of({
      id: 515, creatorUsername: 'miguel', status: 'FULL'
    } as SessionDetail));
    const result = new Subject<void>();
    sessions.cancel.and.returnValue(result.asObservable());
    feed.feed.and.returnValue(of([ownedSessionActivity]));
    component.items = [ownedSessionActivity];
    component.requestCancelSession(ownedSessionActivity);
    component.confirmCancelSession(ownedSessionActivity);
    expect(component.items).toEqual([ownedSessionActivity]);
    expect(component.cancellingSessionId).toBe(515);
    result.next();
    result.complete();
    expect(sessions.cancel).toHaveBeenCalledOnceWith(515);
    expect(component.items).toEqual([]);
    expect(component.pendingCancelSession).toBeNull();
    // A stale feed response cannot reintroduce the cancelled card.
    expect(component.items).toEqual([]);
  });

  it('offers an optional WhatsApp/SMS notice only after cancellation is confirmed', () => {
    sessions.detail.and.returnValue(of({
      id:515,creatorUsername:'miguel',status:'OPEN'
    } as SessionDetail));
    const result=new Subject<void>();
    sessions.cancel.and.returnValue(result.asObservable());
    component.items=[ownedSessionActivity];
    component.requestCancelSession(ownedSessionActivity);
    component.confirmCancelSession(ownedSessionActivity);
    expect(component.recentlyCancelledSession).toBeNull();
    expect(component.cancellationShareText).toBe('');
    result.next();
    result.complete();
    expect(component.recentlyCancelledSession?.sessionId).toBe(515);
    expect(component.cancellationShareText).toContain('Futsal');
    expect(component.cancellationShareText).toContain('Campo Grande');
    expect(component.cancellationShareText).toContain('não se vai realizar');
    expect(component.cancellationShareText).not.toContain('Entrada');
  });

  it('shares the current verified sport, date and city after editing a session', () => {
    sessions.detail.and.returnValue(of({
      id: 515, creatorUsername: 'miguel', status: 'OPEN',
      sport: 'Padel', city: 'Benfica', gameDate: '2026-11-25T19:30:00Z'
    } as SessionDetail));
    const pending = new Subject<void>();
    sessions.cancel.and.returnValue(pending.asObservable());
    component.items = [ownedSessionActivity];
    component.requestCancelSession(ownedSessionActivity);
    component.confirmCancelSession(ownedSessionActivity);
    expect(component.cancellationShareText).toBe('');
    pending.next();
    pending.complete();
    expect(component.cancellationShareText).toContain('Padel');
    expect(component.cancellationShareText).toContain('Benfica');
    expect(component.cancellationShareText).toContain('25/11/2026');
    expect(component.cancellationShareText).not.toContain('Futsal');
    expect(component.cancellationShareText).not.toContain('Campo Grande');
  });

  it('does not offer guest cancellation sharing after a failed cancel', () => {
    sessions.detail.and.returnValue(of({
      id:515,creatorUsername:'miguel',status:'OPEN'
    } as SessionDetail));
    sessions.cancel.and.returnValue(throwError(() => new Error('offline')));
    component.requestCancelSession(ownedSessionActivity);
    component.confirmCancelSession(ownedSessionActivity);
    expect(component.recentlyCancelledSession).toBeNull();
    expect(component.cancellationShareText).toBe('');
  });

  it('keeps the session card visible on a rejected cancellation', () => {
    sessions.detail.and.returnValue(of({
      id: 515, creatorUsername: 'miguel', status: 'OPEN'
    } as SessionDetail));
    sessions.cancel.and.returnValue(throwError(() => new Error('offline')));
    component.items = [ownedSessionActivity];
    component.requestCancelSession(ownedSessionActivity);
    component.confirmCancelSession(ownedSessionActivity);
    expect(component.items).toEqual([ownedSessionActivity]);
    expect(component.actionError).toContain('Não foi possível confirmar');
    expect(component.pendingCancelSession).toEqual(ownedSessionActivity);
  });

  it('renders black photo text in black and keeps photo rotation and zoom visible', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const photo = new File([new Uint8Array([1, 2, 3])], 'treino.jpg', {type:'image/jpeg'});
    component.postImageFile = photo;
    component.openPhotoTextEditor(-1);
    component.photoTextDraft = 'Grande jogo!';
    component.photoTextInk = 'black';
    component.photoTextBackground = 'light';
    component.photoImageRotation = 25;
    component.photoImageZoom = .65;
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const text = root.querySelector('.feed-photo-text-editor .movable-text') as HTMLElement;
    expect(text).not.toBeNull();
    expect(text.style.color).toBe('rgb(2, 6, 23)');
    const photoPreview = root.querySelector('.feed-photo-direct-stage > img') as HTMLImageElement;
    expect(photoPreview.style.transform).toContain('rotate(25deg)');
    expect(photoPreview.style.transform).toContain('scale(0.65)');
    component.closePhotoTextEditor();
    fixture.destroy();
  }));

  it('searches public mentions only after 3 characters and never loads the entire directory', fakeAsync(() => {
    community.searchProfiles.and.returnValue(of([
      {username:'ana',fullName:'Ana Silva',nickname:null,profilePicUrl:null},
      {username:'bruno',fullName:'Bruno',nickname:null,profilePicUrl:null}
    ] as any));
    fixture.detectChanges();
    tick(351);
    component.openPostTagSearch();
    expect(component.postTagSuggestions).toEqual([]);
    expect(community.searchProfiles).not.toHaveBeenCalled();
    component.searchPostTags('an');
    tick(400);
    expect(community.searchProfiles).not.toHaveBeenCalled();
    component.searchPostTags('ana');
    tick(400);
    expect(community.searchProfiles).toHaveBeenCalledOnceWith('ana');
    expect(component.postTagSuggestions.map(p=>p.username)).toEqual(['ana','bruno']);
    component.tagPostProfile(component.postTagSuggestions[0]);
    expect(component.postContent).toContain('@ana');
    expect(community.discoverProfiles).toHaveBeenCalled();
    fixture.destroy();
  }));

  it('requires a verified map suggestion rather than arbitrary location text', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    component.postLocation = 'ben';
    component.postLocationOpen = true;
    component.selectPostPlaceName();
    expect(component.postLocationVerified).toBeFalse();
    expect(component.postLocationError).toContain('localização real');
    component.selectPostRealPlace({id:'osm:1',label:'Benfica',subtitle:'Lisboa, Portugal',
      latitude:38.75,longitude:-9.17});
    expect(component.postLocation).toContain('Benfica');
    expect(component.postLocationVerified).toBeTrue();
    expect(component.postLocationOpen).toBeFalse();
    fixture.destroy();
  }));

  it('reconciles live like and comment counts without replacing the current feed card', fakeAsync(() => {
    const post: FeedItem = {
      type:'POST', postId:42, authorUsername:'ana', authorDisplayName:'Ana',
      authorProfilePicUrl:null, content:'Jogo de hoje', imageUrl:null,
      createdAt:'2026-11-12T20:00:00Z', sessionId:null, sport:null, city:null,
      gameDate:null, likeCount:2, likedByMe:false, commentCount:1
    };
    feed.feed.and.returnValues(of([post]), of([{
      ...post, likeCount:3, commentCount:2, likedByMe:true
    }]));
    fixture.detectChanges();
    tick(351);
    const displayed = component.items[0];
    expect(displayed.likeCount).toBe(2);
    socialChanged.next();
    tick(751);
    expect(displayed.likeCount).toBe(3);
    expect(displayed.commentCount).toBe(2);
    expect(displayed.likedByMe).toBeTrue();
    expect(component.items[0]).toBe(displayed);
    fixture.destroy();
  }));

  it('groups repeated attendance per session without hiding regular posts', fakeAsync(() => {
    const makeItem = (type: FeedItem['type'], username: string, sessionId: number | null): FeedItem => ({
      type, postId: type === 'POST' ? 42 : null,
      authorUsername: username, authorDisplayName: username,
      authorProfilePicUrl: null, content: type === 'POST' ? 'Grande jogo!' : null,
      imageUrl: null, createdAt: '2026-11-11T18:00:00Z',
      sessionId, sport: 'Futebol', city: 'Lisboa', gameDate: '2026-11-11T17:00:00Z',
      likeCount: 0, likedByMe: false, commentCount: 0
    });
    fixture.detectChanges();
    tick(351);
    component.items = [
      { ...makeItem('SESSION_ATTENDED', 'miguel', 17), resultOutcome: 'WIN', resultScoreFor: 5, resultScoreAgainst: 3, resultMvp: true },
      makeItem('SESSION_ATTENDED', 'ana', 17),
      makeItem('SESSION_ATTENDED', 'ana', 17),
      makeItem('SESSION_ATTENDED', 'joao', 18),
      makeItem('POST', 'ana', null)
    ];
    expect(component.attendanceGroups.length).toBe(2);
    expect(component.attendanceGroups.find(group => group.sessionId === 17)?.count).toBe(2);
    expect(component.attendanceGroups.find(group => group.sessionId === 17)?.ownActivity?.authorUsername).toBe('miguel');
    expect(component.fullFeedItems.map(item => item.type)).toEqual(['POST']);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.feed-attendance-row').length).toBe(2);
    // The recorded result shows for the person the row is about; games without a result show nothing extra.
    const results = Array.from(root.querySelectorAll('.feed-attendance-result')).map(el => el.textContent?.trim());
    expect(results).toEqual(['🏆 miguel ganhou 5–3 · ⭐ MVP']);
    const summaries = Array.from(root.querySelectorAll('.feed-attendance-summary strong'))
      .map(element => element.textContent?.trim());
    expect(summaries).toContain('miguel e mais 1 participaram num jogo de Futebol');
    expect(summaries).toContain('joao participou num jogo de Futebol');
    expect(root.querySelectorAll('.feed-list .feed-card').length).toBe(1);
  }));

  it('lets a viewer hide grouped activity and regular posts without deleting them', fakeAsync(() => {
    const storageKey = 'jynlo:hidden-feed:v1:miguel';
    localStorage.removeItem(storageKey);
    const attendance: FeedItem = {
      type: 'SESSION_ATTENDED', sessionId: 17, postId: null,
      authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: null, imageUrl: null,
      createdAt: '2026-11-11T18:00:00Z', sport: 'Futebol', city: 'Lisboa',
      gameDate: '2026-11-11T17:00:00Z', likeCount: 0, likedByMe: false, commentCount: 0
    };
    const post: FeedItem = { ...attendance, type: 'POST', sessionId: null, postId: 42, content: 'Grande jogo!' };
    fixture.detectChanges();
    tick(351);
    component.items = [attendance, post];
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.feed-attendance-hide')).not.toBeNull();
    expect(root.querySelector('.feed-hide-post')).not.toBeNull();

    (root.querySelector('.feed-attendance-hide') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.attendanceGroups.length).toBe(0);
    expect(component.items.length).toBe(2);
    expect(JSON.parse(localStorage.getItem(storageKey) || '[]')).toContain('attendance:17');
    expect(root.textContent).toContain(t('feed.hiddenOnlyForYou'));

    component.undoHideFromMyFeed();
    expect(component.attendanceGroups.length).toBe(1);
    component.hideFromMyFeed(post);
    fixture.detectChanges();
    expect(component.fullFeedItems.length).toBe(0);
    expect(component.items.length).toBe(2);
    expect(JSON.parse(localStorage.getItem(storageKey) || '[]')).toContain('post:42');

    localStorage.removeItem(storageKey);
  }));

  it('hides authored posts on the server and restores them with undo', fakeAsync(() => {
    const post: FeedItem = {
      type: 'POST', postId: 801, sessionId: null,
      authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Foto de jogo', imageUrl: '/media/photo.jpg',
      createdAt: '2026-11-12T18:00:00Z', sport: null, city: null, gameDate: null,
      likeCount: 1, likedByMe: false, commentCount: 1
    };
    fixture.detectChanges();
    tick(351);
    component.items = [post];
    feed.feed.and.returnValue(of([post]));
    component.hideFromMyFeed(post);
    expect(feed.hidePost).toHaveBeenCalledOnceWith(801);
    expect(component.fullFeedItems).toEqual([]);
    component.undoHideFromMyFeed();
    expect(feed.restoreHiddenPost).toHaveBeenCalledOnceWith(801);
    expect(component.recentlyHiddenFeedEntry).toBeNull();
    expect(component.fullFeedItems.map(item => item.postId)).toContain(801);
    localStorage.removeItem('jynlo:hidden-feed:v1:miguel');
  }));

  it('keeps a post visible when persistent hiding fails and offers a retry', fakeAsync(() => {
    const post: FeedItem = {
      type: 'POST', postId: 802, sessionId: null,
      authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Foto de jogo', imageUrl: null,
      createdAt: '2026-11-12T18:00:00Z', sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    };
    fixture.detectChanges();
    tick(351);
    component.items = [post];
    feed.hidePost.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.hideFromMyFeed(post);
    expect(component.fullFeedItems).toContain(post);
    expect(component.actionError).toContain('Não foi possível');
    expect(component.recentlyHiddenFeedEntry).toBeNull();
  }));

  it('lists account-hidden publications and restores them through the management panel', fakeAsync(() => {
    const post: FeedItem = {
      type: 'POST', postId: 831, sessionId: null,
      authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Treino', imageUrl: null,
      createdAt: '2026-11-12T18:00:00Z', sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    };
    fixture.detectChanges();
    tick(351);
    feed.hiddenPosts.and.returnValue(of([post]));
    feed.feed.and.returnValue(of([post]));
    component.toggleHiddenPostsPanel();
    expect(feed.hiddenPosts).toHaveBeenCalled();
    expect(component.hiddenPostsList.map(item => item.postId)).toEqual([831]);
    expect(component.hiddenPostsPanelOpen).toBeTrue();
    component.restoreHiddenPostFromPanel(831);
    expect(feed.restoreHiddenPost).toHaveBeenCalledOnceWith(831);
    expect(component.hiddenPostsList).toEqual([]);
    expect(component.items.map(item => item.postId)).toContain(831);
  }));

  it('does not remove hidden publications from management when restoring fails', fakeAsync(() => {
    const post: FeedItem = {
      type: 'POST', postId: 832, sessionId: null,
      authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Treino', imageUrl: null,
      createdAt: '2026-11-12T18:00:00Z', sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    };
    fixture.detectChanges();
    tick(351);
    feed.hiddenPosts.and.returnValue(of([post]));
    component.toggleHiddenPostsPanel();
    feed.restoreHiddenPost.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.restoreHiddenPostFromPanel(832);
    expect(component.hiddenPostsList.map(item => item.postId)).toEqual([832]);
    expect(component.hiddenPostsError).toContain('Não foi possível');
  }));

  it('restores hidden entries from account-scoped storage on feed initialization', fakeAsync(() => {
    const storageKey = 'jynlo:hidden-feed:v1:miguel';
    localStorage.setItem(storageKey, JSON.stringify(['post:42', 'attendance:17']));
    const post: FeedItem = {
      type: 'POST', postId: 42, sessionId: null,
      authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Publicação', imageUrl: null,
      createdAt: '2026-11-11T18:00:00Z', sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    };
    fixture.detectChanges();
    tick(351);
    component.items = [post, { ...post, postId: 43 }];
    expect(component.fullFeedItems.map(item => item.postId)).toEqual([43]);
    localStorage.removeItem(storageKey);
  }));

  it('limits automatic activity to five sessions until explicitly expanded', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    component.items = Array.from({ length: 8 }, (_, index) => ({
      type: 'SESSION_ATTENDED', sessionId: index + 1,
      authorUsername: 'player' + index, authorDisplayName: 'Player ' + index,
      authorProfilePicUrl: null, postId: null, content: null, imageUrl: null,
      createdAt: '2026-11-11T18:00:00Z', sport: 'Futebol', city: 'Lisboa',
      gameDate: '2026-11-11T17:00:00Z', likeCount: 0,
      likedByMe: false, commentCount: 0
    } as FeedItem));
    fixture.detectChanges();
    expect(component.displayedAttendanceGroups.length).toBe(5);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.feed-attendance-row').length).toBe(5);
    const expand = (fixture.nativeElement as HTMLElement).querySelector('.feed-attendance-expand') as HTMLButtonElement;
    expect(expand).not.toBeNull();
    expand.click();
    fixture.detectChanges();
    expect(component.displayedAttendanceGroups.length).toBe(8);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.feed-attendance-row').length).toBe(8);
  }));

  it('keeps the feed content visible without a redundant promotional hero', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.feed-v3-welcome')).toBeNull();
    expect(root.querySelector('app-social-stories')).not.toBeNull();
    expect(root.querySelector('.feed-create-prompt')).toBeNull();
    expect(root.querySelector('.week-hub')).not.toBeNull();
    component.ngOnDestroy();
  }));

  it('uses the approved premium Concept One feed with genuine existing interactions', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.jynlo-feed-premium .jynlo-feed-hero')).toBeNull();
    expect(root.querySelector('.jynlo-premium-week .week-hub-grid')).not.toBeNull();
    // The week hub keeps only my next game; open games live in the sidebar (no duplicates).
    expect(root.querySelectorAll('.jynlo-premium-week .week-hub-card').length).toBe(1);
    const grid = root.querySelector('.jynlo-premium-week .week-hub-grid') as HTMLElement;
    expect(getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length).toBe(1);
    expect(root.querySelector('.jynlo-premium-week .week-hub-card[aria-label="As tuas comunidades"]')).toBeNull();
    expect(root.querySelector('.jynlo-premium-feed-grid')).not.toBeNull();
    expect(root.querySelector('a[href="/menu/events"]')).not.toBeNull();
    component.ngOnDestroy();
  }));

  it('the side column always shows that Jynlo is on Instagram, opening in a new tab (and no second banner on top)', () => {
    expect((fixture.nativeElement as HTMLElement).querySelector('app-instagram-banner')).toBeNull();
    fixture.detectChanges();
    const card = (fixture.nativeElement as HTMLElement).querySelector('.feed-v3-instagram-card a') as HTMLAnchorElement | null;
    expect(card).not.toBeNull();
    expect(card!.href).toBe('https://www.instagram.com/jynlosports/');
    expect(card!.target).toBe('_blank');
    expect(card!.rel).toContain('noopener');
  });
  it('keeps the Feed in two content columns without duplicate site navigation', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const shell = root.querySelector('.feed-v3-shell')!;
    expect(shell.querySelector('.feed-left-rail')).toBeNull();
    expect(shell.querySelector('.feed-rail-links')).toBeNull();
    expect(shell.querySelector('.jynlo-feed-quick-actions')).toBeNull();
    expect(shell.querySelector('app-social-stories')).not.toBeNull();
    // Publishing and going live are in Criar (＋), not a «Em que estás a pensar?» box on Início.
    expect(shell.querySelector('.feed-create-prompt')).toBeNull();
    expect(shell.querySelector('.feed-entry-live-action button')).toBeNull();
    expect(shell.querySelector('.feed-main .feed-v3-welcome')).toBeNull();
    expect(shell.querySelector('.feed-main .week-hub-grid')).not.toBeNull();
    expect(shell.querySelector('.feed-main .composer textarea')).not.toBeNull();
    expect(shell.querySelector('.feed-sidebar .feed-v3-community-panel')).toBeNull();
    expect(shell.querySelector('.feed-sidebar .feed-v3-join-card a[href="/menu/communities"]')).not.toBeNull();
    expect(shell.querySelectorAll('.feed-discovery-card').length).toBe(2);
    component.ngOnDestroy();
  }));

  it('keeps premium Feed buttons consistent without changing their real routes and actions', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.feed-rail-links')).toBeNull();
    expect(root.querySelectorAll('.composer-actions .jp-tool, .composer-actions .jp-publish').length).toBe(4);

    expect(root.querySelector('.feed-hero-cta')).toBeNull();
    expect(root.querySelector('.feed-create-prompt')).toBeNull();

    const secondary = root.querySelector('.week-hub-create') as HTMLAnchorElement;
    expect(secondary.classList.contains('jynlo-premium-btn--quiet')).toBeTrue();
    expect(secondary.getAttribute('href')).toBe('/menu/my-sessions');

    const composer = root.querySelector('.composer')!;
    const pickers = Array.from(composer.querySelectorAll<HTMLLabelElement>('.image-picker'));
    expect(pickers.length).toBe(3);
    expect(pickers.every(label => label.classList.contains('jp-tool'))).toBeTrue();
    expect(pickers.every(label => label.querySelector('input[type="file"]') !== null)).toBeTrue();
    expect(pickers.every(label => label.querySelector('svg.feed-ui-icon') !== null)).toBeTrue();

    const submit = composer.querySelector('button.jp-publish') as HTMLButtonElement;
    expect(submit.disabled).toBeTrue();
    expect(root.querySelector('.feed-v3-join-action[href="/menu/communities"]')).not.toBeNull();
    expect(root.querySelectorAll('.feed-v3-side-heading > a.feed-inline-link[href="/menu/profiles"]').length).toBe(1);
    expect(root.querySelectorAll('.feed-sidebar-link[href="/menu/events"]').length).toBe(1);
    expect(root.querySelectorAll('.feed-sidebar-link[href="/menu/profiles"]').length).toBe(0);
    component.ngOnDestroy();
  }));

  it('shows member communities instead of the discovery promotion when one exists', fakeAsync(() => {
    groups.mine.and.returnValue(of([
      { id: 11, name: 'Clube de Padel', visibility: 'PUBLIC', myRole: 'MEMBER', memberCount: 4, sport: 'Padel' }
    ] as any));
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();
    const sidebar = (fixture.nativeElement as HTMLElement).querySelector('.feed-sidebar')!;
    expect(sidebar.querySelector('.feed-v3-community-panel')).not.toBeNull();
    expect(sidebar.querySelector('.feed-v3-community-row[href="/menu/communities/11"]')).not.toBeNull();
    expect(sidebar.querySelector('.feed-v3-join-card')).toBeNull();
    component.ngOnDestroy();
  }));

  it('keeps the feed controls real and separates the primary and weekly navigation actions', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.jynlo-feed-hero')).toBeNull();
    expect(root.querySelector('app-social-stories')).not.toBeNull();
    expect(root.querySelector('.week-hub-heading .week-hub-create')?.getAttribute('href')).toBe('/menu/my-sessions');
    expect(root.querySelector('.composer textarea')).not.toBeNull();
    expect(root.querySelectorAll('.composer-actions .image-picker').length).toBe(3);
    expect(root.querySelector('.composer-actions button.jp-publish')).not.toBeNull();
    expect(root.querySelector('.feed-layout .feed-main')).not.toBeNull();
    expect(root.querySelector('.feed-layout .feed-sidebar')).not.toBeNull();
    component.ngOnDestroy();
  }));

  it('has no «Em que estás a pensar?» box on Início; the full post dialog still opens from Criar', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const root = fixture.nativeElement as HTMLElement;
    const storyRail = root.querySelector('app-social-stories') as HTMLElement;
    const week = root.querySelector('.week-hub') as HTMLElement;
    expect(root.querySelector('.feed-create-entry')).toBeNull();
    expect(storyRail).not.toBeNull();
    // Início opens with the games (próximos jogos e jogos com vagas); Stories come after.
    expect(week.compareDocumentPosition(storyRail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(component.postComposerOpen).toBeFalse();
    component.openPostComposer();
    fixture.detectChanges();
    expect(component.postComposerOpen).toBeTrue();
    const dialog = root.querySelector('.composer[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-hidden')).toBeNull();
    expect(dialog.querySelector('.composer-media-tools')).not.toBeNull();
  }));

  it('retains draft and attached media when the post dialog closes or publishing fails', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    component.openPostComposer();
    component.postContent = 'Treino com amigos';
    component.postLocation = 'Benfica';
    component.postLocationVerified = true;
    const photo = new File(['photo'], 'treino.jpg', { type: 'image/jpeg' });
    component.postImageFile = photo;
    component.closePostComposer();
    expect(component.postComposerOpen).toBeFalse();
    expect(component.postImageFile).toBe(photo);
    component.openPostComposer();
    feed.createPost.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.publish();
    expect(component.postComposerOpen).toBeTrue();
    expect(component.postImageFile).toBe(photo);
    expect(component.postContent).toBe('Treino com amigos');
    expect(component.postLocation).toBe('Benfica');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.feed-post-error')?.textContent).toBeTruthy();
  }));

  it('keeps an already selected photo when extending the draft into a mixed album', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const create = spyOn(URL, 'createObjectURL').and.returnValues('blob:first', 'blob:video');
    const photo = new File(['photo'], 'first.jpg', { type: 'image/jpeg' });
    const video = new File(['video'], 'goal.mp4', { type: 'video/mp4' });
    component.postImageFile = photo;
    component.postImagePreview = 'data:image/jpeg;base64,abc';
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [video], configurable: true });
    component.onPostGalleryChange({ target: input } as unknown as Event);
    expect(component.postGallery.map(item => item.file)).toEqual([photo, video]);
    expect(component.postImageFile).toBeUndefined();
    expect(create).toHaveBeenCalledTimes(2);
    expect(component.actionError).toBe('');
    component.clearPostGallery();
  }));

  it('keeps a previously selected video when adding photos to an album', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    spyOn(URL, 'createObjectURL').and.returnValues('blob:old-video', 'blob:photo');
    const clip = new File(['video'], 'clip.mp4', { type: 'video/mp4' });
    const photo = new File(['image'], 'group.png', { type: 'image/png' });
    component.postVideoFile = clip;
    component.postVideoPreview = '';
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [photo], configurable: true });
    component.onPostGalleryChange({ target: input } as unknown as Event);
    expect(component.postGallery.map(item => item.file)).toEqual([clip, photo]);
    expect(component.postVideoFile).toBeUndefined();
    component.clearPostGallery();
  }));

  it('does not silently remove an existing image when album selection is invalid', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const original = new File(['photo'], 'original.png', { type: 'image/png' });
    const invalid = new File(['file'], 'invalid.gif', { type: 'image/gif' });
    component.postImageFile = original;
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [invalid], configurable: true });
    component.onPostGalleryChange({ target: input } as unknown as Event);
    expect(component.postImageFile).toBe(original);
    expect(component.postGallery).toEqual([]);
    expect(component.actionError).toContain('Até 6');
  }));

  it('shows a publication receipt and provides a direct way to find the new post', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const published: FeedItem = {
      type: 'POST', postId: 975, authorUsername: 'miguel', authorDisplayName: 'Miguel',
      authorProfilePicUrl: null, content: 'Treino de hoje', imageUrl: null,
      createdAt: '2026-11-15T12:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    };
    feed.createPost.and.returnValue(of(published));
    component.postContent = 'Treino de hoje';
    component.publish();
    expect(component.recentlyPublishedPostId).toBe(975);
    fixture.detectChanges();
    const notice = (fixture.nativeElement as HTMLElement).querySelector('[aria-label="Publicação confirmada"]');
    expect(notice?.textContent).toContain('Publicação confirmada');
    const scroll = jasmine.createSpy('scrollIntoView');
    spyOn(document, 'getElementById').and.returnValue({ scrollIntoView: scroll } as unknown as HTMLElement);
    component.focusPublishedPost();
    expect(document.getElementById).toHaveBeenCalledWith('jynlo-post-975');
    expect(scroll).toHaveBeenCalled();
  }));

  it('builds a single mixed album and keeps all files together on publish', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const create = spyOn(URL, 'createObjectURL').and.returnValues('blob:photo', 'blob:video');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const photo = new File(['photo'], 'jogo.png', { type: 'image/png' });
    const video = new File(['video'], 'golo.mp4', { type: 'video/mp4' });
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [photo, video], configurable: true });
    component.onPostGalleryChange({ target: input } as unknown as Event);
    expect(component.postGallery.map(item => item.file)).toEqual([photo, video]);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.composer-album-stage img, .composer-album-stage video').length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.composer-album-dots button').length).toBe(2);
    component.postContent = 'Grande jogo!';
    const published: FeedItem = {
      type: 'POST', postId: 123, authorUsername: 'miguel', authorDisplayName: 'Miguel',
      authorProfilePicUrl: null, content: 'Grande jogo!', imageUrl: null,
      createdAt: '2026-11-12T18:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0,
      extraMedia: [{url:'/media/photo.png', mimeType:'image/png'}]
    };
    feed.createPostAlbum.and.returnValue(of(published));
    component.publish();
    expect(feed.createPostAlbum).toHaveBeenCalledOnceWith('Grande jogo!', [photo, video], undefined, undefined);
    expect(feed.createPost).not.toHaveBeenCalled();
    expect(component.postGallery.length).toBe(0);
    expect(component.items[0].postId).toBe(123);
    expect(revoke).toHaveBeenCalledWith('blob:photo');
    expect(revoke).toHaveBeenCalledWith('blob:video');
    expect(create).toHaveBeenCalledTimes(2);
  }));

  it('preserves caption, location and attachments when the server rejects an upload', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const photo = new File(['image'], 'jogo.jpg', { type: 'image/jpeg' });
    component.postContent = 'Treino da equipa';
    component.postLocation = 'Benfica';
    component.postLocationVerified = true;
    component.postImageFile = photo;
    component.postImagePreview = 'blob:photo';
    feed.createPost.and.returnValue(throwError(() => new HttpErrorResponse({ status: 413 })));

    component.publish();

    expect(component.posting).toBeFalse();
    expect(component.actionError).toContain('demasiado grandes');
    expect(component.postContent).toBe('Treino da equipa');
    expect(component.postLocation).toBe('Benfica');
    expect(component.postImageFile).toBe(photo);
    expect(component.canPublishPost).toBeTrue();
    expect(component.items.length).toBe(0);
  }));

  it('reports connectivity failures and permits retry without losing the album', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const photo = new File(['image'], 'campo.jpg', { type: 'image/jpeg' });
    const video = new File(['video'], 'jogo.mp4', { type: 'video/mp4' });
    component.postGallery = [
      { file: photo, url: 'blob:photo' },
      { file: video, url: 'blob:video' }
    ];
    feed.createPostAlbum.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));

    component.publish();

    expect(component.actionError).toContain('ligação');
    expect(component.postGallery.map(item => item.file)).toEqual([photo, video]);
    expect(component.canPublishPost).toBeTrue();
    component.postGallery = [];
  }));

  it('asks before deleting a post and keeps it if the dialog is cancelled', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const item: FeedItem = {
      type:'POST', postId:990, authorUsername:'miguel', authorDisplayName:'Miguel',
      authorProfilePicUrl:null, content:'Teste', imageUrl:null,
      createdAt:'2026-11-13T14:00:00Z', sessionId:null, sport:null, city:null,
      gameDate:null, likeCount:0, likedByMe:false, commentCount:0
    };
    component.items = [item];
    component.requestDeletePost(item);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(feed.deletePost).not.toHaveBeenCalled();
    component.cancelDeletePost();
    expect(component.items).toEqual([item]);
    component.requestDeletePost(item);
    component.deletePost(item);
    expect(feed.deletePost).toHaveBeenCalledOnceWith(990);
    expect(component.items).toEqual([]);
    expect(component.pendingDeletePost).toBeNull();
    fixture.destroy();
  }));

  it('exposes a real post permalink for native share or manual copying', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const item: FeedItem = {
      type:'POST',postId:991,authorUsername:'miguel',authorDisplayName:'Miguel',
      authorProfilePicUrl:null,content:'Partilhar',imageUrl:null,
      createdAt:'2026-11-13T14:00:00Z',sessionId:null,sport:null,city:null,
      gameDate:null,likeCount:0,likedByMe:false,commentCount:0
    };
    void component.shareFeedPost(item);
    expect(component.postShareTargetId).toBe(991);
    expect(component.postShareLink).toContain('/api/share/posts/991');
    fixture.destroy();
  }));

  it('updates only the authored post caption and location, keeping media and engagement', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const item: FeedItem = {
      type: 'POST', postId: 901, authorUsername: 'miguel', authorDisplayName: 'Miguel',
      authorProfilePicUrl: null, content: 'Antes', imageUrl: '/media/photo.jpg',
      extraMedia: [{ url: '/media/second.jpg', mimeType: 'image/jpeg' }],
      location: 'Lisboa', createdAt: '2026-11-12T18:00:00Z',
      sessionId: null, sport: null, city: null, gameDate: null,
      likeCount: 3, likedByMe: true, commentCount: 2
    };
    component.items = [item];
    component.beginEditPost(item);
    expect(component.editingPostId).toBe(901);
    component.editingPostContent = 'Depois';
    component.editingPostLocation = '  Campo Novo ';
    feed.editPost.and.returnValue(of({ ...item, content: 'Depois', location: 'Campo Novo' }));
    component.savePostEdit(item);
    expect(feed.editPost).toHaveBeenCalledOnceWith(901, 'Depois', 'Campo Novo');
    expect(item.content).toBe('Depois');
    expect(item.location).toBe('Campo Novo');
    expect(item.extraMedia?.length).toBe(1);
    expect(item.likeCount).toBe(3);
    expect(component.editingPostId).toBeNull();
  }));

  it('replaces post photos while preserving likes, comments and post identity', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const item: FeedItem = {
      type:'POST',postId:903,authorUsername:'miguel',authorDisplayName:'Miguel',
      authorProfilePicUrl:null,content:'Antes',imageUrl:'/media/old.jpg',
      extraMedia:[],createdAt:'2026-11-12T18:00:00Z',sessionId:null,
      sport:null,city:null,gameDate:null,likeCount:12,likedByMe:true,commentCount:4
    };
    component.items=[item];
    component.beginEditPost(item);
    const photo = new File(['foto'], 'nova.jpg', {type:'image/jpeg'});
    component.editingPostReplacementFiles=[photo];
    component.editingPostReplaceMedia=true;
    component.editingPostContent='Depois';
    feed.editPostWithMedia.and.returnValue(of({...item, content:'Depois',imageUrl:'/media/new.jpg'}));
    component.savePostEdit(item);
    expect(feed.editPostWithMedia).toHaveBeenCalledOnceWith(903, 'Depois', '', [photo], true);
    expect(item.imageUrl).toBe('/media/new.jpg');
    expect(item.likeCount).toBe(12);
    expect(item.commentCount).toBe(4);
    expect(component.editingPostId).toBeNull();
  }));

  it('does not delete existing post media when an edited upload fails', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const item: FeedItem = {
      type:'POST',postId:904,authorUsername:'miguel',authorDisplayName:'Miguel',
      authorProfilePicUrl:null,content:'Antes',imageUrl:'/media/old.jpg',
      createdAt:'2026-11-12T18:00:00Z',sessionId:null,sport:null,
      city:null,gameDate:null,likeCount:1,likedByMe:false,commentCount:0
    };
    component.items=[item];
    component.beginEditPost(item);
    component.editingPostReplacementFiles=[new File(['foto'],'nova.jpg',{type:'image/jpeg'})];
    component.editingPostReplaceMedia=true;
    feed.editPostWithMedia.and.returnValue(throwError(() => new HttpErrorResponse({status:503})));
    component.savePostEdit(item);
    expect(item.imageUrl).toBe('/media/old.jpg');
    expect(component.editingPostReplaceMedia).toBeTrue();
    expect(component.editingPostReplacementFiles).toHaveSize(1);
  }));

  it('preserves the authored draft and the original publication when editing fails', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const item: FeedItem = {
      type: 'POST', postId: 902, authorUsername: 'miguel', authorDisplayName: 'Miguel',
      authorProfilePicUrl: null, content: 'Texto original', imageUrl: null,
      createdAt: '2026-11-12T18:00:00Z', sessionId: null, sport: null, city: null,
      gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    };
    component.beginEditPost(item);
    component.editingPostContent = 'Texto novo';
    feed.editPost.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.savePostEdit(item);
    expect(item.content).toBe('Texto original');
    expect(component.editingPostContent).toBe('Texto novo');
    expect(component.editingPostId).toBe(902);
    expect(component.actionError).toContain('original');
  }));

  it('opens the full gallery and navigates with keyboard without mutating its post', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const post: FeedItem = {
      type: 'POST', postId: 555, authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Fotografias do jogo', imageUrl: '/media/main.jpg',
      videoUrl: null, extraMedia: [
        { url: '/media/second.png', mimeType: 'image/png' },
        { url: '/media/clip.mp4', mimeType: 'video/mp4' }
      ],
      createdAt: '2026-11-12T18:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    };
    component.items = [post];
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const photos = root.querySelectorAll('.feed-card .feed-media-open');
    expect(photos.length).toBe(1);
    expect(root.querySelector('.feed-post-carousel-counter')?.textContent?.trim()).toBe('1 / 3');
    (photos[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.expandedMedia.length).toBe(3);
    expect(root.querySelector('.feed-lightbox-stage img')).not.toBeNull();
    component.handlePostMediaKeys(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(component.expandedMediaIndex).toBe(1);
    expect(root.querySelector('.feed-lightbox-stage img')?.getAttribute('src')).toContain('second.png');
    component.handlePostMediaKeys(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(root.querySelector('.feed-lightbox')).toBeNull();
    expect(post.extraMedia?.length).toBe(2);
  }));

  it('cycles photo, video and another photo without changing other publications', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const first: FeedItem = {
      type: 'POST', postId: 811, authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Equipa', imageUrl: '/media/team.jpg',
      extraMedia: [
        { url: '/media/moment.mp4', mimeType: 'video/mp4' },
        { url: '/media/end.jpg', mimeType: 'image/jpeg' }
      ], createdAt: '2026-11-12T18:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 1, likedByMe: false, commentCount: 0
    };
    const second: FeedItem = {
      ...first, postId: 812, imageUrl: '/media/other.jpg', extraMedia: [
        { url: '/media/other-next.jpg', mimeType: 'image/jpeg' }
      ]
    };
    component.items = [first, second];
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const cards = root.querySelectorAll('.feed-list .feed-card');
    expect(cards.length).toBe(2);
    const firstCard = cards[0] as HTMLElement;
    const secondCard = cards[1] as HTMLElement;
    expect(firstCard.querySelectorAll('.feed-post-carousel-video').length).toBe(0);
    (firstCard.querySelector('.feed-post-carousel-next') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.selectedPostMediaIndex(first)).toBe(1);
    expect(firstCard.querySelector('.feed-post-carousel-video')?.getAttribute('src')).toContain('moment.mp4');
    expect(component.selectedPostMediaIndex(second)).toBe(0);
    expect(secondCard.querySelector('.feed-post-carousel-counter')?.textContent?.trim()).toBe('1 / 2');
    (firstCard.querySelectorAll('.feed-post-carousel-dots button')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(firstCard.querySelector('.feed-post-carousel-image img')?.getAttribute('src')).toContain('end.jpg');
    expect((firstCard.querySelector('.feed-post-carousel-next') as HTMLButtonElement).disabled).toBeTrue();
    expect(first.likeCount).toBe(1);
  }));

  it('handles keyboard arrows and horizontal swipes without wrapping or swallowing vertical scroll', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const item: FeedItem = {
      type: 'POST', postId: 851, authorUsername: 'joao', authorDisplayName: 'João',
      authorProfilePicUrl: null, content: '', imageUrl: '/media/a.jpg',
      extraMedia: [{ url: '/media/b.jpg', mimeType: 'image/jpeg' }],
      createdAt: '2026-11-12T18:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    };
    component.items = [item];
    fixture.detectChanges();
    const stage = (fixture.nativeElement as HTMLElement).querySelector('.feed-post-carousel') as HTMLElement;
    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(component.selectedPostMediaIndex(item)).toBe(1);
    component.shiftPostMedia(item, 1);
    expect(component.selectedPostMediaIndex(item)).toBe(1);
    component.onPostMediaTouchStart({ changedTouches: [{ clientX: 20, clientY: 20 }] } as unknown as TouchEvent, item);
    component.onPostMediaTouchEnd({ changedTouches: [{ clientX: 120, clientY: 30 }] } as unknown as TouchEvent, item);
    expect(component.selectedPostMediaIndex(item)).toBe(0);
    component.onPostMediaTouchStart({ changedTouches: [{ clientX: 20, clientY: 20 }] } as unknown as TouchEvent, item);
    component.onPostMediaTouchEnd({ changedTouches: [{ clientX: 150, clientY: 250 }] } as unknown as TouchEvent, item);
    expect(component.selectedPostMediaIndex(item)).toBe(0);
  }));

  it('reorders album attachments and sends the chosen cover first', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const first = new File(['one'], 'first.jpg', { type: 'image/jpeg' });
    const cover = new File(['two'], 'cover.jpg', { type: 'image/jpeg' });
    const clip = new File(['three'], 'clip.mp4', { type: 'video/mp4' });
    component.postGallery = [
      { file: first, url: 'blob:first' },
      { file: cover, url: 'blob:cover' },
      { file: clip, url: 'blob:clip' }
    ];

    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.composer-album-dots button').length).toBe(3);
    component.movePostGalleryItem(1, -1);
    fixture.detectChanges();
    expect(component.postGallery.map(item => item.file.name)).toEqual([
      'cover.jpg', 'first.jpg', 'clip.mp4'
    ]);
    expect(root.querySelector('.composer-album-toolbar .composer-media-name')?.textContent).toContain('cover.jpg');
    component.movePostGalleryItem(0, -1);
    component.movePostGalleryItem(2, 1);
    expect(component.postGallery[0].file).toBe(cover);
    feed.createPostAlbum.and.returnValue(of({
      type: 'POST', postId: 902, authorUsername: 'miguel', authorDisplayName: 'Miguel',
      authorProfilePicUrl: null, content: '', imageUrl: '/media/cover.jpg',
      createdAt: new Date().toISOString(), sessionId: null, sport: null, city: null,
      gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    }));
    component.publish();
    expect(feed.createPostAlbum).toHaveBeenCalledOnceWith('', [cover, first, clip], undefined, undefined);
  }));

  it('publishes a photo without a caption and keeps empty posts disabled', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    expect(component.canPublishPost).toBeFalse();
    const photo = new File(['image'], 'jogo.jpg', {type:'image/jpeg'});
    component.postImageFile = photo;
    component.postImagePreview = 'blob:photo-preview';
    expect(component.canPublishPost).toBeTrue();
    feed.createPost.and.returnValue(of({
      type:'POST', postId:202, authorUsername:'miguel', authorDisplayName:'Miguel',
      authorProfilePicUrl:null, content:'', imageUrl:'/media/jogo.jpg',
      createdAt:new Date().toISOString(),sessionId:null,sport:null,city:null,
      gameDate:null,likeCount:0,likedByMe:false,commentCount:0
    }));
    component.publish();
    expect(feed.createPost).toHaveBeenCalledOnceWith('', photo, undefined, undefined, undefined);
    expect(component.items[0].content).toBe('');
    expect(component.canPublishPost).toBeFalse();
  }));

  it('publishes the voluntary location with a picture and clears it only on success', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const photo=new File(['jpeg'],'treino.jpg',{type:'image/jpeg'});
    component.postImageFile=photo;
    component.postContent='';
    component.postLocation='  Campo Municipal, Lisboa  ';
    component.postLocationVerified = true;
    feed.createPost.and.returnValue(of({
      type:'POST',postId:213,authorUsername:'miguel',authorDisplayName:'Miguel',
      authorProfilePicUrl:null,content:'',location:'Campo Municipal, Lisboa',
      imageUrl:'/media/treino.jpg',createdAt:new Date().toISOString(),
      sessionId:null,sport:null,city:null,gameDate:null,likeCount:0,
      likedByMe:false,commentCount:0
    }));
    component.publish();
    expect(feed.createPost).toHaveBeenCalledOnceWith(
      '',photo,undefined,undefined,'Campo Municipal, Lisboa');
    expect(component.postLocation).toBe('');
    expect(component.items[0].location).toBe('Campo Municipal, Lisboa');
  }));

  it('uses one-file multipart upload for a gallery with a single picture', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const picture = new File(['image'], 'unica.png', {type:'image/png'});
    component.postGallery = [{file: picture, url:'blob:gallery-photo'}];
    feed.createPost.and.returnValue(of({
      type:'POST', postId:203,authorUsername:'miguel',authorDisplayName:'Miguel',
      authorProfilePicUrl:null,content:'',imageUrl:'/media/unica.png',
      createdAt:new Date().toISOString(),sessionId:null,sport:null,city:null,
      gameDate:null,likeCount:0,likedByMe:false,commentCount:0
    }));
    component.publish();
    expect(feed.createPost).toHaveBeenCalledOnceWith('',picture,undefined,undefined,undefined);
    expect(feed.createPostAlbum).not.toHaveBeenCalled();
    expect(component.postGallery.length).toBe(0);
  }));

  it('shows a contained image preview with a separate accessible remove action', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    component.postImageFile = new File(['screenshot'], 'captura-de-ecra.png', {type: 'image/png'});
    component.postImagePreview = 'data:image/png;base64,c2NyZWVuc2hvdA==';
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const preview = root.querySelector('.composer-media-item--single') as HTMLElement;
    expect(preview).not.toBeNull();
    expect(preview.querySelector('.composer-media-frame img')).not.toBeNull();
    expect(preview.querySelector('.composer-media-item-footer .composer-media-name')?.textContent)
      .toContain('captura-de-ecra.png');
    expect(preview.querySelector('.remove-image')).toBeNull();
    const remove = preview.querySelector('button.composer-media-remove') as HTMLButtonElement;
    expect(remove).not.toBeNull();
    expect(remove.getAttribute('aria-label')).toContain('captura-de-ecra.png');
    remove.click();
    fixture.detectChanges();
    expect(component.postImageFile).toBeUndefined();
    expect(root.querySelector('.composer-media')).toBeNull();
    expect(root.querySelector('.composer-publish')).not.toBeNull();
  }));

  it('presents gallery thumbnails and independent removal inside a responsive media stage', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    spyOn(URL, 'createObjectURL').and.returnValues('blob:one', 'blob:two');
    const files = [new File(['one'], 'primeira.png', {type: 'image/png'}),
      new File(['two'], 'segunda.png', {type: 'image/png'})];
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', {value: files});
    component.onPostGalleryChange({target: input} as unknown as Event);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.composer-album-stage img').length).toBe(1);
    expect(root.querySelectorAll('.composer-album-dots button').length).toBe(2);
    expect(root.querySelector('.composer-media-title')?.textContent).toContain('2 ficheiros');
    // Adding files selects the last attachment by default; start from the first
    // before advancing so this assertion exercises the second attachment.
    component.showPostGallery(0);
    fixture.detectChanges();
    component.shiftPostGallery(1);
    fixture.detectChanges(); // Render the newly selected attachment before clicking its removal control.
    expect(component.postGalleryIndex).toBe(1);
    const remove = root.querySelector('.composer-album-toolbar > button:last-child') as HTMLButtonElement;
    remove.click();
    fixture.detectChanges();
    expect(component.postGallery.length).toBe(1);
    expect(root.querySelectorAll('.composer-album-stage img').length).toBe(1);
  }));

  it('allows video selection, limits its size and keeps photo/video mutually exclusive', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const url = spyOn(URL, 'createObjectURL').and.returnValue('blob:test-video');
    const revoke = spyOn(URL, 'revokeObjectURL');
    const video = new File(['video bytes'], 'clip.mp4', { type: 'video/mp4' });
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [video], configurable: true });
    component.onPostVideoChange({ target: input } as unknown as Event);
    fixture.detectChanges();
    expect(url).toHaveBeenCalledOnceWith(video);
    expect(component.postVideoFile).toBe(video);
    expect(component.postImageFile).toBeUndefined();
    expect((fixture.nativeElement as HTMLElement).querySelector('.composer-media-frame video')).not.toBeNull();
    component.removePostVideo();
    expect(revoke).toHaveBeenCalledWith('blob:test-video');
    expect(component.postVideoFile).toBeUndefined();
    component.ngOnDestroy();
  }));

  it('rejects oversized and unsupported video files', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    for (const video of [
      new File(['fake'], 'example.mov', { type: 'video/quicktime' }),
      new File([new Uint8Array(20 * 1024 * 1024 + 1)], 'large.mp4', { type: 'video/mp4' })
    ]) {
      const input = document.createElement('input');
      Object.defineProperty(input, 'files', { value: [video], configurable: true });
      component.onPostVideoChange({ target: input } as unknown as Event);
      expect(component.postVideoFile).toBeUndefined();
      expect(component.actionError).toBeTruthy();
    }
    component.ngOnDestroy();
  }));

  it('keeps the week shortcut but omits the duplicated feed Create session hero', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.week-recruit')).toBeNull();
    expect(root.querySelectorAll('.feed-hero-cta')).toHaveSize(0);
    expect(root.querySelectorAll('.week-hub-create')).toHaveSize(1);
    expect(root.querySelector('.week-hub-create')?.getAttribute('href')).toBe('/menu/my-sessions');
  }));

  it('keeps narrow community suggestions separated, accessible and within their panel', fakeAsync(() => {
    const community = (id: number, name: string) => ({
      id, name, description: null, sport: 'Futebol', sports: ['Futebol'],
      photoUrl: null, visibility: 'PRIVATE' as const, rankingsEnabled: false,
      ownerUsername: 'ana', myRole: 'MEMBER' as const, memberCount: id,
      createdAt: '2026-10-01T09:00:00Z', members: []
    });
    groups.mine.and.returnValue(of([
      community(2, 'reis da cerveja'), community(3, 'Colégio Pio'),
      community(4, 'Uma comunidade com um nome muito longo para um cartão lateral')
    ]));

    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();

    const panel = (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('.feed-v3-community-panel')!;
    const list = panel.querySelector<HTMLElement>('.feed-v3-communities')!;
    const links = Array.from(panel.querySelectorAll<HTMLAnchorElement>('.feed-v3-community-row'));
    expect(links.length).toBe(3);
    expect(getComputedStyle(list).display).toBe('grid');
    expect(parseFloat(getComputedStyle(list).rowGap)).toBeGreaterThanOrEqual(8);
    expect(panel.querySelectorAll('.feed-v3-side-heading a').length).toBe(1);
    expect(panel.querySelectorAll('.feed-v3-side-button').length).toBe(0);
    links.forEach((link, index) => {
      expect(link.getAttribute('href')).toBe('/menu/communities/' + (index + 2));
      expect(link.getAttribute('title')).toBeTruthy();
      expect(link.getAttribute('aria-label')).toBe(link.getAttribute('title'));
      expect(getComputedStyle(link).boxSizing).toBe('border-box');
      expect(getComputedStyle(link).display).toBe('grid');
      expect(getComputedStyle(link.querySelector('strong')!).textOverflow).toBe('ellipsis');
    });
    const positions = links.map(link => link.getBoundingClientRect());
    if (positions.every(position => position.height > 0)) {
      for (let index = 1; index < positions.length; index++) {
        expect(positions[index].top).toBeGreaterThanOrEqual(positions[index - 1].bottom + 7);
      }
    }
    component.ngOnDestroy();
  }));

  it('shows my sports week before the feed using real session and community links', fakeAsync(() => {
    const at = Date.now() + 86_400_000;
    const upcoming = (id: number, other: Partial<SessionSummary> = {}): SessionSummary => ({
      id, sport: 'Padel', city: 'Lisboa', gameDate: new Date(at).toISOString(),
      distanceKm: null, participantCount: 3, maxParticipants: 4,
      priceAmount: 0, privateGame: false, audience: 'PUBLIC', status: 'OPEN', ...other
    });
    sessions.mine.and.returnValue(of({
      created: [upcoming(4, { privateGame: true, audience: 'COMMUNITY_ONLY' })],
      joined: [upcoming(4)],
      waitlisted: [upcoming(5)]
    }));
    sessions.discover.and.returnValue(of([
      upcoming(4), upcoming(5), upcoming(6), upcoming(7, { privateGame: true }),
      upcoming(8, { audience: 'COMMUNITY_ONLY' }), upcoming(9, { participantCount: 4 })
    ]));
    groups.mine.and.returnValue(of([{
      id: 13, name: 'Amigos de desporto', description: null, sport: 'Futebol', sports: ['Futebol'],
      photoUrl: null, visibility: 'PRIVATE', rankingsEnabled: false,
      ownerUsername: 'ana', myRole: 'MEMBER', memberCount: 12,
      createdAt: '2026-10-01T09:00:00Z', members: []
    }]));

    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const hub = root.querySelector<HTMLElement>('.week-hub');
    expect(hub).not.toBeNull();
    expect(root.querySelector('.feed-main')?.contains(hub)).toBeTrue();
    expect(root.querySelector('.feed-layout')?.contains(hub)).toBeTrue();
    expect(root.querySelector('.feed-main')?.querySelector('.composer')).not.toBeNull();
    expect(hub?.querySelector('a[href="/menu/events/4"]')).not.toBeNull();
    expect(hub?.querySelector('a[href="/menu/events/5"]')).not.toBeNull();
    // Open games are only in the sidebar now, so the same game never appears twice.
    expect(hub?.querySelector('a[href="/menu/events/6"]')).toBeNull();
    expect(root.querySelector('.feed-sidebar a[href="/menu/events/6"]')).not.toBeNull();
    expect(root.querySelector('.feed-v3-community-panel a[href="/menu/communities/13"]')).not.toBeNull();
    expect(hub?.querySelector('a[href="/menu/events/7"]')).toBeNull();
    expect(hub?.querySelector('a[href="/menu/events/8"]')).toBeNull();
    expect(hub?.querySelector('a[href="/menu/events/9"]')).toBeNull();
    expect(groups.mine).toHaveBeenCalledTimes(1);
  }));

  it('offers a share shortcut only on my upcoming public games with vacancies', fakeAsync(() => {
    const future = new Date(Date.now() + 36_000_000).toISOString();
    const game = (id: number, override: Partial<SessionSummary> = {}): SessionSummary => ({
      id, sport: 'Futebol', city: 'Lisboa', gameDate: future,
      distanceKm: null, participantCount: 7, maxParticipants: 10,
      priceAmount: 0, status: 'OPEN', privateGame: false, audience: 'PUBLIC', ...override
    });
    sessions.mine.and.returnValue(of({
      created: [
        game(10), game(11, { privateGame: true }), game(12, { audience: 'COMMUNITY_ONLY' }),
        game(13, { participantCount: 10 }), game(14, { status: 'CANCELLED' })
      ],
      joined: [game(15)], waitlisted: []
    }));
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();

    const shortcuts = (fixture.nativeElement as HTMLElement)
      .querySelectorAll<HTMLAnchorElement>('.week-share-action');
    expect(shortcuts.length).toBe(1);
    expect(shortcuts[0].getAttribute('href')).toBe('/menu/events/10?promote=1');
    expect(shortcuts[0].textContent).toContain('3');
    expect(component.canPromoteWeekGame(game(15))).toBeFalse();
    expect(component.canPromoteWeekGame(game(10, { gameDate: '2020-01-01T10:00:00Z' }))).toBeFalse();
    expect(component.canPromoteWeekGame(game(11, { privateGame: true }))).toBeFalse();
    expect(component.canPromoteWeekGame(game(12, { audience: 'COMMUNITY_ONLY' }))).toBeFalse();
  }));

  it('shows independent empty states when there are no sessions or communities', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();
    const hub = (fixture.nativeElement as HTMLElement).querySelector('.week-hub');
    const root = fixture.nativeElement as HTMLElement;
    expect(hub?.querySelector('[data-test="week-empty"]')?.textContent).toContain(t('Ainda não tens jogos esta semana.'));
    expect(hub?.querySelectorAll('[data-test="week-empty"] a[href="/menu/events"]').length).toBe(1);
    expect(root.querySelector('[data-test="suggested-empty"]')?.textContent).toContain(t('Ainda ninguém abriu jogos para esta semana.'));
    expect(root.querySelector('.feed-sidebar a[href="/menu/createEvent"]')).not.toBeNull();
    expect(hub?.querySelector('.week-hub-card[aria-label="As tuas comunidades"]')).toBeNull();
    expect(hub?.querySelector('a[href="/menu/my-sessions"]')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.feed-v3-welcome')).toBeNull();
  }));

  it('keeps normal publications simple, without manual session selection', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();
    const composer = (fixture.nativeElement as HTMLElement).querySelector('.composer')!;
    expect(composer.querySelector('.composer-session-toggle')).toBeNull();
    expect(composer.querySelector('.composer-session-select')).toBeNull();
    expect(composer.querySelector('select')).toBeNull();
    expect(composer.textContent).not.toContain(t('feed.linkPublicSession'));
    expect(composer.querySelector('input[accept="image/jpeg,image/png,image/webp"]')).not.toBeNull();
    expect(composer.querySelector('input[accept="video/mp4,video/webm"]')).not.toBeNull();

    component.postContent = 'Hoje foi dia de treino!';
    feed.createPost.and.returnValue(of({
      type: 'POST', postId: 17, authorUsername: 'jogador', authorDisplayName: 'Jogador',
      authorProfilePicUrl: null, content: 'Hoje foi dia de treino!', imageUrl: null,
      createdAt: new Date().toISOString(), sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    }));
    component.publish();
    expect(feed.createPost).toHaveBeenCalledOnceWith('Hoje foi dia de treino!', undefined, undefined, undefined, undefined);
    expect(component.selectedSessionId).toBeNull();
  }));

  it('clears a contextual session link after a successful post', fakeAsync(() => {
    const posted: FeedItem = {
      type: 'POST', postId: 7, authorUsername: 'miguel',
      authorDisplayName: 'Miguel', authorProfilePicUrl: null,
      content: 'Bora jogar?', imageUrl: null,
      createdAt: new Date().toISOString(), sessionId: 42,
      sport: 'Padel', city: 'Lisboa', gameDate: new Date().toISOString(),
      likeCount: 0, likedByMe: false, commentCount: 0
    };
    feed.createPost.and.returnValue(of(posted));

    fixture.detectChanges();
    tick(351);
    component.postContent = 'Bora jogar?';
    component.selectedSessionId = 42;

    component.publish();
    fixture.detectChanges();

    expect(feed.createPost).toHaveBeenCalledOnceWith('Bora jogar?', undefined, 42, undefined, undefined);
    expect(component.postContent).toBe('');
    expect(component.selectedSessionId).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.composer-session-select')).toBeNull();
  }));

  it('keeps the discovery sidebar available when the feed contains posts', fakeAsync(() => {
    const post: FeedItem = {
      type: 'POST', postId: 1, authorUsername: 'jogador',
      authorDisplayName: 'Jogador', authorProfilePicUrl: null,
      content: 'Bora jogar?', imageUrl: null,
      createdAt: new Date().toISOString(), sessionId: null,
      sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    };
    feed.feed.and.returnValue(of([post]));
    sessions.discover.and.returnValue(of([{
      id: 24, sport: 'Padel', city: 'Lisboa',
      gameDate: new Date(Date.now() + 86_400_000).toISOString(),
      distanceKm: null, participantCount: 2, maxParticipants: 4,
      priceAmount: 0, privateGame: false, status: 'OPEN', audience: 'PUBLIC'
    }]));

    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.feed-layout .feed-main .composer')).not.toBeNull();
    expect(root.querySelector('.feed-main .feed-list .feed-card')).not.toBeNull();
    const aside = root.querySelector('.feed-layout > .feed-sidebar') as HTMLElement;
    expect(aside).not.toBeNull();
    expect(aside.querySelector('.feed-suggested-session')?.getAttribute('href'))
      .toBe('/menu/events/24');
    const sessionCard = aside.querySelector('.feed-session-spotlight') as HTMLElement;
    expect(sessionCard.textContent).toContain('2/4 · ' + t('faltam') + ' 2');
    expect(sessionCard.textContent).toContain('Padel');
    expect((sessionCard.querySelector('.feed-session-capacity-track > span') as HTMLElement)
      .style.width).toBe('50%');
    expect(component.sessionCapacityPercent({
      id: 0, sport: 'Padel', city: 'Lisboa', gameDate: new Date().toISOString(),
      distanceKm: null, participantCount: 10, maxParticipants: 0,
      priceAmount: 0, privateGame: false, status: 'OPEN'
    })).toBe(0);
    expect(aside.querySelector('a[href="/menu/profiles"]')).not.toBeNull();
  }));

  it('shows up to three genuine public profiles and excludes the current player', fakeAsync(() => {
    const candidate = (username: string) => ({
      username, nickname: null, fullName: username, country: 'Portugal',
      location: 'Lisboa', favoriteSports: 'Padel', bio: null,
      skillLevel: null, availability: null, age: null,
      profilePicUrl: null, joinDateDisplay: null
    });
    community.discoverProfiles.and.returnValue(of([
      candidate('miguel'), candidate('jynloteste01'), candidate('JYNLOTESTE02'),
      candidate('ana'), candidate('bruno'), candidate('carla'), candidate('diogo')
    ]));

    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();

    expect(community.discoverProfiles).toHaveBeenCalledTimes(1);
    // QA accounts must never take slots from real player suggestions, even if
    // the discovery API still returns them during a rolling deployment.
    expect(component.suggestedPeople.map(person => person.username))
      .toEqual(['ana', 'bruno', 'carla']);
    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>(
        '.feed-sidebar .feed-suggested-person'
      )
    );
    expect(links.map(link => link.getAttribute('href')))
      .toEqual([
        '/menu/profiles/ana?from=feed',
        '/menu/profiles/bruno?from=feed',
        '/menu/profiles/carla?from=feed'
      ]);
    // Suggestions stay compact: name and @ only (no sport chips).
    expect(links[0].textContent).not.toContain('Padel');
  }));

  it('keeps the people search available if profile discovery fails', fakeAsync(() => {
    community.discoverProfiles.and.returnValue(
      throwError(() => new Error('Profiles unavailable'))
    );
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();

    const aside = fixture.nativeElement.querySelector('.feed-sidebar') as HTMLElement;
    expect(component.suggestedPeople).toEqual([]);
    expect(aside.querySelector('.feed-suggested-person')).toBeNull();
    expect(aside.querySelector('.feed-v3-side-heading a[href="/menu/profiles"]')).not.toBeNull();
    expect(aside.querySelectorAll('a[href="/menu/profiles"]').length).toBe(1);
  }));

  it('keeps discovery links visible when no sessions are suggested', fakeAsync(() => {
    fixture.detectChanges();
    tick(351);
    fixture.detectChanges();

    const aside = fixture.nativeElement.querySelector('.feed-sidebar') as HTMLElement;
    expect(aside).not.toBeNull();
    expect(aside.querySelector('.feed-suggested-session')).toBeNull();
    expect(aside.querySelector('a[href="/menu/events"]')).not.toBeNull();
    expect(aside.querySelector('a[href="/menu/profiles"]')).not.toBeNull();
  }));
});

describe('SocialFeedComponent session sharing fallback', () => {
  let component: SocialFeedComponent;
  let item: FeedItem;

  beforeEach(() => {
    const auth = jasmine.createSpyObj<AuthenticationService>(
      'AuthenticationService', ['isLoggedIn']
    );
    auth.isLoggedIn.and.returnValue(true);
    component = new SocialFeedComponent(
      {} as SocialFeedService, {} as SessionService, auth,
      { snapshot: { queryParamMap: convertToParamMap({}) }, queryParamMap: of(convertToParamMap({})) } as unknown as ActivatedRoute,
      {} as Router, {} as CommunityService
    );
    item = {
      type: 'POST',
      postId: 1,
      authorUsername: 'player',
      authorDisplayName: 'Player',
      authorProfilePicUrl: null,
      content: 'Bora jogar?',
      imageUrl: null,
      createdAt: '2026-10-12T12:00:00Z',
      sessionId: 42,
      sport: 'Padel',
      city: 'Lisboa',
      gameDate: '2026-10-14T18:00:00Z',
      likeCount: 0,
      likedByMe: false,
      commentCount: 0
    };
  });

  function makeNativeSharingUnavailable(): void {
    if (typeof navigator.share === 'function') {
      spyOn(navigator, 'share').and.returnValue(Promise.reject(new Error('Native sharing unavailable')));
    }
  }

  it('shows a manual public link when native sharing and clipboard both fail', async () => {
    makeNativeSharingUnavailable();
    spyOn<any>(component, 'copyShareUrl').and.returnValue(Promise.reject(new Error('Clipboard denied')));

    await component.shareSession(item);

    expect(component.manualShareItem).toBe(item);
    expect(component.manualShareUrl).toBe(new URL('/sessions/42', window.location.origin).href);
    expect(component.shareFeedbackMessage).toBe(t('publicSession.selectLink'));
    expect(component.sharingSessionId).toBeNull();
  });

  it('does not show a manual link after successfully copying the public URL', async () => {
    makeNativeSharingUnavailable();
    const copy = spyOn<any>(component, 'copyShareUrl').and.returnValue(Promise.resolve());

    await component.shareSession(item);

    expect(copy).toHaveBeenCalledWith(new URL('/sessions/42', window.location.origin).href);
    expect(component.shareFeedbackMessage).toBe(t('publicSession.linkCopied'));
    expect(component.manualShareItem).toBeNull();
    expect(component.manualShareUrl).toBe('');
  });

  it('localizes clipboard sharing feedback in English', async () => {
    const previousLanguage = localStorage.getItem('d24-language');
    try {
      localStorage.setItem('d24-language', 'en');
      await preloadEnglishTranslations();
      makeNativeSharingUnavailable();
      spyOn<any>(component, 'copyShareUrl').and.returnValue(Promise.resolve());

      await component.shareSession(item);

      expect(component.shareFeedbackMessage).toBe('Link copied');
    } finally {
      if (previousLanguage === null) {
        localStorage.removeItem('d24-language');
      } else {
        localStorage.setItem('d24-language', previousLanguage);
      }
    }
  });

  it('clears an earlier manual link when sharing another session', async () => {
    makeNativeSharingUnavailable();
    const copy = spyOn<any>(component, 'copyShareUrl')
      .and.returnValue(Promise.reject(new Error('Clipboard denied')));
    await component.shareSession(item);

    const nextItem = { ...item, postId: 2, sessionId: 43 };
    copy.and.returnValue(Promise.resolve());
    await component.shareSession(nextItem);

    expect(component.manualShareItem).toBeNull();
    expect(component.manualShareUrl).toBe('');
    expect(component.shareFeedbackSessionId).toBe(43);
  });

  it('does not share posts without a linked session', async () => {
    const copy = spyOn<any>(component, 'copyShareUrl');
    await component.shareSession({ ...item, sessionId: null });

    expect(copy).not.toHaveBeenCalled();
    expect(component.manualShareUrl).toBe('');
  });
});

describe('SocialFeedComponent new session promotion', () => {
  function openNewSession(overrides: Partial<SessionDetail> = {}, rawId = '42') {
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    Object.defineProperty(auth, 'loggedInPerfilname', { value: 'organizer', configurable: true });
    const feed = jasmine.createSpyObj<SocialFeedService>('SocialFeedService', ['feed', 'createPost']);
    feed.feed.and.returnValue(of([]));
    const sessions = jasmine.createSpyObj<SessionService>('SessionService', ['discover', 'detail', 'mine']);
    sessions.discover.and.returnValue(of([]));
    sessions.mine.and.returnValue(of({ created: [], joined: [], waitlisted: [] }));
    sessions.detail.and.returnValue(of({
      id: 42, sport: 'Padel', city: 'Lisboa',
      gameDate: '2099-10-01T18:00:00Z', status: 'OPEN',
      distanceKm: null, participantCount: 2, maxParticipants: 4, priceAmount: 0,
      privateGame: false, canSharePublicly: true, joined: true,
      waitlisted: false, waitlistPosition: null, creatorUsername: 'organizer',
      address: null, canSeeExactAddress: true, gamePhoto: null, ...overrides
    } as SessionDetail));
    const route = { snapshot: { queryParamMap: convertToParamMap({ shareSession: rawId }) }, queryParamMap: of(convertToParamMap({ shareSession: rawId })) } as unknown as ActivatedRoute;
    const target = new SocialFeedComponent(
      feed, sessions, auth, route,
      {} as Router,
      { discoverProfiles: () => of([]), publicProfile: () => of(null), friends: () => of([]) } as unknown as CommunityService
    );
    target.ngOnInit();
    return { target, sessions, feed };
  }

  it('preselects a public game but never publishes automatically', () => {
    const { target, sessions, feed } = openNewSession();
    expect(sessions.detail).toHaveBeenCalledWith(42);
    expect(target.newSessionForFeed?.id).toBe(42);
    expect(target.postContent).toContain('Padel');
    expect(target.selectedSessionId).toBe(42);
    expect(feed.createPost).not.toHaveBeenCalled();
    target.detachNewSession();
    expect(target.selectedSessionId).toBeNull();
    target.ngOnDestroy();
  });

  it('rejects private, non-owned, or invalid deep links', () => {
    for (const scenario of [
      { privateGame: true, canSharePublicly: false },
      { audience: 'COMMUNITY_ONLY' as const, canSharePublicly: false },
      { creatorUsername: 'stranger' }, { canSharePublicly: false }
    ]) {
      const { target } = openNewSession(scenario);
      expect(target.selectedSessionId).toBeNull();
      target.ngOnDestroy();
    }
    const { target, sessions } = openNewSession({}, '../5');
    expect(sessions.detail).not.toHaveBeenCalled();
    target.ngOnDestroy();
  });
});

describe('SocialFeedComponent post-game entry', () => {
  function openFromSession(overrides: Partial<SessionDetail> = {}, rawId = '42') {
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    Object.defineProperty(auth, 'loggedInPerfilname', { value: 'participant', configurable: true });

    const feed = jasmine.createSpyObj<SocialFeedService>('SocialFeedService', ['feed']);
    feed.feed.and.returnValue(of([]));
    const sessions = jasmine.createSpyObj<SessionService>('SessionService', ['discover', 'detail', 'mine']);
    sessions.discover.and.returnValue(of([]));
    sessions.mine.and.returnValue(of({ created: [], joined: [], waitlisted: [] }));
    sessions.detail.and.returnValue(of({
      id: 42, sport: 'Padel', city: 'Lisboa',
      gameDate: '2026-10-01T18:00:00Z', status: 'COMPLETED',
      distanceKm: null, participantCount: 4, maxParticipants: 4, priceAmount: 0,
      privateGame: false, canSharePublicly: true, joined: true,
      waitlisted: false, waitlistPosition: null, creatorUsername: 'organizer',
      address: null, canSeeExactAddress: false, gamePhoto: null,
      ...overrides
    } as SessionDetail));
    const route = ({
      snapshot: { queryParamMap: convertToParamMap({ momentSession: rawId }) }, queryParamMap: of(convertToParamMap({ momentSession: rawId }))
    } as unknown as ActivatedRoute);
    const target = new SocialFeedComponent(
      feed, sessions, auth, route,
      {} as Router,
      { discoverProfiles: () => of([]), publicProfile: () => of(null),
        friends: () => of([]) } as unknown as CommunityService
    );
    target.ngOnInit();
    return { target, sessions };
  }

  it('prefills a completed public session without publishing a post', () => {
    const { target, sessions } = openFromSession();
    expect(sessions.detail).toHaveBeenCalledWith(42);
    expect(target.selectedSessionId).toBe(42);
    expect(target.postGameSessionId).toBe(42);
    expect(target.postComposerOpen).toBeTrue();
    expect(target.availableSessions.map(session => session.id)).toEqual([42]);
    expect(target.postContent).toBe('');
    target.ngOnDestroy();
  });

  it('does not open a composer for a private or unfinished session', () => {
    for (const changes of [
      { privateGame: true },
      { status: 'OPEN' as SessionDetail['status'] },
      { joined: false, creatorUsername: 'someone-else' },
      { canSharePublicly: false }
    ]) {
      const { target } = openFromSession(changes);
      expect(target.postComposerOpen).toBeFalse();
      expect(target.selectedSessionId).toBeNull();
      target.ngOnDestroy();
    }
  });

  it('shows only the verified session in the post-game draft summary', () => {
    const { target } = openFromSession();
    expect(target.postGameSession).toEqual(jasmine.objectContaining({
      id: 42, sport: 'Padel', city: 'Lisboa', status: 'COMPLETED'
    }));
    target.selectedSessionId = 43;
    expect(target.postGameSession).toBeNull();
    target.ngOnDestroy();
  });

  it('detaches the completed session while preserving the draft and photo', () => {
    const { target } = openFromSession();
    target.postContent = 'O melhor momento foi o último ponto!';
    target.postImagePreview = 'blob:my-photo';
    target.postImageFile = new File(['photo'], 'jogo.jpg', { type: 'image/jpeg' });
    const photo = target.postImageFile;

    target.detachPostGameSession();

    expect(target.selectedSessionId).toBeNull();
    expect(target.postGameSessionId).toBeNull();
    expect(target.postGameSession).toBeNull();
    expect(target.postContent).toBe('O melhor momento foi o último ponto!');
    expect(target.postImagePreview).toBe('blob:my-photo');
    expect(target.postImageFile).toBe(photo);
    target.ngOnDestroy();
  });

  it('does not detach the session during publication or if another is selected', () => {
    const { target } = openFromSession();
    target.posting = true;
    target.detachPostGameSession();
    expect(target.selectedSessionId).toBe(42);
    expect(target.postGameSessionId).toBe(42);

    target.posting = false;
    target.selectedSessionId = 99;
    target.detachPostGameSession();
    expect(target.selectedSessionId).toBe(99);
    expect(target.postGameSessionId).toBe(42);
    target.ngOnDestroy();
  });

  it('starts an editable post-game draft from a suggestion without posting', () => {
    const previousLanguage = localStorage.getItem('d24-language');
    localStorage.setItem('d24-language', 'pt');
    const { target } = openFromSession();
    try {
      target.applyPostGamePrompt('feed.postGamePrompt.bestMoment');
      expect(target.postContent).toBe('O melhor momento foi…');

      target.postContent = 'Que grande partida!';
      target.applyPostGamePrompt('feed.postGamePrompt.nextGame');
      expect(target.postContent).toBe('Que grande partida!\nQuem alinha na próxima? 🏃');

      target.applyPostGamePrompt('feed.postGamePrompt.nextGame');
      expect(target.postContent).toBe('Que grande partida!\nQuem alinha na próxima? 🏃');
    } finally {
      target.ngOnDestroy();
      if (previousLanguage === null) {
        localStorage.removeItem('d24-language');
      } else {
        localStorage.setItem('d24-language', previousLanguage);
      }
    }
  });

  it('uses an English prompt when the user has selected English', async () => {
    const previousLanguage = localStorage.getItem('d24-language');
    localStorage.setItem('d24-language', 'en');
    await preloadEnglishTranslations();
    const { target } = openFromSession();
    try {
      target.applyPostGamePrompt('feed.postGamePrompt.team');
      expect(target.postContent).toBe('Great game, everyone! 👏');
    } finally {
      target.ngOnDestroy();
      if (previousLanguage === null) {
        localStorage.removeItem('d24-language');
      } else {
        localStorage.setItem('d24-language', previousLanguage);
      }
    }
  });

  it('never replaces a draft or inserts prompts outside the active post-game flow', () => {
    const { target } = openFromSession();
    const prompt = 'feed.postGamePrompt.bestMoment';
    target.postContent = 'x'.repeat(999);
    target.applyPostGamePrompt(prompt);
    expect(target.postContent).toBe('x'.repeat(999));

    target.postContent = 'Meu texto';
    target.selectedSessionId = null;
    target.applyPostGamePrompt(prompt);
    expect(target.postContent).toBe('Meu texto');

    target.selectedSessionId = target.postGameSessionId;
    target.posting = true;
    target.applyPostGamePrompt(prompt);
    expect(target.postContent).toBe('Meu texto');

    target.posting = false;
    target.applyPostGamePrompt('feed.postGamePrompt.unknown');
    expect(target.postContent).toBe('Meu texto');
    target.ngOnDestroy();
  });

  it('does not preselect a private or unrelated completed session', () => {
    for (const overrides of [
      { canSharePublicly: false },
      { privateGame: true },
      { joined: false },
      { status: 'CANCELLED' },
      { id: 99 }
    ]) {
      const { target } = openFromSession(overrides);
      expect(target.selectedSessionId).withContext(JSON.stringify(overrides)).toBeNull();
      expect(target.postGameSessionId).toBeNull();
      target.ngOnDestroy();
    }
  });

  it('ignores invalid or noncanonical session IDs without calling the details API', () => {
    for (const raw of ['0', '00042', '42.0', '-1', '1e2', '9007199254740992']) {
      const { target, sessions } = openFromSession({}, raw);
      expect(sessions.detail).withContext(raw).not.toHaveBeenCalled();
      expect(target.postGameSessionId).toBeNull();
      target.ngOnDestroy();
    }
  });
});

describe('SocialFeedComponent empty-feed session suggestions', () => {
  it('suggests only joinable public games, excluding ones already joined or waitlisted', fakeAsync(() => {
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    const feed = jasmine.createSpyObj<SocialFeedService>('SocialFeedService', ['feed']);
    feed.feed.and.returnValue(of([]));
    const sessions = jasmine.createSpyObj<SessionService>('SessionService', ['discover', 'mine', 'detail']);
    const candidate = (id: number, status = 'OPEN', privateGame = false, count = 2,
      audience: 'PUBLIC' | 'COMMUNITY_ONLY' = 'PUBLIC') => ({
      id, status, privateGame, audience, sport: 'Futebol', city: 'Lisboa',
      gameDate: new Date(Date.now() + 86_400_000).toISOString(), distanceKm: null,
      participantCount: count, maxParticipants: 10, priceAmount: 0
    });
    sessions.discover.and.returnValue(of([
      candidate(1), candidate(2, 'CANCELLED'), candidate(3, 'OPEN', true),
      candidate(4, 'OPEN', false, 10), candidate(5, 'OPEN', false, 2, 'COMMUNITY_ONLY'),
      { ...candidate(11), joinedByViewer: true },
      { ...candidate(12), waitlistedByViewer: true },
      candidate(6), candidate(7), candidate(8),
      { ...candidate(9), gameDate: new Date(Date.now() - 86_400_000).toISOString() },
      { ...candidate(10), gameDate: 'invalid-date' },
      { ...candidate(13), gameDate: new Date(Date.now() + 3_600_000).toISOString() },
      { ...candidate(14), gameDate: new Date(Date.now() + 3 * 86_400_000).toISOString() }
    ]));
    sessions.mine.and.returnValue(of({ created: [], joined: [], waitlisted: [] }));
    const route = { snapshot: { queryParamMap: convertToParamMap({}) }, queryParamMap: of(convertToParamMap({})) } as unknown as ActivatedRoute;
    const target = new SocialFeedComponent(
      feed, sessions, auth, route,
      {} as Router,
      { discoverProfiles: () => of([]) } as unknown as CommunityService
    );

    target.ngOnInit();
    tick(351);

    expect(target.suggestedSessions.map(session => session.id)).toEqual([13, 1, 6]);
    expect(sessions.discover).toHaveBeenCalledTimes(1);
    expect(target.items).toEqual([]);
    target.ngOnDestroy();
  }));
});

describe('SocialFeedComponent session association restrictions', () => {
  it('never auto-attaches owned history or discoveries to a normal post', () => {
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    const feed = jasmine.createSpyObj<SocialFeedService>('SocialFeedService', ['feed']);
    feed.feed.and.returnValue(of([]));
    const sessions = jasmine.createSpyObj<SessionService>('SessionService', ['discover', 'detail', 'mine']);
    const historical: SessionSummary = {
      id: 2, sport: 'Futebol', city: 'Parede', gameDate: '2026-10-12T21:00:00Z',
      distanceKm: null, participantCount: 8, maxParticipants: 10, priceAmount: 0,
      privateGame: false, audience: 'PUBLIC', status: 'COMPLETED'
    };
    sessions.mine.and.returnValue(of({ created: [historical], joined: [], waitlisted: [] }));
    sessions.discover.and.returnValue(of([historical]));
    const route = { snapshot: { queryParamMap: convertToParamMap({}) }, queryParamMap: of(convertToParamMap({})) } as unknown as ActivatedRoute;
    const component = new SocialFeedComponent(
      feed, sessions, auth, route,
      {} as Router,
      { discoverProfiles: () => of([]) } as unknown as CommunityService
    );
    component.ngOnInit();
    expect(sessions.mine).toHaveBeenCalledTimes(1);
    expect(sessions.detail).not.toHaveBeenCalled();
    expect(component.selectedSessionId).toBeNull();
    expect(component.availableSessions).toEqual([]);
    expect(component.postGameSession).toBeNull();
    component.ngOnDestroy();
  });
});

describe('SocialFeedComponent attendance activity visibility', () => {
  let component: SocialFeedComponent;
  let feed: jasmine.SpyObj<SocialFeedService>;
  let activity: FeedItem;

  beforeEach(() => {
    const auth = jasmine.createSpyObj<AuthenticationService>(
      'AuthenticationService', ['isLoggedIn']
    );
    auth.isLoggedIn.and.returnValue(true);
    Object.defineProperty(auth, 'loggedInPerfilname', { value: 'player', configurable: true });

    feed = jasmine.createSpyObj<SocialFeedService>(
      'SocialFeedService', ['hideAttendanceActivity', 'ensureAttendancePost', 'likePost', 'comments', 'setLikersHidden', 'likers']
    );
    feed.hideAttendanceActivity.and.returnValue(of(void 0));
    component = new SocialFeedComponent(
      feed, {} as SessionService, auth,
      { snapshot: { queryParamMap: convertToParamMap({}) }, queryParamMap: of(convertToParamMap({})) } as unknown as ActivatedRoute,
      {} as Router, {} as CommunityService
    );
    activity = {
      type: 'SESSION_ATTENDED', postId: null,
      authorUsername: 'player', authorDisplayName: 'Player',
      authorProfilePicUrl: null, content: null, imageUrl: null,
      createdAt: '2026-10-13T12:00:00Z', sessionId: 42,
      sport: 'Padel', city: 'Lisboa', gameDate: '2026-10-12T18:00:00Z',
      likeCount: 0, likedByMe: false, commentCount: 0
    };
  });

  it('creates a stable interaction post on first like and updates its count', () => {
    feed.ensureAttendancePost.and.returnValue(of(91));
    feed.likePost.and.returnValue(of({ likedByMe: true, likeCount: 1 }));

    component.toggleLike(activity);

    expect(feed.ensureAttendancePost).toHaveBeenCalledOnceWith(42, 'player');
    expect(feed.likePost).toHaveBeenCalledOnceWith(91);
    expect(activity.postId).toBe(91);
    expect(activity.likedByMe).toBeTrue();
    expect(activity.likeCount).toBe(1);
  });

  it('loads existing comments after resolving the attendance interaction post', () => {
    feed.ensureAttendancePost.and.returnValue(of(91));
    feed.comments.and.returnValue(of([]));

    component.toggleComments(activity);

    expect(feed.ensureAttendancePost).toHaveBeenCalledOnceWith(42, 'player');
    expect(feed.comments).toHaveBeenCalledOnceWith(91);
    expect(component.openCommentPosts.has(91)).toBeTrue();
  });

  it('keeps the activity unchanged when creating its interaction post fails', () => {
    feed.ensureAttendancePost.and.returnValue(throwError(() => new Error('offline')));

    component.toggleLike(activity);

    expect(activity.postId).toBeNull();
    expect(activity.likeCount).toBe(0);
    expect(feed.likePost).not.toHaveBeenCalled();
  });

  it('shows a natural liked-by sentence and honours hidden identities', () => {
    const post = { ...activity, postId: 91, likeCount: 3, authorUsername: 'friend' };
    component.likerPreview[91] = 'Ana';
    expect(component.likedByText(post)).toBe('Gostado por Ana e outras pessoas');
    post.hideLikers = true;
    expect(component.likedByText(post)).toBe('3 gostos');
    component.showLikers(post);
    expect(feed.likers).not.toHaveBeenCalled();
  });

  it('allows the author to hide and restore the liker list', () => {
    const post = { ...activity, postId: 91, likeCount: 2, hideLikers: false };
    feed.setLikersHidden.and.returnValues(of(true), of(false));
    component.toggleLikersPrivacy(post);
    expect(feed.setLikersHidden).toHaveBeenCalledWith(91, true);
    expect(post.hideLikers).toBeTrue();
    component.toggleLikersPrivacy(post);
    expect(feed.setLikersHidden).toHaveBeenCalledWith(91, false);
    expect(post.hideLikers).toBeFalse();
  });

  it('hides only the current player attendance activity after a successful request', () => {
    const otherAuthor = { ...activity, authorUsername: 'friend' };
    const anotherSession = { ...activity, sessionId: 43 };
    const post: FeedItem = { ...activity, type: 'POST', postId: 7 };
    component.items = [activity, otherAuthor, anotherSession, post];

    component.hideAttendanceActivity(activity);

    expect(feed.hideAttendanceActivity).toHaveBeenCalledOnceWith(42);
    expect(component.items).toEqual([otherAuthor, anotherSession, post]);
    expect(component.hidingAttendanceSessionId).toBeNull();
  });

  it('rejects hiding another player activity or non-attendance feed items', () => {
    component.hideAttendanceActivity({ ...activity, authorUsername: 'friend' });
    component.hideAttendanceActivity({ ...activity, type: 'SESSION_CREATED' });
    component.hideAttendanceActivity({ ...activity, sessionId: null });

    expect(feed.hideAttendanceActivity).not.toHaveBeenCalled();
  });

  it('keeps the activity visible and shows an error when hiding fails', () => {
    feed.hideAttendanceActivity.and.returnValue(
      throwError(() => new Error('offline'))
    );
    component.items = [activity];

    component.hideAttendanceActivity(activity);

    expect(component.items).toEqual([activity]);
    expect(component.actionError).toBe(t('feedback.feed.hideAttendanceError'));
    expect(component.hidingAttendanceSessionId).toBeNull();
  });
});

describe('SocialFeedComponent "Publicar em"', () => {
  function create(timeline: any, teams: any): SocialFeedComponent {
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    const component = new SocialFeedComponent(
      {} as SocialFeedService, {} as SessionService, auth,
      { snapshot: { queryParamMap: convertToParamMap({}) }, queryParamMap: of(convertToParamMap({})) } as unknown as ActivatedRoute,
      {} as Router, {} as CommunityService, null, null, null, null, null, null, null, timeline, teams);
    return component;
  }

  it('publishes text in the chosen community feed, not on the profile', () => {
    const timeline = jasmine.createSpyObj('CommunityTimelineService', ['send', 'sendPostAlbum']);
    timeline.send.and.returnValue(of({}));
    const component = create(timeline, null);
    component.postLocation = 'Lisboa';
    component.selectPostDestination({ kind: 'community', id: 7, name: 'Futsal Amigos' });
    expect(component.postLocation).toBe('');
    component.postContent = 'Jogo quinta às 20h';
    component.publish();
    expect(timeline.send).toHaveBeenCalledWith(7, 'POST', 'Jogo quinta às 20h');
    expect(component.publishedDestination?.id).toBe(7);
    expect(component.postContent).toBe('');
  });

  it('team feed posts with photos go as one album and respect the 4-file limit', () => {
    const teams = jasmine.createSpyObj('SportsTeamsService', ['sendContent', 'uploadContentFiles']);
    teams.uploadContentFiles.and.returnValue(of({}));
    const component = create(null, teams);
    component.selectPostDestination({ kind: 'team', id: 3, name: 'Os Craques' });
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    component.postGallery = [1, 2, 3, 4, 5].map(() => ({ file } as any));
    component.publish();
    expect(teams.uploadContentFiles).not.toHaveBeenCalled();
    expect(component.actionError).toContain('4');
    component.postGallery = [{ file } as any];
    component.publish();
    expect(teams.uploadContentFiles).toHaveBeenCalledWith(3, 'feed', [file], '', null);
  });
});

describe('SocialFeedComponent compose link', () => {
  it('opens the post composer when coming from "Criar → Publicação"', () => {
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    const component = new SocialFeedComponent(
      {} as SocialFeedService, {} as SessionService, auth,
      { snapshot: { queryParamMap: convertToParamMap({ compose: 'post' }) }, queryParamMap: of(convertToParamMap({ compose: 'post' })) } as unknown as ActivatedRoute,
      {} as Router, {} as CommunityService);
    spyOn(component, 'load');
    spyOn<any>(component, 'loadHiddenFeedEntries');
    spyOn(component, 'openPostComposer');
    spyOn<any>(component, 'connectLiveCounters');
    spyOn<any>(component, 'loadSuggestedPeople');
    spyOn<any>(component, 'preparePostGameMoment');
    spyOn<any>(component, 'prepareNewSessionShare');
    spyOn<any>(component, 'loadCompletedSessions');
    try { component.ngOnInit(); } catch { /* other init steps need real services */ }
    expect(component.openPostComposer).toHaveBeenCalled();
  });

  it('opens the live composer when coming from "Criar → Direto"', () => {
    const auth = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', ['isLoggedIn']);
    auth.isLoggedIn.and.returnValue(true);
    const component = new SocialFeedComponent(
      {} as SocialFeedService, {} as SessionService, auth,
      { snapshot: { queryParamMap: convertToParamMap({ compose: 'live' }) }, queryParamMap: of(convertToParamMap({ compose: 'live' })) } as unknown as ActivatedRoute,
      {} as Router, {} as CommunityService);
    spyOn(component, 'load');
    spyOn<any>(component, 'loadHiddenFeedEntries');
    spyOn(component, 'openPostComposer');
    spyOn(component, 'openLiveComposer');
    spyOn<any>(component, 'connectLiveCounters');
    spyOn<any>(component, 'loadSuggestedPeople');
    spyOn<any>(component, 'preparePostGameMoment');
    spyOn<any>(component, 'prepareNewSessionShare');
    spyOn<any>(component, 'loadCompletedSessions');
    try { component.ngOnInit(); } catch { /* other init steps need real services */ }
    expect(component.openLiveComposer).toHaveBeenCalled();
    expect(component.openPostComposer).not.toHaveBeenCalled();
  });

});
