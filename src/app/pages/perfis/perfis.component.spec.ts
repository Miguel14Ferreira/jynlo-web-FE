import { PlayerStreakComponent } from '../../shared/player-streak/player-streak.component';
import { PlayerStatsComponent } from '../../shared/player-highlights/player-stats.component';
import { ProfileMessageActionComponent } from '../../shared/message-requests/profile-message-action.component';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Component as StubComponent, EventEmitter as StubEmitter, Output as StubOutput } from '@angular/core';

@StubComponent({ selector: 'app-people-suggestions', standalone: true, template: '<p class="people-suggestions-stub"></p>' })
class PeopleSuggestionsStubComponent { @StubOutput() searchRequest = new StubEmitter<void>(); }
import { of, Subject, BehaviorSubject, throwError } from 'rxjs';

import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { PerfisComponent } from './perfis.component';
import { appTranslate as t } from '../../i18n/i18n.service';
import { CommunityService } from '../../services/community.service';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { SportsTeamsService } from '../../services/sports-teams.service';
import { SessionService } from '../../services/session.service';
import { SocialGraphService } from '../../services/social-graph.service';
import { ReliabilityService } from '../../services/reliability.service';
import { SocialFeedService } from '../../services/social-feed.service';
import { SocialStoriesService } from '../../services/social-stories.service';
import { ProfilePrivacyService } from '../../services/profile-privacy.service';
import { ProfilePostViewerComponent } from './profile-post-viewer.component';
import { ProfileStoryViewerComponent } from './profile-story-viewer.component';
import { ProfileHighlightsComponent } from './profile-highlights.component';
import { FeedItem } from '../model/feed-item';
import { TEST_IMPORTS, TEST_PROVIDERS } from '../../testing/test-providers';
import { VenueSportsBadgesComponent } from '../../shared/venue-sports-badges/venue-sports-badges.component';
import { ProtectedMediaDirective } from '../../shared/protected-media.directive';

describe('PerfisComponent', () => {
  let component: PerfisComponent;
  let fixture: ComponentFixture<PerfisComponent>;
  let service: jasmine.SpyObj<CommunityService>;
  let socialGraphService: jasmine.SpyObj<SocialGraphService>;
  let socialFeed: jasmine.SpyObj<SocialFeedService>;
  let stories: jasmine.SpyObj<SocialStoriesService>;
  let privacy: jasmine.SpyObj<ProfilePrivacyService>;
  let groups: jasmine.SpyObj<CommunityGroupsService>;
  let sportsTeams: jasmine.SpyObj<SportsTeamsService>;
  let sessions: jasmine.SpyObj<SessionService>;

  const profile = {
    username: 'ana',
    fullName: 'Ana Silva',
    nickname: null,
    country: 'Portugal',
    location: 'Lisboa',
    favoriteSports: 'Padel',
    bio: null,
    skillLevel: 'INTERMEDIATE',
    availability: null,
    age: 37,
    profilePicUrl: null,
    joinDateDisplay: '2026-09-01'
  };

  let routeParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    routeParams = new BehaviorSubject(convertToParamMap({}));
    service = jasmine.createSpyObj<CommunityService>(
      'CommunityService',
      ['searchProfiles', 'findProfiles', 'sendFriendRequest', 'reportUser', 'userBlockStatus', 'blockUser', 'unblockUser', 'discoverProfiles', 'friends', 'publicProfile', 'publicAffiliations', 'publicIndividualTitles', 'publicCompletedParticipations', 'friendshipStatus']
    );
    service.searchProfiles.and.returnValue(of([profile]));
    service.findProfiles.and.returnValue(of([profile]));
    service.discoverProfiles.and.returnValue(of([profile]));
    service.friends.and.returnValue(of([]));
    service.friendshipStatus.and.returnValue(of({ friends: false, pendingRequest: false }));
    service.publicProfile.and.returnValue(of(profile));
    service.publicAffiliations.and.returnValue(of({ teams: [], communities: [] }));
    service.publicIndividualTitles.and.returnValue(of([]));
    service.publicCompletedParticipations.and.returnValue(of([]));
    service.sendFriendRequest.and.returnValue(of({}));
    service.reportUser.and.returnValue(of(void 0));
    service.userBlockStatus.and.returnValue(of({ blocked: false }));
    service.blockUser.and.returnValue(of({ blocked: true }));
    service.unblockUser.and.returnValue(of({ blocked: false }));

    socialGraphService = jasmine.createSpyObj<SocialGraphService>(
      'SocialGraphService',
      ['status', 'follow', 'unfollow', 'followers', 'following']
    );
    socialGraphService.status.and.returnValue(of({
      followedByMe: false,
      followsMe: false,
      followers: 3,
      following: 5
    }));
    socialGraphService.follow.and.returnValue(of({
      followedByMe: true,
      followsMe: false,
      followers: 4,
      following: 5
    }));
    socialGraphService.unfollow.and.returnValue(of({
      followedByMe: false,
      followsMe: false,
      followers: 3,
      following: 5
    }));
    socialGraphService.followers.and.returnValue(of([]));
    socialGraphService.following.and.returnValue(of([]));

    socialFeed = jasmine.createSpyObj<SocialFeedService>('SocialFeedService', ['profilePosts', 'comments', 'addComment', 'editComment', 'likePost', 'unlikePost', 'likeComment', 'unlikeComment', 'reportComment']);
    socialFeed.profilePosts.and.returnValue(of([]));
    socialFeed.comments.and.returnValue(of([]));
    stories = jasmine.createSpyObj<SocialStoriesService>('SocialStoriesService',['profile']);
    stories.profile.and.returnValue(of([]));
    privacy = jasmine.createSpyObj<ProfilePrivacyService>('ProfilePrivacyService',
      ['status','mine','setPrivate','requests','decide','request','cancel']);
    privacy.status.and.returnValue(of({privateProfile:false,canViewContent:true,
      privateModeAvailable:false}));
    privacy.requests.and.returnValue(of([]));

    groups = jasmine.createSpyObj<CommunityGroupsService>('CommunityGroupsService', ['mine','invite']);
    sportsTeams = jasmine.createSpyObj<SportsTeamsService>('SportsTeamsService', ['joined']);
    sessions = jasmine.createSpyObj<SessionService>('SessionService', ['mine','invitePlayer']);
    groups.mine.and.returnValue(of([]));
    sportsTeams.joined.and.returnValue(of([]));
    groups.invite.and.returnValue(of({} as any));
    sessions.mine.and.returnValue(of({created:[],joined:[],waitlisted:[]}));
    sessions.invitePlayer.and.returnValue(of({id:1}));

    await TestBed.configureTestingModule({
      declarations: [PerfisComponent],
      imports: [SportNamePipe, ...TEST_IMPORTS, VenueSportsBadgesComponent, ProtectedMediaDirective, ProfilePostViewerComponent, ProfileStoryViewerComponent, ProfileHighlightsComponent, ProfileMessageActionComponent, PlayerStatsComponent, PeopleSuggestionsStubComponent, PlayerStreakComponent],
      providers: [
        ...TEST_PROVIDERS,
        { provide: CommunityService, useValue: service },
        { provide: SocialGraphService, useValue: socialGraphService },
        { provide: SocialFeedService, useValue: socialFeed },
        { provide: SocialStoriesService, useValue: stories },
        { provide: ProfilePrivacyService, useValue: privacy },
        { provide: CommunityGroupsService, useValue: groups },
        { provide: SportsTeamsService, useValue: sportsTeams },
        { provide: SessionService, useValue: sessions },
        { provide: ActivatedRoute, useValue: { paramMap: routeParams, snapshot: { params: {}, queryParams: {}, paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({}) } } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(PerfisComponent);
    component = fixture.componentInstance;
    // Most specs exercise the search form; the default "Sugestões para ti" tab has its own spec.
    component.peopleTab = 'search';
    fixture.detectChanges();
  });

  it('opens on "Sugestões para ti" and switches to the search form', () => {
    const fresh = TestBed.createComponent(PerfisComponent);
    fresh.detectChanges();
    const el = fresh.nativeElement as HTMLElement;
    expect(fresh.componentInstance.peopleTab).toBe('suggestions');
    expect(el.querySelector('.people-suggestions-stub')).not.toBeNull();
    expect(el.querySelector('form.partner-search')).toBeNull();
    (el.querySelectorAll('.people-tabs button')[1] as HTMLButtonElement).click();
    fresh.detectChanges();
    expect(el.querySelector('form.partner-search')).not.toBeNull();
    fresh.destroy();
  });

  it('explains why a public profile cannot yet be made private', () => {
    component.currentUsername='ana';
    component.profilePage=true;
    (component as any).loadProfile('ana');
    fixture.detectChanges();
    const section=(fixture.nativeElement as HTMLElement)
      .querySelector('.profile-privacy-settings') as HTMLElement;
    expect(section).toBeTruthy();
    expect(section.textContent).toContain('Público');
    expect(section.textContent).toContain('fotografias e vídeos');
    const action=section.querySelector('.profile-privacy-action') as HTMLButtonElement;
    expect(action.disabled).toBeTrue();
    expect(action.textContent).toContain('a preparar proteção');
    expect(privacy.setPrivate).not.toHaveBeenCalled();
  });

  it('allows the owner to enable private mode when the backend reports safe availability', () => {
    privacy.status.and.returnValue(of({
      privateProfile:false,canViewContent:true,privateModeAvailable:true
    }));
    privacy.setPrivate.and.returnValue(of({
      privateProfile:true,canViewContent:true,privateModeAvailable:true
    }));
    component.currentUsername='ana';
    component.profilePage=true;
    (component as any).loadProfile('ana');
    fixture.detectChanges();
    const action=(fixture.nativeElement as HTMLElement)
      .querySelector('.profile-privacy-action') as HTMLButtonElement;
    expect(action.disabled).toBeFalse();
    action.click();
    fixture.detectChanges();
    expect(privacy.setPrivate).toHaveBeenCalledOnceWith(true);
    expect(component.privacyStatus?.privateProfile).toBeTrue();
    expect(action.textContent).toContain('Tornar público');
  });

  it('the own profile points to «Convites e pedidos» for follow requests', fakeAsync(() => {
    const route=TestBed.inject(ActivatedRoute) as any;
    route.snapshot.fragment='follow-requests';
    privacy.status.and.returnValue(of({privateProfile:true,canViewContent:true,privateModeAvailable:true}));
    privacy.requests.and.returnValue(of([{id:5,requesterUsername:'Vasco Coração',createdAt:'2026-12-16T09:55:00Z'} as any]));
    const scroll=spyOn(HTMLElement.prototype,'scrollIntoView');
    component.currentUsername='ana';
    component.profilePage=true;
    (component as any).loadProfile('ana');
    fixture.detectChanges();
    tick();
    const heading=(fixture.nativeElement as HTMLElement).querySelector('#follow-requests');
    expect(heading).not.toBeNull();
    expect(scroll).toHaveBeenCalled();
    expect(scroll.calls.mostRecent().object).toBe(heading as HTMLElement);
    route.snapshot.fragment=undefined;
  }));

  it('does not reveal private profile posts or stories to a non-follower', () => {
    privacy.status.and.returnValue(of({
      privateProfile:true,canViewContent:false,privateModeAvailable:false
    }));
    component.profilePage=true;
    (component as any).loadProfile('ana');
    fixture.detectChanges();
    expect(component.privacyStatus?.canViewContent).toBeFalse();
    expect(fixture.nativeElement.querySelector('.profile-private-notice')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-publications')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-profile-story-viewer')).toBeNull();
  });

  it('shows a circular story ring and opens public stories from the profile avatar', () => {
    const now=new Date().toISOString();
    const story={
      id:101,authorUsername:'ana',displayName:'Ana',avatarUrl:null,
      communityId:null,communityName:null,communityPhotoUrl:null,
      caption:'Treino!',mediaUrl:'/media/stories/test.jpg',video:false,
      createdAt:now,expiresAt:new Date(Date.now()+3600000).toISOString(),canDelete:false
    };
    stories.profile.and.returnValue(of([story]));
    component.profilePage = true;
    (component as any).loadProfile('ana');
    fixture.detectChanges();
    const avatar=fixture.nativeElement.querySelector('.profile-story-avatar--active') as HTMLButtonElement;
    expect(avatar).not.toBeNull();
    avatar.click();
    fixture.detectChanges();
    expect(component.profileStoryViewerOpen).toBeTrue();
    expect(fixture.nativeElement.querySelector('app-profile-story-viewer')).not.toBeNull();
    component.closeProfileStories();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-profile-story-viewer')).toBeNull();
  });

  it('opens a profile video in the modal instead of embedding controls in its thumbnail', () => {
    component.profilePage=true;
    (component as any).loadProfile('ana');
    component.profilePosts=[{
      type:'POST',postId:771,authorUsername:'ana',authorDisplayName:'Ana',
      authorProfilePicUrl:null,content:'Treino',imageUrl:null,videoUrl:'/media/posts/game.mp4',
      createdAt:new Date().toISOString(),sessionId:null,sport:null,city:null,
      gameDate:null,likeCount:0,likedByMe:false,commentCount:0
    }];
    fixture.detectChanges();
    const card=fixture.nativeElement.querySelector('.profile-publication-open') as HTMLButtonElement;
    const video=card?.querySelector('video') as HTMLVideoElement;
    expect(video).not.toBeNull();
    expect(video.controls).toBeFalse();
    card.click();fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-profile-post-viewer video')).not.toBeNull();
  });

  it('allows editing my own comment from the expanded publication viewer', () => {
    component.profilePage=true;
    component.currentUsername='ana';
    (component as any).loadProfile('ana');
    const post={
      type:'POST',postId:502,authorUsername:'ana',authorDisplayName:'Ana',
      authorProfilePicUrl:null,content:'Treino',imageUrl:'/media/posts/photo.jpg',
      createdAt:new Date().toISOString(),sessionId:null,sport:null,city:null,gameDate:null,
      likeCount:1,likedByMe:false,commentCount:1
    } as FeedItem;
    socialFeed.comments.and.returnValue(of([{
      id:77,postId:502,authorUsername:'ana',authorDisplayName:'Ana',
      authorProfilePicUrl:null,content:'Antigo',createdAt:new Date().toISOString(),
      likedByMe:false,likeCount:0
    }]));
    socialFeed.editComment.and.returnValue(of({
      id:77,postId:502,authorUsername:'ana',authorDisplayName:'Ana',
      authorProfilePicUrl:null,content:'Novo',createdAt:new Date().toISOString(),
      editedAt:new Date().toISOString(),likedByMe:false,likeCount:0
    }));
    component.profilePosts=[post];
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.profile-publication-open') as HTMLButtonElement).click();
    fixture.detectChanges();
    const viewer=fixture.debugElement.query(
      de=>de.componentInstance instanceof ProfilePostViewerComponent
    )?.componentInstance as ProfilePostViewerComponent;
    expect(viewer).toBeTruthy();
    viewer.startCommentEdit(viewer.comments[0]);
    viewer.commentEditDraft='Novo';
    viewer.saveCommentEdit(viewer.comments[0]);
    expect(socialFeed.editComment).toHaveBeenCalledOnceWith(502,77,'Novo');
    expect(viewer.comments[0].content).toBe('Novo');
  });

  it('lets me reply to and report comments from the expanded publication viewer', () => {
    component.profilePage=true;
    component.currentUsername='ana';
    (component as any).loadProfile('ana');
    const post={
      type:'POST',postId:503,authorUsername:'ana',authorDisplayName:'Ana',
      authorProfilePicUrl:null,content:'Treino',imageUrl:'/media/posts/photo.jpg',
      createdAt:new Date().toISOString(),sessionId:null,sport:null,city:null,gameDate:null,
      likeCount:0,likedByMe:false,commentCount:2
    } as FeedItem;
    const now=new Date().toISOString();
    socialFeed.comments.and.returnValue(of([
      {id:80,postId:503,authorUsername:'rui',authorDisplayName:'Rui',authorProfilePicUrl:null,content:'Boa!',createdAt:now,likedByMe:false,likeCount:0},
      {id:81,postId:503,authorUsername:'ana',authorDisplayName:'Ana',authorProfilePicUrl:null,content:'Obrigada',createdAt:now,likedByMe:false,likeCount:0,parentId:80,replyToUsername:'rui'}
    ] as any));
    socialFeed.addComment.and.returnValue(of({id:82,postId:503,authorUsername:'ana',authorDisplayName:'Ana',
      authorProfilePicUrl:null,content:'Sim',createdAt:now,likedByMe:false,likeCount:0,parentId:80,replyToUsername:'rui'} as any));
    socialFeed.reportComment.and.returnValue(of(void 0));
    component.profilePosts=[post];
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.profile-publication-open') as HTMLButtonElement).click();
    fixture.detectChanges();
    const root=fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.post-viewer-comment--reply').length).toBe(1);
    expect(root.querySelector('.post-viewer-reply-to')?.textContent).toContain('@rui');
    // Only other people's comments can be reported.
    expect(root.querySelectorAll('[data-test="viewer-comment-report"]').length).toBe(1);
    (root.querySelector('[data-test="viewer-comment-reply"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(root.querySelector('[data-test="viewer-replying"]')?.textContent).toContain('@rui');
    const viewer=fixture.debugElement.query(de=>de.componentInstance instanceof ProfilePostViewerComponent)
      .componentInstance as ProfilePostViewerComponent;
    viewer.draft='Sim';
    viewer.submitComment();
    expect(socialFeed.addComment).toHaveBeenCalledWith(503,'Sim',80);
    expect(viewer.replyTo).toBeNull();
    (viewer as any).appDialog={prompt:()=>Promise.resolve('spam'),confirm:()=>Promise.resolve(true)};
    viewer.reportComment(viewer.comments[0]);
    return Promise.resolve().then(()=>{
      expect(socialFeed.reportComment).toHaveBeenCalledWith(503,80,'spam');
    });
  });

  it('opens a profile publication in a large overlay without navigating away', () => {
    component.profilePage = true;
    (component as any).loadProfile('ana');
    const post={
      type:'POST',postId:301,authorUsername:'ana',authorDisplayName:'Ana',
      authorProfilePicUrl:null,content:'Um grande treino',imageUrl:'/media/posts/photo.jpg',
      createdAt:new Date().toISOString(),sessionId:null,sport:null,city:null,gameDate:null,
      likeCount:2,likedByMe:false,commentCount:0
    } as FeedItem;
    component.profilePosts=[post];
    fixture.detectChanges();
    const thumbnail=fixture.nativeElement.querySelector('.profile-publication-open') as HTMLButtonElement;
    expect(thumbnail).not.toBeNull();
    thumbnail.click();
    fixture.detectChanges();
    expect(component.expandedPost?.postId).toBe(301);
    expect(fixture.nativeElement.querySelector('app-profile-post-viewer')).not.toBeNull();
    component.closeExpandedPost();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-profile-post-viewer')).toBeNull();
  });

  it('keeps the player-search title and actions without repeating the navbar brand', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.page-header .eyebrow')).toBeNull();
    expect(root.querySelector('.page-header h1')).not.toBeNull();
    expect(root.querySelector('.partner-search')).not.toBeNull();
    expect(root.querySelector('a[href="/menu/friendList"]')).not.toBeNull();
  });

  it('preserves successful player results and their profile links if a later search fails', () => {
    component.sportFilter = 'Padel';
    component.locationFilter = 'Lisboa';
    component.search();
    fixture.detectChanges();

    const originalHref = '/menu/profiles/ana?from=people&sport=Padel&city=Lisboa';
    expect(fixture.nativeElement.querySelector('a.profile-card').getAttribute('href')).toBe(originalHref);

    const pending = new Subject<typeof profile[]>();
    service.findProfiles.and.returnValue(pending);
    component.sportFilter = 'Ténis';
    component.locationFilter = 'Sintra';
    component.search();
    pending.error({ error: {} });
    fixture.detectChanges();

    expect(component.profiles).toEqual([profile]);
    expect(component.searched).toBeTrue();
    expect(component.errorMessage).toBeTruthy();
    expect(component.peopleProfileParams.sport).toBe('Padel');
    expect(fixture.nativeElement.querySelector('a.profile-card').getAttribute('href')).toBe(originalHref);
  });

  it('keeps an initial failed search empty and shows its error', () => {
    service.findProfiles.and.returnValue(new Subject<typeof profile[]>());
    component.sportFilter = 'Padel';
    component.search();
    // A failed first request must not pretend there was a successful result.
    component.clearSearch();
    const failing = new Subject<typeof profile[]>();
    service.findProfiles.and.returnValue(failing);
    component.sportFilter = 'Padel';
    component.search();
    failing.error({ error: {} });
    fixture.detectChanges();
    expect(component.profiles).toEqual([]);
    expect(component.searched).toBeTrue();
    expect(component.errorMessage).toBeTruthy();
  });

  it('keeps the applied filters on profile links when the form is edited without searching', () => {
    component.searchTerm = 'Ana';
    component.sportFilter = 'Padel';
    component.locationFilter = 'Lisboa';
    component.minAge = 20;
    component.maxAge = 40;
    component.levelFilter = 'BEGINNER';
    component.search();
    fixture.detectChanges();

    const link = (): HTMLAnchorElement => fixture.nativeElement.querySelector('a.profile-card');
    const originalHref = '/menu/profiles/ana?from=people&player=Ana&sport=Padel&city=Lisboa&minAge=20&maxAge=40&level=BEGINNER';
    expect(link().getAttribute('href')).toBe(originalHref);

    component.searchTerm = 'Rui';
    component.sportFilter = 'Ténis';
    component.locationFilter = 'Sintra';
    component.minAge = 30;
    component.maxAge = 50;
    component.levelFilter = 'ADVANCED';
    fixture.detectChanges();

    expect(link().getAttribute('href')).toBe(originalHref);
  });

  it('keeps previous result filters during a pending search and captures the submitted values on success', () => {
    component.sportFilter = 'Padel';
    component.locationFilter = 'Lisboa';
    component.search();
    fixture.detectChanges();

    const link = (): HTMLAnchorElement => fixture.nativeElement.querySelector('a.profile-card');
    expect(link().getAttribute('href')).toBe('/menu/profiles/ana?from=people&sport=Padel&city=Lisboa');

    const pending = new Subject<typeof profile[]>();
    service.findProfiles.and.returnValue(pending);
    component.sportFilter = 'Ténis';
    component.search();
    component.locationFilter = 'Sintra';
    fixture.detectChanges();

    expect(link().getAttribute('href')).toBe('/menu/profiles/ana?from=people&sport=Padel&city=Lisboa');

    pending.next([profile]);
    pending.complete();
    fixture.detectChanges();

    expect(link().getAttribute('href')).toBe('/menu/profiles/ana?from=people&sport=T%C3%A9nis&city=Lisboa');
  });

  it('resets applied filters after clearing the player search', () => {
    component.sportFilter = 'Padel';
    component.search();
    fixture.detectChanges();
    expect(component.peopleProfileParams.sport).toBe('Padel');

    component.clearSearch();
    fixture.detectChanges();
    expect(component.peopleProfileParams.sport).toBeNull();
    expect(fixture.nativeElement.querySelector('a.profile-card')).toBeNull();

    component.locationFilter = 'Sintra';
    component.search();
    fixture.detectChanges();
    expect(component.peopleProfileParams.sport).toBeNull();
    expect(component.peopleProfileParams.city).toBe('Sintra');
  });

  it('carries all active advanced-search filters into a player profile', () => {
    component.searchTerm = 'Ana';
    component.sportFilter = 'Ténis';
    component.locationFilter = 'Sintra';
    component.minAge = 25;
    component.maxAge = 40;
    component.levelFilter = 'INTERMEDIATE';
    component.search();
    fixture.detectChanges();

    const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector('a.profile-card');
    expect(link?.getAttribute('href'))
      .toBe('/menu/profiles/ana?from=people&player=Ana&sport=T%C3%A9nis&city=Sintra&minAge=25&maxAge=40&level=INTERMEDIATE');
  });

  it('returns from a player profile to the advanced search with its filters', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({
        from: 'people', player: 'Ana', sport: 'Ténis', city: 'Sintra',
        minAge: '25', maxAge: '40', level: 'INTERMEDIATE'
      })
    });
    try {
      routeParams.next(convertToParamMap({ username: 'ana' }));
      fixture.detectChanges();

      const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector('a.back-to-search');
      expect(link?.textContent).toContain(t('community.backToSearch'));
      expect(link?.getAttribute('href'))
        .toBe('/menu/profiles?from=people&player=Ana&sport=T%C3%A9nis&city=Sintra&minAge=25&maxAge=40&level=INTERMEDIATE');
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('restores and reruns advanced people search after returning from a profile', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({
        from: 'people', player: 'Ana', sport: 'Ténis', city: 'Sintra',
        minAge: '25', maxAge: '40', level: 'INTERMEDIATE'
      })
    });
    try {
      const page = TestBed.createComponent(PerfisComponent);
      page.detectChanges();

      expect(page.componentInstance.searchTerm).toBe('Ana');
      expect(page.componentInstance.sportFilter).toBe('Ténis');
      expect(page.componentInstance.locationFilter).toBe('Sintra');
      expect(page.componentInstance.minAge).toBe(25);
      expect(page.componentInstance.maxAge).toBe(40);
      expect(page.componentInstance.levelFilter).toBe('INTERMEDIATE');
      expect(service.findProfiles).toHaveBeenCalledWith({
        name: 'Ana', sport: 'Ténis', location: 'Sintra',
        minAge: 25, maxAge: 40, skillLevel: 'INTERMEDIATE'
      });
      expect(page.componentInstance.searched).toBeTrue();
      page.destroy();
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('preserves original Discover filters separately when advanced search filters change', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({ from: 'discover', sport: 'Padel', city: 'Lisboa', player: '' })
    });
    try {
      component.sportFilter = 'Ténis';
      component.locationFilter = 'Sintra';
      component.search();
      fixture.detectChanges();

      const profileLink: HTMLAnchorElement = fixture.nativeElement.querySelector('a.profile-card');
      expect(profileLink.getAttribute('href')).toBe(
        '/menu/profiles/ana?from=people&sport=T%C3%A9nis&city=Sintra&via=discover&discoverSport=Padel&discoverCity=Lisboa&discoverPlayer='
      );
      expect(component.discoverReturnParams).toEqual({
        sport: 'Padel', city: 'Lisboa', player: ''
      });
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('returns through advanced search to the original Discover filters, not the edited search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({
        from: 'people', sport: 'Ténis', city: 'Sintra', via: 'discover',
        discoverSport: 'Padel', discoverCity: 'Lisboa', discoverPlayer: 'Ana'
      })
    });
    try {
      routeParams.next(convertToParamMap({ username: 'ana' }));
      fixture.detectChanges();

      const profileBack: HTMLAnchorElement = fixture.nativeElement.querySelector('a.back-to-search');
      expect(profileBack.getAttribute('href')).toBe(
        '/menu/profiles?from=people&sport=T%C3%A9nis&city=Sintra&via=discover&discoverSport=Padel&discoverCity=Lisboa&discoverPlayer=Ana'
      );

      routeParams.next(convertToParamMap({}));
      const advanced = TestBed.createComponent(PerfisComponent);
      advanced.detectChanges();
      expect(advanced.componentInstance.sportFilter).toBe('Ténis');
      expect(advanced.componentInstance.locationFilter).toBe('Sintra');
      expect(service.findProfiles).toHaveBeenCalledWith({
        name: undefined, sport: 'Ténis', location: 'Sintra',
        minAge: undefined, maxAge: undefined, skillLevel: undefined
      });
      const discoverBack: HTMLAnchorElement = advanced.nativeElement.querySelector('.discover-return-link');
      expect(discoverBack.getAttribute('href'))
        .toBe('/menu/discover?sport=Padel&city=Lisboa&player=Ana');
      advanced.destroy();
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('keeps cleared Discover filters cleared after editing the advanced search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true, value: convertToParamMap({ from: 'discover' })
    });
    try {
      component.sportFilter = 'Ténis';
      component.search();
      fixture.detectChanges();

      const profileLink: HTMLAnchorElement = fixture.nativeElement.querySelector('a.profile-card');
      expect(profileLink.getAttribute('href'))
        .toBe('/menu/profiles/ana?from=people&sport=T%C3%A9nis&via=discover&discoverSport=&discoverCity=&discoverPlayer=');
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('retains a route back to Discover after a profile round trip', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({ from: 'discover', sport: 'Padel', city: 'Lisboa' })
    });
    try {
      component.sportFilter = 'Padel';
      component.locationFilter = 'Lisboa';
      component.search();
      fixture.detectChanges();
      const profileLink: HTMLAnchorElement | null = fixture.nativeElement.querySelector('a.profile-card');
      expect(profileLink?.getAttribute('href'))
        .toBe('/menu/profiles/ana?from=people&sport=Padel&city=Lisboa&via=discover&discoverSport=Padel&discoverCity=Lisboa&discoverPlayer=');

      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true,
        value: convertToParamMap({ from: 'people', sport: 'Padel', city: 'Lisboa', via: 'discover' })
      });
      const page = TestBed.createComponent(PerfisComponent);
      page.detectChanges();
      const back: HTMLAnchorElement | null = page.nativeElement.querySelector('.discover-return-link');
      expect(back?.getAttribute('href')).toBe('/menu/discover?sport=Padel&city=Lisboa&player=');
      page.destroy();
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('ignores invalid query filter values when returning to advanced people search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({
        from: 'people', sport: 'Padel', minAge: '-2', maxAge: '9999', level: 'UNKNOWN'
      })
    });
    try {
      const page = TestBed.createComponent(PerfisComponent);
      page.detectChanges();
      expect(page.componentInstance.minAge).toBeNull();
      expect(page.componentInstance.maxAge).toBeNull();
      expect(page.componentInstance.levelFilter).toBe('');
      expect(service.findProfiles).toHaveBeenCalledWith({
        name: undefined, sport: 'Padel', location: undefined,
        minAge: undefined, maxAge: undefined, skillLevel: undefined
      });
      page.destroy();
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('shows a return to Discover preserving the filters of the advanced search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({ from: 'discover', sport: 'Ténis', city: 'Sintra' })
    });
    try {
      fixture.detectChanges();
      const back: HTMLAnchorElement | null = fixture.nativeElement.querySelector('.discover-return-link');
      expect(back).not.toBeNull();
      expect(back?.textContent).toContain(t('discover.backFromProfile'));
      expect(back?.getAttribute('href')).toBe('/menu/discover?sport=T%C3%A9nis&city=Sintra&player=');
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('preserves an applied name when returning from the advanced player search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({ from: 'discover', player: 'Ana' })
    });
    try {
      fixture.detectChanges();
      const back: HTMLAnchorElement | null = fixture.nativeElement.querySelector('.discover-return-link');
      expect(back?.getAttribute('href')).toBe('/menu/discover?sport=&city=&player=Ana');
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('keeps cleared Discover filters cleared on return from advanced search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previous = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true,
      value: convertToParamMap({ from: 'discover' })
    });
    try {
      fixture.detectChanges();
      const back: HTMLAnchorElement | null = fixture.nativeElement.querySelector('.discover-return-link');
      expect(back?.getAttribute('href')).toBe('/menu/discover?sport=&city=&player=');
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: previous
      });
    }
  });

  it('does not show a Discover return on an unrelated player search', () => {
    expect(fixture.nativeElement.querySelector('.discover-return-link')).toBeNull();
  });

  it('applies Discover sport and locality to the advanced people search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const oldQuery = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true, value: convertToParamMap({ from: 'discover', sport: 'Ténis', city: 'Sintra' })
    });
    try {
      const page = TestBed.createComponent(PerfisComponent);
      page.detectChanges();

      expect(page.componentInstance.sportFilter).toBe('Ténis');
      expect(page.componentInstance.locationFilter).toBe('Sintra');
      expect(page.componentInstance.searched).toBeTrue();
      expect(service.findProfiles).toHaveBeenCalledWith({
        name: undefined, sport: 'Ténis', location: 'Sintra',
        minAge: undefined, maxAge: undefined, skillLevel: undefined
      });
      page.destroy();
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: oldQuery
      });
    }
  });

  it('applies only the name filter from a Discover name search', () => {
    const route = TestBed.inject(ActivatedRoute);
    const oldQuery = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true, value: convertToParamMap({
        from: 'discover', player: '  Ana  ', sport: 'Padel', city: 'Lisboa'
      })
    });
    try {
      const page = TestBed.createComponent(PerfisComponent);
      page.detectChanges();

      expect(page.componentInstance.searchTerm).toBe('Ana');
      expect(page.componentInstance.sportFilter).toBe('');
      expect(page.componentInstance.locationFilter).toBe('');
      expect(service.findProfiles).toHaveBeenCalledWith({
        name: 'Ana', sport: undefined, location: undefined,
        minAge: undefined, maxAge: undefined, skillLevel: undefined
      });
      page.destroy();
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: oldQuery
      });
    }
  });

  it('keeps the advanced people search idle when Discover passed no filters', () => {
    const route = TestBed.inject(ActivatedRoute);
    const oldQuery = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      configurable: true, value: convertToParamMap({ from: 'discover' })
    });
    try {
      const page = TestBed.createComponent(PerfisComponent);
      page.detectChanges();

      expect(page.componentInstance.searched).toBeFalse();
      expect(page.componentInstance.profiles).toEqual([]);
      expect(service.findProfiles).not.toHaveBeenCalled();
      page.destroy();
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        configurable: true, value: oldQuery
      });
    }
  });

  it('should start without requesting or showing discoverable profiles', () => {
    expect(service.discoverProfiles).not.toHaveBeenCalled();
    expect(service.findProfiles).not.toHaveBeenCalled();
    expect(service.publicProfile).not.toHaveBeenCalled();
    expect(component.profiles).toEqual([]);
    expect(component.searched).toBeFalse();
  });

  it('should clear results without loading discovery again', () => {
    component.profiles = [profile];
    component.searched = true;
    component.searchTerm = 'ana';
    component.clearSearch();
    expect(component.profiles).toEqual([]);
    expect(component.searched).toBeFalse();
    expect(service.discoverProfiles).not.toHaveBeenCalled();
  });

  it('should cancel a pending search when results are cleared', () => {
    const pending = new Subject<typeof profile[]>();
    service.findProfiles.and.returnValue(pending);
    component.searchTerm = 'ana';
    component.search();
    component.clearSearch();
    pending.next([profile]);
    pending.complete();
    expect(component.profiles).toEqual([]);
    expect(component.loading).toBeFalse();
    expect(component.searched).toBeFalse();
  });

  it('returns to Discover after opening a player from Discover', () => {
    const activatedRoute = TestBed.inject(ActivatedRoute);
    Object.defineProperty(activatedRoute.snapshot, 'queryParamMap', {
      value: convertToParamMap({ from: 'discover' }),
      configurable: true
    });
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    expect(component.backToDiscover).toBeTrue();
    expect(component.selectedProfile?.username).toBe('ana');
    const back = fixture.nativeElement.querySelector('a.back-to-search') as HTMLAnchorElement;
    expect(back.getAttribute('href')).toBe('/menu/discover');
    expect(back.textContent).toContain(t('discover.backFromProfile'));
    expect(socialGraphService.status).toHaveBeenCalledWith('ana');
  });

  it('returns to Discover with its original sport, locality and name filters', () => {
    const route = TestBed.inject(ActivatedRoute);
    const previousParams = route.snapshot.queryParamMap;
    Object.defineProperty(route.snapshot, 'queryParamMap', {
      value: convertToParamMap({
        from: 'discover', sport: 'Ténis', city: 'Sintra', player: 'Ana'
      }),
      configurable: true
    });
    try {
      routeParams.next(convertToParamMap({ username: 'ana' }));
      fixture.detectChanges();

      expect(component.backToDiscover).toBeTrue();
      const back: HTMLAnchorElement = fixture.nativeElement.querySelector('a.back-to-search');
      expect(back.getAttribute('href'))
        .toBe('/menu/discover?sport=T%C3%A9nis&city=Sintra&player=Ana');
    } finally {
      Object.defineProperty(route.snapshot, 'queryParamMap', {
        value: previousParams, configurable: true
      });
    }
  });

  it('returns to the feed when a profile was opened from a feed link', () => {
    const activatedRoute = TestBed.inject(ActivatedRoute);
    Object.defineProperty(activatedRoute.snapshot, 'queryParamMap', {
      value: convertToParamMap({ from: 'feed' }),
      configurable: true
    });
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    expect(component.backToFeed).toBeTrue();
    const back = fixture.nativeElement.querySelector('a.back-to-search') as HTMLAnchorElement;
    expect(back).toBeTruthy();
    expect(back.getAttribute('href')).toBe('/menu/feed');
    expect(back.textContent).toContain(t('feed.backToFeed'));
  });

  it('should load a profile from its dedicated URL without searching', () => {
    routeParams.next(convertToParamMap({ username: 'ana' }));
    expect(service.publicProfile).toHaveBeenCalledWith('ana');
    expect(component.profilePage).toBeTrue();
    expect(component.selectedProfile?.username).toBe('ana');
    expect(service.findProfiles).not.toHaveBeenCalled();
    expect(service.discoverProfiles).not.toHaveBeenCalled();
  });

  it('should cancel an old profile request when the URL changes', () => {
    const pending = new Subject<typeof profile>();
    service.publicProfile.and.returnValue(pending);
    routeParams.next(convertToParamMap({ username: 'ana' }));
    service.publicProfile.and.returnValue(of({ ...profile, username: 'rui' }));
    routeParams.next(convertToParamMap({ username: 'rui' }));
    pending.next(profile);
    expect(component.selectedProfile?.username).toBe('rui');
  });

  it('should show an error if a profile URL cannot be loaded', () => {
    const pending = new Subject<typeof profile>();
    service.publicProfile.and.returnValue(pending);
    routeParams.next(convertToParamMap({ username: 'missing' }));
    pending.error({ error: {} });
    expect(component.selectedProfile).toBeUndefined();
    expect(component.errorMessage).toBeTruthy();
    expect(component.loading).toBeFalse();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should search profiles using sports matching filters', () => {
    component.searchTerm = 'ana';
    component.sportFilter = 'Padel';
    component.locationFilter = 'Lisboa';
    component.minAge = 30;
    component.maxAge = 45;
    component.levelFilter = 'INTERMEDIATE';

    component.search();

    expect(service.findProfiles).toHaveBeenCalledWith({
      name: 'ana',
      sport: 'Padel',
      location: 'Lisboa',
      minAge: 30,
      maxAge: 45,
      skillLevel: 'INTERMEDIATE'
    });
    expect(component.profiles).toEqual([profile]);
  });

  it('shows a compact relationship row and two equal priority actions for friends', () => {
    service.friendshipStatus.and.returnValue(of({ friends: true, pendingRequest: false }));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const panel = root.querySelector<HTMLElement>('.profile-hero > .profile-actions-panel');
    const relation = panel?.querySelector<HTMLElement>('.profile-relationship-row');
    const actions = panel?.querySelector<HTMLElement>('.profile-primary-actions');
    const badge = relation?.querySelector<HTMLElement>('.profile-friend-badge');
    // Seguir and Adicionar amigo sit on their own row; share lives in the "⋯" menu.
    const following = panel?.querySelector<HTMLButtonElement>('.profile-relation-actions .profile-follow-toggle');
    const chat = actions?.querySelector<HTMLAnchorElement>('.profile-chat-action');
    const invite = actions?.querySelector<HTMLButtonElement>('.profile-invite-trigger');

    expect(panel).toBeTruthy();
    expect(getComputedStyle(panel!).display).toBe('grid');
    expect(getComputedStyle(actions!).display).toBe('grid');
    // Invite, message and the "⋯" menu share one row.
    expect(actions?.children.length).toBe(3);
    expect(actions?.lastElementChild?.classList.contains('profile-more')).toBeTrue();
    expect(relation?.contains(chat!)).toBeFalse();
    // One relationship button: following each other shows «A seguir ✓»; «Segue-te» sits by the name.
    expect(badge).toBeNull();
    expect(following?.textContent).toContain('A seguir ✓');
    expect(following?.getAttribute('aria-pressed')).toBe('false');
    expect(chat?.getAttribute('href')).toContain('/menu/messages?kind=direct');
    expect(invite?.getAttribute('aria-expanded')).toBe('false');
    invite!.click();
    fixture.detectChanges();
    expect(invite?.getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('#profile-invitation-panel')).toBeTruthy();
  });

  it('keeps unfollow/follow distinct from friend status and request controls', () => {
    service.friendshipStatus.and.returnValue(of({ friends: true, pendingRequest: false }));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    const following = fixture.nativeElement.querySelector('.profile-follow-toggle') as HTMLButtonElement | null;
    expect(following?.getAttribute('aria-pressed')).toBe('false');
    following!.click();
    fixture.detectChanges();
    expect(socialGraphService.follow).toHaveBeenCalledOnceWith('ana');
    expect(fixture.nativeElement.querySelector('.profile-follow-toggle')?.getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.querySelector('.profile-friend-badge')).toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-follow-toggle')?.textContent).toContain('A seguir ✓');
    expect(fixture.nativeElement.querySelector('.profile-chat-action')).toBeTruthy();
  });

  it('asks inline before unfollowing (no browser dialog)', () => {
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.profile-follow-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.profile-follow-toggle')?.getAttribute('aria-pressed')).toBe('true');
    (fixture.nativeElement.querySelector('.profile-follow-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(socialGraphService.unfollow).not.toHaveBeenCalled();
    const confirm = fixture.nativeElement.querySelector('.profile-unfollow-confirm') as HTMLElement;
    expect(confirm.textContent).toContain('@ana');
    (confirm.querySelector('.jynlo-action--danger') as HTMLButtonElement).click();
    expect(socialGraphService.unfollow).toHaveBeenCalledOnceWith('ana');
  });

  it('shows Seguir on its own row, then invite, message and the menu', () => {
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    const actions = fixture.nativeElement.querySelector('.profile-primary-actions') as HTMLElement | null;
    const relation = fixture.nativeElement.querySelector('.profile-relation-actions') as HTMLElement | null;
    expect(relation?.querySelector('button.profile-follow-toggle')).toBeTruthy();
    // No friend requests any more: following each other makes you friends.
    expect(relation?.querySelector('button.profile-request-action')).toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-more .profile-request-action')).toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-more .profile-follow-toggle')).toBeNull();
    expect(actions?.querySelector('button.profile-invite-trigger')).toBeTruthy();
    // Invite, message (request) and "⋯".
    expect(actions?.children.length).toBe(3);
    expect(actions?.querySelector('app-profile-message-action')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.profile-friend-badge')).toBeNull();
    expect(fixture.nativeElement.querySelector('.profile-chat-action')).toBeNull();
  });

  it('does not show primary profile actions on own or blocked profiles', () => {
    component.profilePage = true;
    component.selectedProfile = { ...profile, username: 'ana' };
    spyOn(component, 'isOwnProfile').and.returnValue(true);
    fixture.detectChanges();
    const edit: HTMLAnchorElement | null = fixture.nativeElement.querySelector('a.profile-edit-action');
    expect(edit?.getAttribute('href')).toBe('/menu/edit-profile');
    expect(edit?.textContent).toContain(t('profile.edit.title'));
    expect(fixture.nativeElement.querySelector('.profile-relation-note')).toBeNull();
    // Only the "⋯" menu (share) is left on your own profile.
    const own = fixture.nativeElement.querySelector('.profile-primary-actions') as HTMLElement | null;
    expect(own?.children.length).toBe(1);
    expect(own?.querySelector('.profile-invite-trigger, .profile-follow-toggle')).toBeNull();
  });

  it('shows follower status even when profile activity is still loading', () => {
    const pendingActivity = new Subject<any>();
    const reliability = TestBed.inject(ReliabilityService);
    const activity = spyOn(reliability, 'activity').and.returnValue(pendingActivity.asObservable());
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    expect(activity).toHaveBeenCalledWith('ana');
    expect(component.selectedFollowStatus?.followers).toBe(3);
    expect(component.selectedActivity).toBeUndefined();

    pendingActivity.next({
      activitiesCompleted: 1, peoplePlayedWith: 2, sportsPractised: 1,
      eventsCreated: 0, participantsMobilized: 0, communitiesJoined: 0,
      achievements: []
    });
    pendingActivity.complete();
    expect(component.selectedActivity?.activitiesCompleted).toBe(1);
  });

  it('links the profile to discover, teams and communities without inventing memberships', () => {
    component.profilePage = true;
    component.selectedProfile = { ...profile };
    fixture.detectChanges();
    const panel = (fixture.nativeElement as HTMLElement).querySelector('.profile-discovery-links');
    expect(panel).toBeTruthy();
    const links = Array.from(panel!.querySelectorAll('a')) as HTMLAnchorElement[];
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/menu/discover?sport=Padel&city=Lisboa',
      '/menu/teams',
      '/menu/communities'
    ]);
  });

  it('shows only server-approved public affiliations for another player', () => {
    service.publicAffiliations.and.returnValue(of({
      teams:[{id:42,name:'Equipa Pública',sport:'Futebol'}],
      communities:[{id:17,name:'Comunidade Pública',sport:'Padel'}]
    }));
    routeParams.next(convertToParamMap({username:'ana'}));
    fixture.detectChanges();
    expect(service.publicAffiliations).toHaveBeenCalledWith('ana');
    const links=(fixture.nativeElement as HTMLElement)
      .querySelectorAll<HTMLAnchorElement>('section.profile-real-memberships a');
    expect(Array.from(links).map(link=>link.getAttribute('href')))
      .toEqual(['/menu/teams/42','/menu/communities/17']);
  });

  it('never guesses memberships if the public projection is denied', () => {
    service.publicAffiliations.and.returnValue(throwError(() => ({status:403})));
    routeParams.next(convertToParamMap({username:'ana'}));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement)
      .querySelector('.profile-real-memberships')).toBeNull();
  });

  it('shows only official individual titles returned for the selected player', () => {
    service.publicIndividualTitles.and.returnValue(of([{
      tournamentId: 42, tournamentName: 'Open Ténis',
      communityId: 17, communityName: 'Liga de Lisboa',
      sport: 'Ténis', completedAt: '2026-10-20T10:00:00Z'
    }]));
    routeParams.next(convertToParamMap({username:'ana'}));
    fixture.detectChanges();
    expect(service.publicIndividualTitles).toHaveBeenCalledWith('ana');
    const card=(fixture.nativeElement as HTMLElement)
      .querySelector<HTMLAnchorElement>('.profile-individual-title-card');
    expect(card?.getAttribute('href')).toBe('/menu/communities/17');
    expect(card?.textContent).toContain('Open Ténis');
  });

  it('fails closed when official competition titles cannot be verified', () => {
    service.publicIndividualTitles.and.returnValue(throwError(() => ({status:403})));
    routeParams.next(convertToParamMap({username:'ana'}));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement)
      .querySelector('.profile-individual-titles')).toBeNull();
  });

  it('separates confirmed participation from an officially awarded individual title', () => {
    service.publicCompletedParticipations.and.returnValue(of([{
      tournamentId: 41, tournamentName: 'Liga de Ténis',
      communityId: 17, communityName: 'Liga de Lisboa',
      sport: 'Ténis', completedAt: '2026-10-20T10:00:00Z',
      individualChampion: false, wins: null, draws: null, losses: null
    }, {
      tournamentId: 42, tournamentName: 'Open de Padel',
      communityId: 17, communityName: 'Liga de Lisboa',
      sport: 'Padel', completedAt: '2026-10-20T10:00:00Z',
      individualChampion: true, wins: null, draws: null, losses: null
    }]));
    routeParams.next(convertToParamMap({username:'ana'}));
    fixture.detectChanges();
    expect(service.publicCompletedParticipations).toHaveBeenCalledWith('ana');
    const rows = (fixture.nativeElement as HTMLElement)
      .querySelectorAll<HTMLAnchorElement>('.profile-competition-participation');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Participação confirmada');
    expect(rows[1].textContent).toContain('Campeão individual');
    expect(rows[1].getAttribute('href')).toBe('/menu/communities/17');
  });

  it('shows finalized win-draw-loss figures only when the backend confirms them', () => {
    service.publicCompletedParticipations.and.returnValue(of([{
      tournamentId: 41, tournamentName: 'Liga Individual',
      communityId: 17, communityName: 'Liga de Lisboa',
      sport: 'Ténis', completedAt: '2026-10-20T10:00:00Z',
      individualChampion: false, wins: 4, draws: 1, losses: 2
    }]));
    routeParams.next(convertToParamMap({username:'ana'}));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement)
      .querySelector('.profile-competition-wdl')?.textContent).toContain('4V · 1E · 2D');
  });

  it('does not show competitive results if the verified history is unavailable', () => {
    service.publicCompletedParticipations.and.returnValue(throwError(() => ({status:403})));
    routeParams.next(convertToParamMap({username:'ana'}));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement)
      .querySelector('.profile-competition-participations')).toBeNull();
  });

  it('does not request authenticated memberships for another player', () => {
    sportsTeams.joined.calls.reset();
    groups.mine.calls.reset();
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    expect(sportsTeams.joined).not.toHaveBeenCalled();
    expect(groups.mine).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('.profile-real-memberships')).toBeNull();
  });

  it('lists confirmed own teams and communities with real detail links', () => {
    component.currentUsername = 'ana';
    sportsTeams.joined.and.returnValue(of([{
      id: 42, name: 'Equipa Confirmada', slug: 'equipa-confirmada',
      sport: 'Futebol', location: null, description: null, ownerProfileId: 1,
      feedEnabled: true, chatEnabled: true
    }]));
    groups.mine.and.returnValue(of([{
      id: 17, name: 'Comunidade Confirmada', description: null, sport: 'Futebol',
      photoUrl: null, visibility: 'PUBLIC', rankingsEnabled: false,
      ownerUsername: 'ana', myRole: 'MEMBER', memberCount: 2,
      createdAt: '2026-01-01', members: []
    }]));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    expect(sportsTeams.joined).toHaveBeenCalled();
    expect(groups.mine).toHaveBeenCalled();
    const links = (fixture.nativeElement as HTMLElement)
      .querySelectorAll<HTMLAnchorElement>('.profile-real-memberships a');
    expect(Array.from(links).map(link => link.getAttribute('href')))
      .toEqual(['/menu/teams/42','/menu/communities/17']);
  });

  it('recognizes the authenticated profile regardless of username capitalization', () => {
    component.currentUsername = 'tmf14';
    component.profilePage = true;
    component.selectedProfile = { ...profile, username: 'TMF14' };
    fixture.detectChanges();
    expect(component.isOwnProfile(component.selectedProfile)).toBeTrue();
    expect((fixture.nativeElement as HTMLElement).querySelector('a.profile-edit-action')?.getAttribute('href'))
      .toBe('/menu/edit-profile');

    component.selectedProfile = { ...profile, username: 'another-player' };
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('a.profile-edit-action')).toBeNull();
  });

  it('keeps edit profile private to the owner and showcases verified achievements', () => {
    component.profilePage = true;
    component.selectedProfile = { ...profile, username: 'ana' };
    component.selectedActivity = {
      activitiesCompleted: 2, peoplePlayedWith: 0, sportsPractised: 1,
      eventsCreated: 8, participantsMobilized: 0, communitiesJoined: 0,
      achievements: ['FIRST_ACTIVITY', 'ORGANIZER']
    } as any;
    spyOn(component, 'isOwnProfile').and.returnValue(false);
    fixture.detectChanges();
    let root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('a.profile-edit-action')).toBeNull();
    // Generic badges are no longer shown on profiles.
    expect(root.querySelectorAll('.profile-achievement-badge').length).toBe(0);

    (component.isOwnProfile as jasmine.Spy).and.returnValue(true);
    fixture.detectChanges();
    root = fixture.nativeElement;
    expect(root.querySelector('a.profile-edit-action')?.getAttribute('href')).toBe('/menu/edit-profile');
    expect(root.querySelector('.profile-invite-trigger')).toBeNull();
  });

  it('no longer shows the activity numbers on the profile', () => {
    component.profilePage = true;
    component.selectedProfile = { ...profile };
    component.selectedActivity = {
      activitiesCompleted: 12, peoplePlayedWith: 4, sportsPractised: 3,
      eventsCreated: 3, participantsMobilized: 16, communitiesJoined: 2,
      achievements: ['FIRST_ACTIVITY','TEN_ACTIVITIES','EXPLORER','ORGANIZER']
    };
    component.selectedAttendance = { attendanceRate: 95.6, completedSessions: 9 } as any;
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.profile-achievement-badge').length).toBe(0);
    expect(root.textContent).not.toContain('96%');
    component.selectedAttendance = { attendanceRate: 50, completedSessions: 2 } as any;
    fixture.detectChanges();
    expect(root.textContent).not.toContain('50%');
  });

  it('shows the chat instead of another request when the server confirms friendship', () => {
    service.friendshipStatus.and.returnValue(of({ friends: true, pendingRequest: false }));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    expect(service.friendshipStatus).toHaveBeenCalledWith('ana');
    expect(component.isFriend(profile)).toBeTrue();
    expect(fixture.nativeElement.querySelector('.profile-follow-toggle')?.textContent).toContain('A seguir ✓');
    expect(fixture.nativeElement.querySelector('a[href*="/menu/messages?kind=direct"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.detail-actions button.primary-action')).toBeNull();
    component.sendFriendRequest(profile);
    expect(service.sendFriendRequest).not.toHaveBeenCalled();
  });

  it('recovers from an already-friends response instead of keeping a red error and duplicate button', () => {
    service.friendshipStatus.and.returnValues(
      of({ friends: false, pendingRequest: false }),
      of({ friends: true, pendingRequest: false })
    );
    service.sendFriendRequest.and.returnValue(throwError(() => ({
      status: 409, error: { message: 'Tu já tens este perfil na tua lista de amigos!' }
    })));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    component.sendFriendRequest(profile);
    fixture.detectChanges();

    expect(service.friendshipStatus).toHaveBeenCalledTimes(2);
    expect(component.actionError).toBe('');
    expect(component.isFriend(profile)).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href*="/menu/messages?kind=direct"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.detail-actions button.primary-action')).toBeNull();
  });

  it('renders an outstanding friend request without offering another request', () => {
    service.friendshipStatus.and.returnValue(of({ friends: false, pendingRequest: true }));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    expect(component.friendRequestPending(profile)).toBeTrue();
    // Older pending requests are no longer shown as a button: only Seguir remains.
    expect(fixture.nativeElement.querySelector('.detail-actions button.profile-request-action')).toBeNull();
  });

  it('separates the relationship loading message from action buttons without clipping', () => {
    const pending = new Subject<{ friends: boolean; pendingRequest: boolean }>();
    service.friendshipStatus.and.returnValue(pending);
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const status = root.querySelector<HTMLElement>('.profile-relationship-feedback[role="status"]');
    const actions = root.querySelector<HTMLElement>('.profile-hero > .detail-actions');
    expect(status).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(actions?.contains(status!)).toBeFalse();
    expect(status?.textContent?.trim()).toBe(t('profile.relationshipChecking'));
    expect(getComputedStyle(status!).whiteSpace).toBe('normal');
    expect(getComputedStyle(status!).overflowWrap).toBe('anywhere');
    expect(root.querySelector('.profile-invite-trigger')).toBeTruthy();

    pending.error({ status: 503 });
    fixture.detectChanges();
    const error = root.querySelector<HTMLElement>('.profile-relationship-feedback[role="alert"]');
    expect(error?.textContent).toContain(t('profile.relationshipCheckFailed'));
    expect(error?.querySelector('button')?.textContent?.trim()).toBe(t('common.retry'));
    expect(root.querySelector('.detail-actions button.primary-action')).toBeNull();
  });

  it('lays out the back action separately from the full profile card', () => {
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const back = root.querySelector<HTMLElement>('a.back-to-search');
    const card = root.querySelector<HTMLElement>('.profile-detail');
    expect(back).not.toBeNull();
    expect(card).not.toBeNull();
    expect(getComputedStyle(back!).display).toBe('flex');
    expect(parseFloat(getComputedStyle(back!).marginBottom)).toBeGreaterThan(0);
    expect(card?.contains(back!)).toBeFalse();
  });

  it('fails closed while status is loading or failed, rather than displaying add-friend', () => {
    const pending = new Subject<{ friends: boolean; pendingRequest: boolean }>();
    service.friendshipStatus.and.returnValue(pending);
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.detail-actions button.primary-action')).toBeNull();
    expect(component.friendshipLoading).toBeTrue();

    pending.error({ status: 503 });
    fixture.detectChanges();
    expect(component.friendshipError).toBeTrue();
    expect(fixture.nativeElement.querySelector('.detail-actions button.primary-action')).toBeNull();

    service.friendshipStatus.and.returnValue(of({ friends: true, pendingRequest: false }));
    component.loadFriendshipStatus('ana');
    fixture.detectChanges();
    expect(component.friendshipError).toBeFalse();
    expect(component.isFriend(profile)).toBeTrue();
  });

  it('ignores friendship responses from a profile that is no longer selected', () => {
    const oldStatus = new Subject<{ friends: boolean; pendingRequest: boolean }>();
    service.friendshipStatus.and.returnValue(oldStatus);
    routeParams.next(convertToParamMap({ username: 'ana' }));

    const secondProfile = { ...profile, username: 'rui' };
    service.publicProfile.and.returnValue(of(secondProfile));
    service.friendshipStatus.and.returnValue(of({ friends: false, pendingRequest: false }));
    routeParams.next(convertToParamMap({ username: 'rui' }));
    oldStatus.next({ friends: true, pendingRequest: false });
    fixture.detectChanges();

    expect(component.selectedProfile?.username).toBe('rui');
    expect(component.isFriend(secondProfile)).toBeFalse();
    expect(component.friendUsernames.has('ana')).toBeFalse();
  });

  it('should send a friend request for the selected profile', () => {
    component.selectedProfile = profile;
    component.selectedFriendshipStatus = { friends: false, pendingRequest: false };
    component.sendFriendRequest(profile);

    expect(service.sendFriendRequest).toHaveBeenCalledWith('ana');
    expect(component.actionSuccess).toContain('ana');
    expect(component.friendRequestPending(profile)).toBeTrue();
  });

  it('cancels stale follower requests when switching lists or profiles', () => {
    const oldFollowers = new Subject<any[]>();
    socialGraphService.followers.and.returnValue(oldFollowers);
    component.selectedProfile = { ...profile };
    component.openFollowList('followers');
    expect(component.followListLoading).toBeTrue();

    socialGraphService.following.and.returnValue(of([{ username: 'rui' }] as any));
    component.openFollowList('following');
    oldFollowers.next([{ username: 'obsolete' }]);
    expect(component.followListMode).toBe('following');
    expect(component.followListProfiles.map(user => user.username)).toEqual(['rui']);
    expect(component.followListLoading).toBeFalse();

    const pending = new Subject<any[]>();
    socialGraphService.followers.and.returnValue(pending);
    component.openFollowList('followers');
    component.closeProfile();
    pending.next([{ username: 'obsolete' }]);
    expect(component.followListProfiles).toEqual([]);
    expect(component.followListMode).toBeNull();
    expect(component.followListLoading).toBeFalse();
  });

  it('should follow a selected profile', () => {
    component.selectedProfile = profile;
    component.selectedFollowStatus = {
      followedByMe: false,
      followsMe: false,
      followers: 3,
      following: 5
    };

    component.toggleFollow(profile);

    expect(socialGraphService.follow).toHaveBeenCalledWith('ana');
    expect(component.selectedFollowStatus?.followedByMe).toBeTrue();
  });

  it('should block a selected user and remove local social actions', () => {
    component.selectedProfile = profile;
    component.selectedFollowStatus = {
      followedByMe: true,
      followsMe: true,
      followers: 4,
      following: 5
    };
    component.friendUsernames.add('ana');

    component.toggleBlock(profile);

    expect(service.blockUser).toHaveBeenCalledWith('ana');
    expect(component.selectedBlocked).toBeTrue();
    expect(component.selectedFollowStatus).toBeUndefined();
    expect(component.friendUsernames.has('ana')).toBeFalse();
    expect(component.actionSuccess).toContain('ana');
  });

  it('does not request publications when block status cannot be verified and allows retry', () => {
    service.userBlockStatus.and.returnValues(
      throwError(() => new Error('Unavailable')), of({ blocked: false }));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    expect(component.blockStatusError).toBeTrue();
    expect(component.blockStatusPending).toBeFalse();
    expect(socialFeed.profilePosts).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('.profile-publications')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"] button')).not.toBeNull();

    component.loadProfilePosts('ana');
    expect(socialFeed.profilePosts).not.toHaveBeenCalled();

    component.checkProfileBlockStatus('ana');
    fixture.detectChanges();
    expect(component.blockStatusError).toBeFalse();
    expect(socialFeed.profilePosts).toHaveBeenCalledWith('ana', 0);
  });

  it('keeps an in-flight block check from loading posts before permission is known', () => {
    const pending = new Subject<{ blocked: boolean }>();
    service.userBlockStatus.and.returnValue(pending.asObservable());
    routeParams.next(convertToParamMap({ username: 'ana' }));
    expect(component.blockStatusPending).toBeTrue();
    component.loadProfilePosts('ana');
    expect(socialFeed.profilePosts).not.toHaveBeenCalled();

    pending.next({ blocked: true });
    pending.complete();
    expect(component.selectedBlocked).toBeTrue();
    expect(socialFeed.profilePosts).not.toHaveBeenCalled();
  });

  it('clears loaded posts as soon as the profile owner is blocked', () => {
    const post: FeedItem = {
      type: 'POST', postId: 99, authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Publicação antiga', imageUrl: null,
      createdAt: '2026-11-11T17:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    };
    component.profilePage = true;
    component.selectedProfile = profile;
    component.profilePosts = [post];
    component.postsHasMore = true;
    component.postsExpanded = true;
    component.toggleBlock(profile);
    fixture.detectChanges();

    expect(component.selectedBlocked).toBeTrue();
    expect(component.profilePosts).toEqual([]);
    expect(component.postsHasMore).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).querySelector('.profile-publications'))
      .toBeNull();
  });

  it('does not expose posts from a pending request after a profile is blocked', () => {
    const oldPosts = new Subject<FeedItem[]>();
    socialFeed.profilePosts.and.returnValue(oldPosts);
    component.selectedProfile = profile;
    component.loadProfilePosts('ana');
    expect(component.postsLoading).toBeTrue();

    component.toggleBlock(profile);
    oldPosts.next([{
      type: 'POST', postId: 99, authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Não mostrar', imageUrl: null,
      createdAt: '2026-11-11T17:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 0, likedByMe: false, commentCount: 0
    }]);

    expect(component.selectedBlocked).toBeTrue();
    expect(component.profilePosts).toEqual([]);
    expect(component.postsLoading).toBeFalse();
  });

  it('reloads the selected profile posts after unblocking', () => {
    component.selectedProfile = profile;
    component.selectedBlocked = true;
    component.toggleBlock(profile);

    expect(component.selectedBlocked).toBeFalse();
    expect(socialFeed.profilePosts).toHaveBeenCalledWith('ana', 0);
  });

  it('should unblock a selected user', () => {
    component.selectedProfile = profile;
    component.selectedBlocked = true;

    component.toggleBlock(profile);

    expect(service.unblockUser).toHaveBeenCalledWith('ana');
    expect(component.selectedBlocked).toBeFalse();
    expect(component.actionSuccess).toContain('ana');
  });

  it('should not send social actions while the selected user is blocked', () => {
    component.selectedBlocked = true;

    component.toggleFollow(profile);
    component.sendFriendRequest(profile);
    component.reportReason = 'motivo';
    component.submitReport(profile);

    expect(socialGraphService.follow).not.toHaveBeenCalled();
    expect(service.sendFriendRequest).not.toHaveBeenCalled();
    expect(service.reportUser).not.toHaveBeenCalled();
  });

  it('should report a selected user with a trimmed reason', () => {
    component.selectedProfile = profile;
    component.reportOpen = true;
    component.reportReason = '  Comportamento abusivo  ';

    component.submitReport(profile);

    expect(service.reportUser).toHaveBeenCalledWith('ana', 'Comportamento abusivo');
    expect(component.reportOpen).toBeFalse();
    expect(component.reportReason).toBe('');
    expect(component.actionSuccess).toContain('ana');
  });

  it('should not report the logged-in profile', () => {
    const ownProfile = { ...profile, username: 'miguel' };
    component.reportReason = 'motivo';

    component.submitReport(ownProfile);

    expect(service.reportUser).not.toHaveBeenCalled();
  });

  it('should not allow a friend request to the logged-in profile', () => {
    const ownProfile = { ...profile, username: 'miguel' };

    component.sendFriendRequest(ownProfile);

    expect(component.isOwnProfile(ownProfile)).toBeTrue();
    expect(service.sendFriendRequest).not.toHaveBeenCalled();
  });

  it('should not resend a locally pending friend request', () => {
    component.pendingFriendRequests.add('ana');

    component.sendFriendRequest(profile);

    expect(service.sendFriendRequest).not.toHaveBeenCalled();
  });

  it('should keep results empty when all filters are empty', () => {
    component.searchTerm = '  ';
    component.sportFilter = '';
    component.locationFilter = '';
    component.minAge = null;
    component.maxAge = null;
    component.levelFilter = '';

    component.search();

    expect(service.findProfiles).not.toHaveBeenCalled();
    expect(service.discoverProfiles).not.toHaveBeenCalled();
    expect(component.profiles).toEqual([]);
    expect(component.searched).toBeFalse();
  });

  it('loads only authored persistent posts for the selected profile', () => {
    const post: FeedItem = {
      type: 'POST', postId: 9, authorUsername: 'ana', authorDisplayName: 'Ana',
      authorProfilePicUrl: null, content: 'Jogo de hoje', imageUrl: null,
      createdAt: '2026-11-11T17:00:00Z', sessionId: null, sport: null,
      city: null, gameDate: null, likeCount: 2, likedByMe: false, commentCount: 1
    };
    socialFeed.profilePosts.and.returnValue(of([
      post, { ...post, postId: 10, type: 'SESSION_ATTENDED' as const }
    ]));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();

    expect(socialFeed.profilePosts).toHaveBeenCalledOnceWith('ana', 0);
    expect(component.profilePosts.map(p => p.postId)).toEqual([9]);
    expect((fixture.nativeElement as HTMLElement).querySelector('.profile-publication-card')?.textContent)
      .toContain('Jogo de hoje');
  });

  it('never displays another profile posts after switching usernames', () => {
    const former = new Subject<FeedItem[]>();
    socialFeed.profilePosts.and.returnValues(former, of([]));
    routeParams.next(convertToParamMap({ username: 'ana' }));
    expect(component.postsLoading).toBeTrue();

    const nextProfile = { ...profile, username: 'bruno' };
    service.publicProfile.and.returnValue(of(nextProfile));
    routeParams.next(convertToParamMap({ username: 'bruno' }));
    former.next([{
      type: 'POST', postId: 9, authorUsername: 'ana',
      authorDisplayName: 'Ana', authorProfilePicUrl: null,
      content: 'Old post', imageUrl: null, createdAt: '2026-11-11T17:00:00Z',
      sessionId: null, sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    }]);

    expect(component.selectedProfile?.username).toBe('bruno');
    expect(component.profilePosts).toEqual([]);
    expect(component.postsLoading).toBeFalse();
  });

  it('appends the next posts page without duplicates and keeps the latest page number', () => {
    const makePost = (id: number): FeedItem => ({
      type: 'POST', postId: id, authorUsername: 'ana',
      authorDisplayName: 'Ana', authorProfilePicUrl: null,
      content: 'Post ' + id, imageUrl: null, createdAt: '2026-11-11T17:00:00Z',
      sessionId: null, sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    });
    socialFeed.profilePosts.and.returnValues(
      of(Array.from({ length: 20 }, (_, i) => makePost(i + 1))),
      of([makePost(20), makePost(21)])
    );
    routeParams.next(convertToParamMap({ username: 'ana' }));
    expect(component.profilePosts.length).toBe(20);
    expect(component.postsHasMore).toBeTrue();

    component.postsExpanded = true;
    component.loadMoreProfilePosts();
    expect(socialFeed.profilePosts).toHaveBeenCalledWith('ana', 1);
    expect(component.profilePosts.length).toBe(21);
    expect(component.postsPage).toBe(1);
    expect(component.postsHasMore).toBeFalse();
  });

  it('retains already loaded posts when the next page fails and permits retry', () => {
    const makePost = (id: number): FeedItem => ({
      type: 'POST', postId: id, authorUsername: 'ana',
      authorDisplayName: 'Ana', authorProfilePicUrl: null,
      content: 'Post ' + id, imageUrl: null, createdAt: '2026-11-11T17:00:00Z',
      sessionId: null, sport: null, city: null, gameDate: null,
      likeCount: 0, likedByMe: false, commentCount: 0
    });
    socialFeed.profilePosts.and.returnValues(
      of(Array.from({ length: 20 }, (_, i) => makePost(i + 1))),
      throwError(() => new Error('Unavailable')),
      of([makePost(21)])
    );
    routeParams.next(convertToParamMap({ username: 'ana' }));
    component.postsExpanded = true;
    component.loadMoreProfilePosts();
    expect(component.postsLoadError).toBeTrue();
    expect(component.profilePosts.length).toBe(20);
    expect(component.postsPage).toBe(0);

    component.loadMoreProfilePosts();
    expect(component.postsLoadError).toBeFalse();
    expect(component.profilePosts.length).toBe(21);
  });

  it('can retry failed profile post loading without hiding the profile', () => {
    socialFeed.profilePosts.and.returnValues(
      throwError(() => new Error('Network unavailable')), of([])
    );
    routeParams.next(convertToParamMap({ username: 'ana' }));
    fixture.detectChanges();
    expect(component.postsLoadError).toBeTrue();
    expect((fixture.nativeElement as HTMLElement).querySelector('.profile-publications [role="alert"]'))
      .toBeTruthy();

    component.loadProfilePosts('ana');
    fixture.detectChanges();
    expect(component.postsLoadError).toBeFalse();
    expect(component.profilePosts).toEqual([]);
    expect(component.selectedProfile?.username).toBe('ana');
  });

  it('shows only three favorite sports until the visitor expands them', () => {
    component.profilePage = true;
    component.selectedProfile = {
      ...profile,
      favoriteSports: 'Futebol;Karting;Ténis;Ténis de mesa;Futsal;Padel'
    };
    fixture.detectChanges();

    const favorite = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.profile-meta-card')
    ).find(card => !!card.querySelector('app-venue-sports-badges'));
    expect(favorite).toBeTruthy();
    expect(favorite!.querySelectorAll('.venue-sports-chip').length).toBe(3);
    const expand = favorite!.querySelector('.venue-sports-more') as HTMLButtonElement;
    expect(expand).toBeTruthy();
    expand.click();
    fixture.detectChanges();
    expect(favorite!.querySelectorAll('.venue-sports-chip').length).toBe(6);
  });

  it('offers a share control on profiles other than the signed-in account', () => {
    component.profilePage = true;
    component.selectedProfile = {...profile, username: 'ana'};
    fixture.detectChanges();
    const share = (fixture.nativeElement as HTMLElement).querySelector('.profile-share-action') as HTMLButtonElement;
    expect(share).toBeTruthy();
    expect(share.textContent).toContain('Partilhar perfil');
    expect(share.disabled).toBeFalse();
  });

  it('keeps premium profile hero actions, iconic details and activity accessible', () => {
    component.profilePage = true;
    component.selectedProfile = { ...profile, username: 'ana', bio: 'Gosto de jogar' };
    component.selectedActivity = {
      activitiesCompleted: 3, peoplePlayedWith: 5, sportsPractised: 2,
      eventsCreated: 1, participantsMobilized: 8, communitiesJoined: 1,
      achievements: []
    };
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.profile-hero > .detail-heading')).toBeTruthy();
    expect(root.querySelector('.profile-hero > .detail-actions')).toBeTruthy();
    expect(root.querySelectorAll('.profile-meta > .profile-meta-card').length).toBe(5);
    expect(root.querySelectorAll('.profile-meta .profile-stat-icon svg').length).toBe(5);
    expect(root.querySelector('.public-activity-grid')).toBeNull();
    expect(root.querySelector('.profile-invite-trigger')).toBeTruthy();
    expect(root.querySelector('.profile-safety summary')).toBeTruthy();
    expect(root.querySelector('.public-bio')?.textContent).toContain('Gosto de jogar');
  });

  describe('profile community and session invitations', () => {
    const future = () => new Date(Date.now()+86400_000).toISOString();
    const eligibleGroup = (members: {username:string}[] = []) => ({
      id: 41, name:'Futebol de sábado', sport:'Futebol', myRole:'OWNER',
      members
    });
    const eligibleSession = () => ({
      id: 55, sport:'Futebol', city:'Lisboa', gameDate:future(), status:'OPEN',
      privateGame:false, audience:'PUBLIC'
    });

    beforeEach(() => {
      component.currentUsername='miguel';
      component.profilePage=true;
      component.selectedProfile={...profile,username:'ana'};
      component.selectedBlocked=false;
    });

    it('loads on demand and includes future public, private and community sessions created by the organiser', () => {
      groups.mine.and.returnValue(of([
        eligibleGroup(), {...eligibleGroup(),id:42,myRole:'MEMBER'},
        {...eligibleGroup(),id:43,members:[{username:'ANA'}]}
      ] as any));
      sessions.mine.and.returnValue(of({
        created:[eligibleSession(),{...eligibleSession(),id:56,privateGame:true},
          {...eligibleSession(),id:57,audience:'COMMUNITY_ONLY'},
          {...eligibleSession(),id:58,gameDate:'2020-01-01T00:00:00Z'}],
        joined:[],waitlisted:[]
      } as any));
      expect(groups.mine).not.toHaveBeenCalled();
      expect(sessions.mine).not.toHaveBeenCalled();
      component.toggleInvitePanel();
      fixture.detectChanges();
      expect(component.availableInviteCommunities.map(v=>v.id)).toEqual([41]);
      expect(component.availableInviteSessions.map(v=>v.id)).toEqual([55,56,57]);
      component.inviteTab = 'session';
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.profile-invite-option').length).toBe(3);
      expect(fixture.nativeElement.textContent).toContain('Futebol');
      expect(fixture.nativeElement.querySelector('.profile-invite-state')).toBeNull();
      component.inviteTab = 'community';
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.profile-invite-tabs')).toBeTruthy();
      expect(fixture.nativeElement.querySelectorAll('.profile-invite-option').length).toBe(1);
    });

    it('sends invitations for private and community sessions without accidentally including joined-only games', () => {
      groups.mine.and.returnValue(of([]));
      sessions.mine.and.returnValue(of({
        created:[{...eligibleSession(),id:56,privateGame:true},
          {...eligibleSession(),id:57,audience:'COMMUNITY_ONLY'}],
        joined:[{...eligibleSession(),id:99}],waitlisted:[]
      } as any));
      component.toggleInvitePanel();
      component.sendProfileInvite('session',56);
      component.sendProfileInvite('session',57);
      component.sendProfileInvite('session',99);
      expect(sessions.invitePlayer).toHaveBeenCalledTimes(2);
      expect(sessions.invitePlayer).toHaveBeenCalledWith(56,'ana');
      expect(sessions.invitePlayer).toHaveBeenCalledWith(57,'ana');
      expect(component.availableInviteSessions.map(s=>s.id)).toEqual([56,57]);
    });

    it('sends authorized invitations through existing endpoints exactly once per target', () => {
      groups.mine.and.returnValue(of([eligibleGroup()] as any));
      sessions.mine.and.returnValue(of({created:[eligibleSession()],joined:[],waitlisted:[]} as any));
      component.toggleInvitePanel();
      component.sendProfileInvite('community',41);
      component.sendProfileInvite('community',41);
      component.sendProfileInvite('session',55);
      component.sendProfileInvite('session',55);
      expect(groups.invite).toHaveBeenCalledOnceWith(41,'ana');
      expect(sessions.invitePlayer).toHaveBeenCalledOnceWith(55,'ana');
      expect(component.sentInvites.size).toBe(2);
    });

    it('will not invite to an unauthorized community, old session, or from own and blocked profiles', () => {
      groups.mine.and.returnValue(of([{...eligibleGroup(),myRole:'MEMBER'}] as any));
      sessions.mine.and.returnValue(of({created:[{...eligibleSession(),gameDate:'2020-01-01T00:00:00Z'}],joined:[],waitlisted:[]} as any));
      component.toggleInvitePanel();
      component.sendProfileInvite('community',41);
      component.sendProfileInvite('session',55);
      expect(groups.invite).not.toHaveBeenCalled();
      expect(sessions.invitePlayer).not.toHaveBeenCalled();
      component.closeInvitePanel();
      component.selectedBlocked=true;
      component.toggleInvitePanel();
      expect(component.invitePanelOpen).toBeFalse();
      component.selectedBlocked=false;
      component.selectedProfile={...profile,username:'miguel'};
      component.toggleInvitePanel();
      expect(component.invitePanelOpen).toBeFalse();
    });

    it('invalidates stale invite choices after navigating to a different profile', () => {
      const pending=new Subject<any[]>();
      groups.mine.and.returnValue(pending.asObservable());
      sessions.mine.and.returnValue(of({created:[],joined:[],waitlisted:[]}));
      component.toggleInvitePanel();
      expect(component.inviteLoading).toBeTrue();
      component.closeProfile();
      component.selectedProfile={...profile,username:'bea'};
      pending.next([eligibleGroup()]);
      pending.complete();
      expect(component.invitePanelOpen).toBeFalse();
      expect(component.availableInviteCommunities).toEqual([]);
    });

    it('keeps profile details compact without placeholder tiles for missing public fields', () => {
      component.profilePage=true;
      component.selectedProfile={...profile,country:null,location:null,age:null,
        favoriteSports:null,skillLevel:null,availability:null,joinDateDisplay:null};
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('.profile-meta > div').length).toBe(0);
    });
  });


});
