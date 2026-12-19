import { CommunityOpenGamesService } from '../../services/community-open-games.service';
import { venueCatalogueDisplayLabel } from '../../shared/venue-catalogue-display';
import { shareCardUrl } from '../../shared/share-card-url';
import { appTranslate, appLocale } from '../../i18n/i18n.service';
import { HttpErrorResponse } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AfterViewChecked, ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, NgZone, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { isSessionSkillLevel, sessionSkillLevelLabel, sessionSkillLevelOptions } from '../../shared/session-skill-level';
import { JwtHelperService } from '@auth0/angular-jwt';
import { catchError, concatMap, finalize, forkJoin, from, map, mergeMap, of, retry, Subscription, TimeoutError, timeout, toArray } from 'rxjs';
import { stripeFeeExample } from '../../shared/stripe-fee';

import { environment } from 'src/environment/environment';
import { SocialFeedService } from '../../services/social-feed.service';
import { FeedItem } from '../model/feed-item';
import { OfficialGameScore, publicSessionResultMessage } from '../../shared/session-result-share';
import { CommunityService } from '../../services/community.service';
import { DirectChatService } from '../../services/direct-chat.service';
import { DirectCallClientService } from '../../services/direct-call-client.service';
import { Injector } from '@angular/core';
import { PayMethod, SessionPaymentService } from '../../services/session-payment.service';
import { FriendSummary } from '../model/friend-summary';
import { SessionDetail } from '../model/session-detail';
import { SessionPreset } from '../model/session-preset';
import { SessionPresetService } from '../../services/session-preset.service';
import { appTranslate as t } from '../../i18n/i18n.service';
import { compactSessionShareMessage } from '../../shared/session-share-message';
import { venueHasPortugueseCoordinates, venueDirectionsUrl, VenueTravelMode } from '../../shared/venue-public-contact';
import { venueUsableAddress, looksLikeStreetAddress } from '../../shared/venue-location';
import { playerAvatarInitials, playerAvatarUrl } from '../../shared/player-avatar';
import { suggestedMinimumPlayers } from '../../shared/session-minimum-players';
import { SPORTS_CATALOG } from '../../shared/sports-catalog';
import { SessionMessage } from '../model/session-message';
import { ReliabilitySummary } from '../model/reliability-summary';
import { SessionParticipant } from '../model/session-participant';
import { JoinSessionResponse, MyVenueRating, OrganizerExclusionReason, PlayerCompliment, PlayerComplimentType, SessionOverallRating, SessionService, SessionContext, PostGameCommunitySuggestion, SessionTeamSuggestion, SessionTeamScoreSource, SessionGuestRequest, SessionConfirmedGuest } from '../../services/session.service';
import { ReliabilityService } from '../../services/reliability.service';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';
import { ChatTypingTracker } from '../../services/chat-typing-tracker';
import { chatContinuesGroup, chatDaySeparator } from '../../shared/chat-thread-presentation';
import { ChatReadSyncService } from '../../services/chat-read-sync.service';

import { groupIban, normaliseIban, validIban } from '../../shared/iban';
import { SessionLiveService } from '../../services/session-live.service';
@Component({
  selector: 'app-session-details',
  templateUrl: './session-details.component.html',
  styleUrls: ['./session-details.component.css', './session-details-concept-one-premium.css', './session-details-invite-layout.css', './session-details-neon-polish.css', './session-details-v3-finish.css', './session-details-attachments.css', './session-details-location-map.css', './session-details-spacing.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class SessionDetailsComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('chatMessageList') chatMessageList?: ElementRef<HTMLElement>;
  @ViewChild('sessionComposer') sessionComposer?: ElementRef<HTMLTextAreaElement>;
  private readonly messageDateFormatter = new Intl.DateTimeFormat(appLocale(), {
    dateStyle: 'short',
    timeStyle: 'short'
  });
  session?: SessionDetail;
  readonly socialFeed=inject(SocialFeedService);
  officialSocialScore: OfficialGameScore | null = null;
  officialSocialScoreError = '';
  officialSocialScoreLoading = false;
  officialSocialShareFeedback = '';
  private officialSocialScoreSessionId:number|null=null;
  private officialSocialScoreVersion=0;

  get shareableOfficialScore():string|null {
    return publicSessionResultMessage(this.session,this.officialSocialScore);
  }

  private loadOfficialSocialScore():void {
    const game=this.session;
    if(!game || game.canSharePublicly!==true || game.status!=='COMPLETED'
       || (!game.joined&&!this.isCreator()) || !this.currentUsername)return;
    if(this.officialSocialScoreSessionId===game.id)return;
    const id=game.id,version=++this.officialSocialScoreVersion;
    this.officialSocialScoreSessionId=id;
    this.officialSocialScoreLoading=true;
    this.officialSocialScore=null;
    this.officialSocialScoreError='';
    this.sessionService.officialResult(id).pipe(timeout(10000)).subscribe({
      next:score=>{
        if(version!==this.officialSocialScoreVersion||this.session?.id!==id)return;
        this.officialSocialScore=score.sessionId===id?score:null;
        this.officialSocialScoreLoading=false;
      },
      error:(err:HttpErrorResponse)=>{
        if(version!==this.officialSocialScoreVersion||this.session?.id!==id)return;
        this.officialSocialScore=null;
        this.officialSocialScoreLoading=false;
        if(err.status!==404)this.officialSocialScoreError=appTranslate('Não foi possível consultar o resultado oficial.');
      }
    });
  }

  async shareOfficialSocialScore():Promise<void> {
    const text= this.shareableOfficialScore;
    if(!text)return;
    this.officialSocialShareFeedback='';
    try {
      if(typeof navigator.share==='function')await navigator.share({text});
      else if(navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        this.officialSocialShareFeedback=appTranslate('Resultado copiado para partilhar.');
      }else this.officialSocialShareFeedback=appTranslate('Não foi possível copiar automaticamente o resultado.');
    }catch{
      // A cancelled native share is not a successful publication.
      this.officialSocialShareFeedback=appTranslate('Partilha cancelada ou indisponível.');
    }
  }

  sessionMemories:FeedItem[]=[];
  sessionMemoriesLoading=false;
  sessionMemoriesError='';
  private sessionMemoriesLoadedId:number|null=null;
  private sessionMemoriesVersion=0;
  private sessionMemoriesPending=false;
  private sessionMemoriesRefreshTimer?: ReturnType<typeof setInterval>;

  /** Nothing is published automatically. The session album reads existing posts. */
  loadSessionMemories(force=false, silent=false):void {
    const current=this.session;
    if(!current || current.canSharePublicly!==true || !this.currentUsername)return;
    const id=current.id;
    if(this.sessionMemoriesPending || (!force&&this.sessionMemoriesLoadedId===id))return;
    const generation=++this.sessionMemoriesVersion;
    this.sessionMemoriesLoadedId=id;
    this.sessionMemoriesPending=true;
    if(!silent){this.sessionMemoriesLoading=true;this.sessionMemoriesError='';}
    this.socialFeed.sessionMemories(id).pipe(timeout(10000)).subscribe({
      next:items=>{
        if(generation!==this.sessionMemoriesVersion||this.session?.id!==id)return;
        this.sessionMemories=items.filter(item=>item.type==='POST'&&item.sessionId===id);
        this.sessionMemoriesPending=false;
        if(!silent)this.sessionMemoriesLoading=false;
      },
      error:()=>{
        if(generation!==this.sessionMemoriesVersion||this.session?.id!==id)return;
        if(!silent)this.sessionMemories=[];
        if(!silent)this.sessionMemoriesError=appTranslate('Não foi possível carregar os momentos deste jogo.');
        this.sessionMemoriesPending=false;
        if(!silent)this.sessionMemoriesLoading=false;
      }
    });
  }

  memoryMedia(item:FeedItem):string|null {
    const candidate=item.imageUrl || item.extraMedia?.find(media=>media.mimeType.startsWith('image/'))?.url;
    // Browser image tags cannot authenticate protected media requests. The
    // linked post opens with its normal authorized media viewer instead.
    if(!candidate || candidate.includes('/api/profile-media/'))return null;
    const url=this.photoUrl(candidate);
    return url?.startsWith('https://')?url:null;
  }

  sessionContext: SessionContext | null = null;
  showRankingBenefits = false;
  sessionContextLoading = false;
  sessionContextError = '';
  invitePanelOpen = false;

  /** After a completed game, offer membership only if the backend verifies attendance. */
  postGameCommunities: PostGameCommunitySuggestion[] = [];
  postGameCommunitiesLoading = false;
  postGameCommunityBusyId: number | null = null;
  postGameCommunityFeedback = '';
  postGameCommunityError = '';
  private loadedPostGameCommunitySessionId: number | null = null;

  private postGameDismissKey(communityId: number): string {
    return 'jynlo:postgame-community-dismiss:' +
      (this.currentUsername || 'anonymous').toLowerCase() + ':' +
      (this.session?.id || 0) + ':' + communityId;
  }

  private wasPostGameCommunityDismissed(communityId: number): boolean {
    try { return localStorage.getItem(this.postGameDismissKey(communityId)) === '1'; }
    catch { return false; }
  }

  dismissPostGameCommunity(communityId: number): void {
    try { localStorage.setItem(this.postGameDismissKey(communityId), '1'); }
    catch { /* Private browsing can disable storage; the card still closes. */ }
    this.postGameCommunities = this.postGameCommunities.filter(group => group.id !== communityId);
  }

  private loadPostGameCommunities(sessionId: number): void {
    if (this.loadedPostGameCommunitySessionId === sessionId || this.postGameCommunitiesLoading) return;
    this.loadedPostGameCommunitySessionId = sessionId;
    this.postGameCommunitiesLoading = true;
    this.sessionService.postGameCommunities(sessionId).pipe(
      timeout(10_000), finalize(() => this.postGameCommunitiesLoading = false)
    ).subscribe({
      next: groups => {
        if (this.session?.id !== sessionId) return;
        this.postGameCommunities = groups.filter(group => !this.wasPostGameCommunityDismissed(group.id));
      },
      // Fail closed: attendance is verified by the API. An ineligible player
      // must not see this promotion or an unexplained red error.
      error: () => { this.postGameCommunities = []; }
    });
  }

  joinPostGameCommunity(group: PostGameCommunitySuggestion): void {
    if (!this.session || this.postGameCommunityBusyId !== null
        || !this.postGameCommunities.some(item => item.id === group.id)) return;
    this.postGameCommunityBusyId = group.id;
    this.postGameCommunityError = '';
    this.postGameCommunityFeedback = '';
    this.sessionService.joinCommunityAfterGame(this.session.id, group.id).pipe(
      timeout(10_000), finalize(() => this.postGameCommunityBusyId = null)
    ).subscribe({
      next: result => {
        this.postGameCommunities = this.postGameCommunities.filter(item => item.id !== group.id);
        this.postGameCommunityFeedback = t(result.state === 'REQUESTED'
          ? 'sessionDetail.postGameCommunity.requested' : 'sessionDetail.postGameCommunity.joined');
      },
      error: error => {
        if (error instanceof HttpErrorResponse && (error.status === 403 || error.status === 409)) {
          // Member, already requested, or no longer eligible. Do not keep offering.
          this.postGameCommunities = this.postGameCommunities.filter(item => item.id !== group.id);
        } else {
          this.postGameCommunityError = t('sessionDetail.postGameCommunity.error');
        }
      }
    });
  }

  retrySessionContext(): void {
    if (!this.session || this.sessionContextLoading) return;
    this.loadSessionContext(this.session.id);
  }

  private sessionContextRequestId = 0;

  private loadSessionContext(sessionId: number): void {
    // An older request can finish after a newer refresh for the same session.
    // Only the latest request may change the displayed season context or loading state.
    const requestId = ++this.sessionContextRequestId;
    const isCurrentRequest = () => this.session?.id === sessionId && this.sessionContextRequestId === requestId;
    this.sessionContext = null;
    this.sessionContextLoading = true;
    this.sessionContextError = '';
    this.sessionService.context(sessionId).pipe(
      timeout(10_000),
      finalize(() => { if (isCurrentRequest()) this.sessionContextLoading = false; })
    ).subscribe({
      next: context => {
        if (isCurrentRequest()) this.sessionContext = context;
      },
      error: () => {
        if (isCurrentRequest()) this.sessionContextError = t('sessionDetail.communityContextError');
      }
    });
  }

  showInvitePanel(): boolean {
    return this.canShareGuestInvites() && (this.showCreationSharePanel() || this.invitePanelOpen);
  }

  toggleInvitePanel(): void {
    if (!this.canShareGuestInvites()) return;
    if (this.showInvitePanel()) {
      this.creationShareDismissed = true;
      this.invitePanelOpen = false;
    } else {
      this.invitePanelOpen = true;
    }
  }

  sessionChatOpen = false;
  messages: SessionMessage[] = [];
  replyingToSessionMessage: SessionMessage | null = null;
  creatorReliability?: ReliabilitySummary;
  participants: SessionParticipant[] = [];
  sessionParticipants: SessionParticipant[] = [];
  teamAParticipants: SessionParticipant[] = [];
  teamBParticipants: SessionParticipant[] = [];
  confirmedTeams = false;

  loading = false;
  actionLoading = false;
  registrationClock = Date.now();
  private registrationClockTimer?: ReturnType<typeof setInterval>;
  private readonly sessionLive = inject(SessionLiveService);
  private liveRoster?: import('rxjs').Subscription;
  private lastRosterSyncAt = Date.now();
  chatLoading = false;
  messageSending = false;
  chatRealtimeConnected = false;
  chatEverConnected = false;
  chatDeliveryUncertain = false;
  chatDeliveryChecking = false;
  private pendingChatDelivery?: { text: string; replyToMessageId: number | null; knownIds: Set<number>; startedAt: number };
  private scrollChatToBottomRequested = false;
  newMessagesPending = 0;
  reliabilityLoading = false;
  participantsLoading = false;
  sessionParticipantsLoading = false;
  attendanceUpdatingId: number | null = null;
  attendanceBulkUpdating = false;
  removeLoadingId: number | null = null;
  pendingRemovalId: number | null = null;
  pendingFutureExclusionId: number | null = null;
  pendingFutureExclusionReason: OrganizerExclusionReason | '' = '';
  readonly futureExclusionReasons: readonly OrganizerExclusionReason[] = [
    'NO_SHOW', 'UNSPORTING_CONDUCT', 'DISRESPECTFUL_BEHAVIOUR', 'ABUSIVE_BEHAVIOUR', 'OTHER'
  ];

  futureExclusionUpdatingId: number | null = null;
  futureExclusions: Record<number, boolean | null> = {};
  showProblemReport = false;
  selectedProblemType: 'NOT_OCCURRED' | 'VENUE_PROBLEM' | 'OTHER' | '' = '';
  problemDetails = '';
  showAttendanceManager = false;
  teamSuggestion?: SessionTeamSuggestion;
  teamsScoreSource: SessionTeamScoreSource = 'AUTO';
  teamsLoading = false;
  teamsConfirming = false;
  teamSuggestionPendingConfirmation = false;
  teamsError = '';
  teamsSuccess = '';

  readonly overallRatingStars = [1, 2, 3, 4, 5];
  selectedOverallScore: number | null = null;
  myOverallScore: number | null = null;
  ratingLoading = false;
  ratingSaving = false;
  ratingDismissed = false;
  ratingCollapsedByExisting = false;
  private ratingReopenedByUser = false;
  ratingError = '';
  ratingSuccess = '';
  ratingLoadedSessionId: number | null = null;

  // Venue stars are separate from the overall session rating.
  // Only confirmed attendees can edit; the venue summary is anonymous.
  selectedVenueScore: number | null = null;
  myVenueScore: number | null = null;
  venueRatingLoading = false;
  venueRatingSaving = false;
  venueRatingDismissed = false;
  venueRatingCollapsedByExisting = false;
  venueRatingError = '';
  venueRatingSuccess = '';
  venueRatingLoadedSessionId: number | null = null;

  // Post-game appreciation is private, optional, positive-only and unrelated to stars.
  readonly complimentTypes: readonly PlayerComplimentType[] =
    ['FAIR_PLAY', 'GREAT_TEAMMATE', 'POSITIVE_ENERGY'];
  complimentsOpen = false;
  complimentsLoading = false;
  complimentSavingUsername: string | null = null;
  complimentsLoadedSessionId: number | null = null;
  complimentsSent: PlayerCompliment[] = [];
  complimentsReceived: PlayerCompliment[] = [];
  complimentsError = '';
  complimentsSuccess = '';

  errorMessage = '';
  actionError = '';
  actionSuccess = '';
  detailRefreshWarning = '';
  joinOutcomeUnknown = false;
  joinStatusChecking = false;
  joinStatusMessage = '';
  inviteFriendsOpen = false;
  guestLinkUrl = '';
  /** Older private games still use a password; new ones are invite-only. */
  legacyPasswordOpen = false;
  guestLinkWorking = false;
  guestPanelError = '';
  guestPanelSuccess = '';
  guestRequests: SessionGuestRequest[] = [];
  /** Read-only confirmed guest identities for logged-in attendees. */
  memberConfirmedGuests: SessionConfirmedGuest[] = [];
  memberConfirmedGuestsLoading = false;
  private memberConfirmedGuestsRefreshPending = false;
  memberConfirmedGuestsError = '';
  guestRequestsLoading = false;
  guestRequestBusyId: number | null = null;
  guestRequestsLoadedForSession: number | null = null;
  guestCancellationPendingId: number | null = null;
  guestRosterSuccess = '';
  guestRosterError = '';
  private guestRequestsRefreshing = false;
  private guestRequestsRefreshPending = false;
  private participantRosterRefreshing = false;
  private participantRosterRefreshPending = false;

  inviteFriendsLoading = false;
  inviteSendingTo: string | null = null;
  formalInviteSendingTo: string | null = null;
  formalInvitedFriends = new Set<string>();
  inviteFriends: FriendSummary[] = [];
  inviteFeedback = '';
  inviteError = '';
  sharingSession = false;
  cancelSessionConfirmOpen = false;
  cancelSessionWorking = false;
  readonly editableSports = SPORTS_CATALOG;
  private readonly sessionPresetService = inject(SessionPresetService);
  detailsPresets: SessionPreset[] = [];
  detailsPresetsLoading = false;
  detailsPresetId: number | null = null;
  detailsPresetNotice = '';
  private detailsOriginalDraft: typeof this.detailsDraft | null = null;

  private loadDetailsPresets(): void {
    this.detailsPresetsLoading = true;
    this.sessionPresetService.mine().pipe(timeout(10000),
      finalize(() => this.detailsPresetsLoading = false)).subscribe({
      next: presets => { if(this.detailsEditing) this.detailsPresets = presets; },
      error: () => { if(this.detailsEditing) this.detailsPresetNotice = t('createSession.presets.loadError'); }
    });
  }

  /** Apply only editable values. Never copy dates, participants or private credentials. */
  applyDetailsPreset(value: string): void {
    if(!this.detailsEditing || this.detailsSaving || !this.session)return;
    const id = value ? Number(value) : null;
    this.detailsPresetId = id;
    this.detailsError = '';
    this.detailsPresetNotice = '';
    if(id === null) {
      if(this.detailsOriginalDraft) this.detailsDraft = {...this.detailsOriginalDraft};
      return;
    }
    const preset=this.detailsPresets.find(item=>item.id===id);
    if(!preset)return;
    const settings=preset.settings;
    const max=Math.max(this.session.participantCount,Number(settings.maxParticipants));
    if(!Number.isSafeInteger(max) || max<2 || max>100) {
      this.detailsPresetNotice=t('sessionDetail.detailsInvalid');return;
    }
    const canChangeSport=this.canChangeSessionSport();
    this.detailsDraft={
      ...this.detailsDraft,
      sport:canChangeSport && this.editableSports.includes(settings.sport)
        ? settings.sport : this.session.sport,
      maxParticipants:max,
      minParticipants:Math.max(2,Math.min(max,suggestedMinimumPlayers(settings.sport,max))),
      priceAmount:settings.hasPrice ? Number(settings.priceAmount) || 0 : 0,
      city:this.session.venue ? this.session.city : settings.city || '',
      address:this.session.venue ? this.session.address || '' : settings.address || '',
      description:(settings.description || '').slice(0,1000)
    };
    // Date, linked venue and arrival instructions belong to this specific game.
    this.detailsPresetNotice=t('createSession.presets.applied');
  }


  detailsEditing = false;
  detailsSaving = false;
  detailsError = '';
  detailsSuccess = '';
  /** How players pay the organiser, asked as soon as the game has a price. */
  payMethod: PayMethod | null = null;
  payIban = '';
  payIbanHolder = '';
  /** In-app payments (Stripe): offered only when they are switched on. */
  payOnline: { available: boolean; chargesEnabled: boolean } | null = null;
  payPhone = '';
  private payOriginal: { method: string | null; phone: string; iban: string; holder: string } = { method: null, phone: '', iban: '', holder: '' };
  get payDigits(): string { return (this.payPhone || '').replace(/\D/g, '').replace(/^351/, ''); }

  detailsDraft = {
    sport: '', gameDate: '', maxParticipants: 2, minParticipants: 2,
    priceAmount: 0, city: '', address: '', description: '', meetingPointInstructions: ''
  };

  /**
   * The API only permits changing the sport for an independent session with
   * no other confirmed players or waitlist entries. The UI deliberately
   * exposes a conservative subset; the server remains authoritative.
   */
  canChangeSessionSport(): boolean {
    const session = this.session;
    return this.canEditCapacity() && !!session
      && session.participantCount === 1
      && !session.communityId && !session.seasonCommunityId
      && !session.venue && !session.recurrenceSeriesId
      && !session.waitlisted;
  }

  beginDetailsEdit(): void {
    if (!this.canEditCapacity() || this.detailsSaving || !this.session) return;
    const value = new Date(this.session.gameDate);
    const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000);
    this.detailsDraft = {
      sport: this.session.sport, gameDate: local.toISOString().slice(0, 16),
      maxParticipants: this.session.maxParticipants,
      minParticipants: this.minimumToPlay(),
      priceAmount: this.session.priceAmount ?? 0,
      city: this.session.city || '',
      address: this.session.address || '',
      description: this.session.description || '',
      meetingPointInstructions: this.session.meetingPointInstructions || ''
    };
    this.detailsError = '';
    this.detailsSuccess = '';
    this.detailsPresetId = null;
    this.detailsPresetNotice = '';
    this.detailsOriginalDraft = {...this.detailsDraft};
    this.loadDetailsPresets();
    this.loadPaymentMethod(this.session.id);
    this.capacityEditing = false;
    this.meetingPointEditing = false;
    this.detailsEditing = true;
  }

  private loadPaymentMethod(sessionId: number): void {
    let remembered = '';
    try { remembered = localStorage.getItem('jynlo.lastMbwayPhone') || ''; } catch { /* not remembered */ }
    this.payMethod = null;
    this.payPhone = remembered;
    this.payOriginal = { method: null, phone: '', iban: '', holder: '' };
    try { this.payIban = groupIban(localStorage.getItem('jynlo.lastIban')); this.payIbanHolder = localStorage.getItem('jynlo.lastIbanHolder') ?? ''; } catch { /* not remembered */ }
    this.refreshOnlinePayments();
    this.payments.get(sessionId).pipe(timeout(10_000), catchError(() => of(null))).subscribe(current => {
      if (!current || this.sessionId !== sessionId) return;
      const method = current.method === 'MBWAY' || current.method === 'IN_PERSON' || current.method === 'ONLINE' || current.method === 'TRANSFER' ? current.method : null;
      this.payMethod = method;
      if (current.mbwayPhone) this.payPhone = current.mbwayPhone;
      if (current.iban) this.payIban = groupIban(current.iban);
      if (current.ibanHolder) this.payIbanHolder = current.ibanHolder;
      this.payOriginal = { method, phone: current.mbwayPhone || '', iban: current.iban || '', holder: current.ibanHolder || '' };
    });
  }

  private refreshOnlinePayments(): void {
    this.payments.onlineStatus().pipe(timeout(10_000), catchError(() => of(null))).subscribe(st => { this.payOnline = st; });
  }

  /** Stripe's form opens in another tab so the edit is not lost; the status is checked again on return. */
  activateOnlinePayments(): void {
    const win = window.open('', '_blank');
    this.payments.onlineOnboarding('/menu/events/' + (this.sessionId ?? '')).pipe(timeout(20_000)).subscribe({
      next: link => { if (link?.url?.startsWith('https://')) { if (win) win.location.href = link.url; else window.location.href = link.url; } else win?.close(); },
      error: () => { win?.close(); this.detailsError = t('Não foi possível abrir o Stripe. Tenta daqui a pouco.'); }
    });
    window.addEventListener('focus', () => this.refreshOnlinePayments(), { once: true });
  }

  discardDetailsEdit(): void {
    if (this.detailsSaving) return;
    this.detailsEditing = false;
    this.detailsError = '';
    this.detailsPresetId = null;
    this.detailsPresetNotice = '';
    this.detailsOriginalDraft = null;
  }

  saveDetailsEdit(): void {
    if (!this.detailsEditing || !this.canEditCapacity() || !this.sessionId
        || !this.session || this.detailsSaving) return;
    const d = this.detailsDraft;
    // Disabled inputs are not permission boundaries: reject forged drafts
    // before sending requests that the API must refuse.
    if ((d.sport !== this.session.sport && !this.canChangeSessionSport())
        || (this.session.recurrenceSeriesId
            && new Date(d.gameDate).getTime() !== new Date(this.session.gameDate).getTime())
        || (this.session.venue
            && (d.city.trim() !== this.session.city
                || d.address.trim() !== (this.session.address || '')))) {
      this.detailsError = t('sessionDetail.restrictedEdit');
      return;
    }
    const kickoff = new Date(d.gameDate);
    if (!d.gameDate || !Number.isFinite(kickoff.getTime()) || kickoff.getTime() <= Date.now()
        || !Number.isSafeInteger(d.maxParticipants) || d.maxParticipants < 2
        || d.maxParticipants > 100 || !Number.isSafeInteger(d.minParticipants)
        || d.minParticipants < 2 || d.minParticipants > d.maxParticipants
        || d.maxParticipants < this.session.participantCount
        || !Number.isFinite(d.priceAmount) || d.priceAmount < 0
        || Math.abs(Math.round(d.priceAmount * 100) - d.priceAmount * 100) > 0.000001
        || !this.editableSports.includes(d.sport) || !d.city.trim() || !d.address.trim()
        || d.description.length > 1000) {
      this.detailsError = t('sessionDetail.detailsInvalid');
      return;
    }
    // Asked when the price is set or changed; an unchanged price never blocks other edits.
    const charging = d.priceAmount > 0 && (d.priceAmount !== (this.session.priceAmount ?? 0) || !!this.payMethod);
    if (charging && !this.payMethod) { this.detailsError = t('Escolhe como se paga: MB WAY ou em mão.'); return; }
    if (charging && this.payMethod === 'ONLINE' && !this.payOnline?.chargesEnabled) {
      this.detailsError = t('Ativa primeiro os pagamentos na app (conta Stripe) ou escolhe outra forma.'); return;
    }
    if (charging && this.payMethod === 'MBWAY' && !/^9\d{8}$/.test(this.payDigits)) {
      this.detailsError = t('Escreve o número MB WAY com 9 dígitos (ex.: 912 345 678).'); return;
    }
    if (charging && this.payMethod === 'TRANSFER' && (!validIban(this.payIban) || this.payIbanHolder.trim().length < 2)) {
      this.detailsError = t(!validIban(this.payIban) ? 'IBAN inválido. Confirma se o copiaste bem.' : 'Indica o nome do titular da conta.'); return;
    }
    const payPhone = this.payMethod === 'MBWAY' ? this.payDigits : null;
    const payIban = this.payMethod === 'TRANSFER' ? normaliseIban(this.payIban) : null;
    const payHolder = this.payMethod === 'TRANSFER' ? this.payIbanHolder.trim() : null;
    const payChanged = charging && (this.payMethod !== this.payOriginal.method
      || (payPhone ?? '') !== this.payOriginal.phone.replace(/\D/g, '').replace(/^351/, '')
      || (payIban ?? '') !== this.payOriginal.iban || (payHolder ?? '') !== this.payOriginal.holder);
    const payMethod = this.payMethod;
    const id = this.sessionId;
    this.detailsSaving = true;
    this.detailsError = '';
    this.detailsSuccess = '';
    this.sessionService.updateDetails(id, {
      sport: d.sport, gameDate: kickoff.toISOString(),
      maxParticipants: d.maxParticipants,
      minParticipants: d.minParticipants,
      priceAmount: d.priceAmount,
      city: d.city.trim(), address: d.address.trim(),
      description: d.description.trim(), // Explicit empty value clears an existing description.
      meetingPointInstructions: d.meetingPointInstructions.trim() || null
    }).pipe(timeout(12000), finalize(() => this.detailsSaving = false)).subscribe({
      next: detail => {
        if (this.sessionId !== id) return;
        // A background detail fetch started before this save must not
        // overwrite the authoritative response from the edit endpoint.
        ++this.sessionDetailRequestId;
        this.loading = false;
        this.detailRefreshWarning = '';
        this.errorMessage = '';
        this.session = detail;
        this.detailsEditing = false;
        this.detailsSuccess = t('sessionDetail.detailsSaved');
        this.loadSessionParticipants(true);
        if (payChanged && payMethod) {
          // Saved after the price, which the payment method depends on; it can still be changed in Pagamentos.
          this.payments.setMethod(id, payMethod, payPhone, payIban, payHolder).pipe(timeout(10_000)).subscribe({
            error: () => { this.detailsError = t('O jogo foi guardado, mas não foi possível guardar como se paga. Tenta em Pagamentos.'); }
          });
          if (payPhone) { try { localStorage.setItem('jynlo.lastMbwayPhone', payPhone); } catch { /* not remembered */ } }
          if (payIban) { try { localStorage.setItem('jynlo.lastIban', payIban); localStorage.setItem('jynlo.lastIbanHolder', payHolder ?? ''); } catch { /* not remembered */ } }
        }
      },
      error: error => {
        this.detailsError = this.errorFrom(error, t('sessionDetail.detailsSaveError'));
      }
    });
  }

  capacityEditing = false;
  capacityDraft = 0;
  capacitySaving = false;
  capacityError = '';
  capacitySuccess = '';

  canEditCapacity(): boolean {
    if (!this.session || !this.isCreator()
        || (this.session.status !== 'OPEN' && this.session.status !== 'FULL')) return false;
    const kickoff = Date.parse(this.session.gameDate);
    return Number.isFinite(kickoff) && kickoff > Date.now();
  }

  beginCapacityEdit(): void {
    if (!this.canEditCapacity() || this.capacitySaving) return;
    this.capacityDraft = this.session!.maxParticipants;
    this.capacityError = '';
    this.capacitySuccess = '';
    this.capacityEditing = true;
  }

  discardCapacityEdit(): void {
    if (this.capacitySaving) return;
    this.capacityEditing = false;
    this.capacityError = '';
  }

  saveCapacity(): void {
    if (!this.capacityEditing || !this.canEditCapacity() || !this.sessionId
        || this.capacitySaving) return;
    if (!Number.isSafeInteger(this.capacityDraft) || this.capacityDraft < 2
        || this.capacityDraft > 100) {
      this.capacityError = t('sessionDetail.capacityInvalid');
      return;
    }
    if (this.capacityDraft < this.session!.participantCount) {
      this.capacityError = t('sessionDetail.capacityTooSmall');
      return;
    }
    if (this.capacityDraft === this.session!.maxParticipants) {
      this.discardCapacityEdit();
      return;
    }
    const id = this.sessionId;
    this.capacitySaving = true;
    this.capacityError = '';
    this.capacitySuccess = '';
    this.sessionService.updateCapacity(id, this.capacityDraft)
      .pipe(timeout(10_000), finalize(() => this.capacitySaving = false))
      .subscribe({
        next: detail => {
          if (this.sessionId !== id) return;
          // Invalidate detail GETs started before this capacity change was saved.
          ++this.sessionDetailRequestId;
          this.loading = false;
          this.detailRefreshWarning = '';
          this.errorMessage = '';
          this.session = detail;
          this.capacityEditing = false;
          this.capacitySuccess = t('sessionDetail.capacitySaved');
          this.loadSessionParticipants(true);
        },
        error: error => {
          this.capacityError = this.errorFrom(error, t('sessionDetail.capacitySaveError'));
        }
      });
  }

  meetingPointEditing = false;
  meetingPointDraft = '';
  meetingPointSaving = false;
  meetingPointError = '';
  meetingPointSuccess = '';

  /** Edit only future, active sessions owned by the authenticated user. */
  canEditMeetingPoint(): boolean {
    if (!this.session || !this.isCreator()
        || (this.session.status !== 'OPEN' && this.session.status !== 'FULL')) return false;
    const kickoff = Date.parse(this.session.gameDate);
    return Number.isFinite(kickoff) && kickoff > Date.now();
  }

  beginMeetingPointEdit(): void {
    if (!this.canEditMeetingPoint() || this.meetingPointSaving) return;
    this.meetingPointDraft = this.session?.meetingPointInstructions || '';
    this.meetingPointError = '';
    this.meetingPointSuccess = '';
    this.meetingPointEditing = true;
  }

  discardMeetingPointEdit(): void {
    if (this.meetingPointSaving) return;
    this.meetingPointEditing = false;
    this.meetingPointDraft = '';
    this.meetingPointError = '';
  }

  levelSaving = false;
  levelError = '';
  readonly levelOptions = sessionSkillLevelOptions('sessionLevel.ALL');
  levelLabel(level: string | null | undefined): string { return sessionSkillLevelLabel(level); }

  get canEditLevel(): boolean {
    return !!this.session && this.isCreator() && this.gameStillAhead()
      && (this.session.status === 'OPEN' || this.session.status === 'FULL');
  }

  changeLevel(value: string): void {
    if (!this.session || !this.sessionId || this.levelSaving || !this.canEditLevel) return;
    const level = isSessionSkillLevel(value) ? value : null;
    if (level === (this.session.skillLevel ?? null)) return;
    const sessionId = this.sessionId;
    this.levelSaving = true;
    this.levelError = '';
    this.sessionService.updateSkillLevel(sessionId, level)
      .pipe(timeout(10000), finalize(() => this.levelSaving = false))
      .subscribe({
        next: detail => {
          if (this.sessionId !== sessionId || !this.session) return;
          this.session = { ...this.session, skillLevel: detail?.skillLevel ?? level };
        },
        error: () => { this.levelError = t('sessionLevel.saveError'); }
      });
  }

  externalDraft: number | null = null;
  externalSaving = false;
  externalError = '';
  externalSuccess = '';

  saveExternalConfirmations(): void {
    if (!this.session || !this.sessionId || this.externalSaving || !this.canEditLevel) return;
    const count = Number(this.externalDraft ?? this.session.externalConfirmedParticipants ?? 0);
    if (!Number.isInteger(count) || count < 0 || count > 99) {
      this.externalError = t('Indica entre 0 e 99 jogadores.');
      return;
    }
    const sessionId = this.sessionId;
    this.externalSaving = true;
    this.externalError = '';
    this.externalSuccess = '';
    this.sessionService.updateExternalConfirmations(sessionId, count)
      .pipe(timeout(10000), finalize(() => this.externalSaving = false))
      .subscribe({
        next: detail => {
          if (this.sessionId !== sessionId) return;
          ++this.sessionDetailRequestId;
          this.session = detail;
          this.externalDraft = null;
          this.externalSuccess = t('Jogadores confirmados fora da Jynlo atualizados.');
        },
        error: error => {
          this.externalError = this.errorFrom(error, t('Não foi possível guardar. Tenta novamente.'));
        }
      });
  }

  saveMeetingPoint(): void {
    if (!this.meetingPointEditing || !this.canEditMeetingPoint()
        || !this.sessionId || this.meetingPointSaving) return;
    if (this.meetingPointDraft.length > 240
        || /[\u0000-\u001F\u007F]/.test(this.meetingPointDraft)) {
      this.meetingPointError = t('sessionDetail.meetingPointInvalid');
      return;
    }
    const instructions = this.meetingPointDraft.trim() || null;
    if (instructions === (this.session?.meetingPointInstructions || null)) {
      this.discardMeetingPointEdit();
      return;
    }
    const sessionId = this.sessionId;
    this.meetingPointSaving = true;
    this.meetingPointError = '';
    this.meetingPointSuccess = '';
    this.sessionService.updateMeetingPoint(sessionId, instructions)
      .pipe(timeout(10000), finalize(() => this.meetingPointSaving = false))
      .subscribe({
        next: detail => {
          if (this.sessionId !== sessionId) return;
          // The saved meeting point takes precedence over older background GETs.
          ++this.sessionDetailRequestId;
          this.loading = false;
          this.detailRefreshWarning = '';
          this.errorMessage = '';
          this.session = detail;
          this.meetingPointEditing = false;
          this.meetingPointDraft = '';
          this.meetingPointSuccess = t('sessionDetail.meetingPointSaved');
        },
        error: error => {
          this.meetingPointError = this.errorFrom(error, t('sessionDetail.meetingPointSaveError'));
        }
      });
  }

  /** True until kick-off; past games can no longer be cancelled or re-planned. */
  gameStillAhead(): boolean {
    const kickoff = Date.parse(this.session?.gameDate ?? '');
    return Number.isFinite(kickoff) && kickoff > Date.now();
  }

  canCancelOwnSession(): boolean {
    return !!this.session && this.isCreator() && this.gameStillAhead()
      && (this.session.status === 'OPEN' || this.session.status === 'FULL');
  }

  requestCancelOwnSession(): void {
    if (!this.canCancelOwnSession() || this.cancelSessionWorking) return;
    this.cancelSessionConfirmOpen = true;
    this.actionError = '';
  }

  dismissCancelOwnSession(): void {
    if (!this.cancelSessionWorking) this.cancelSessionConfirmOpen = false;
  }

  confirmCancelOwnSession(): void {
    if (!this.canCancelOwnSession() || !this.cancelSessionConfirmOpen
        || this.cancelSessionWorking || !this.sessionId) return;
    this.cancelSessionWorking = true;
    this.actionError = '';
    this.actionSuccess = '';
    this.sessionService.cancel(this.sessionId).pipe(
      timeout(10000), finalize(() => this.cancelSessionWorking = false)
    ).subscribe({
      next: () => {
        if (this.session) this.session = {...this.session, status: 'CANCELLED'};
        this.cancelSessionConfirmOpen = false;
        this.promotionOpen = false;
        this.creationShareDismissed = true;
        this.actionSuccess = t('feedback.sessions.cancelled');
      },
      error: error => {
        this.actionError = this.errorFrom(error, t('feedback.sessions.cancelError'));
      }
    });
  }
  creationShareDismissed = false;
  promotionOpen = false;
  shareFeedback = '';
  manualShareUrl = '';
  chatError = '';
  reliabilityError = '';
  attendanceError = '';
  attendanceSuccess = '';
  participantManagementError = '';
  participantManagementSuccess = '';
  sessionParticipantsError = '';

  joinPassword = '';
  messageBody = '';
  showEmojiPicker = false;
  attachmentAvailable = false;
  attachmentChecking = false;
  attachmentSending = false;
  attachmentDownloadingId: number | null = null;
  attachmentPreviewId: number | null = null;
  attachmentPreviewUrl: string | null = null;
  attachmentFile: File | null = null;
  private attachmentPreviewVersion = 0;
  attachmentFeedback = '';
  private attachmentCheckVersion = 0;
  private readonly maxSessionAttachmentBytes = 5 * 1024 * 1024;

  readonly emojis = ['😀', '😂', '😊', '😍', '🥳', '😎', '😉', '👍', '👏', '🙌', '🔥', '⚽', '🏀', '🎾', '🏓', '💪', '❤️', '✅'];

  sessionId?: number;
  private currentUsername: string | null = null;
  get currentUsernameForChat(): string | null { return this.currentUsername; }
  private pendingJoinScroll = false;
  private pendingChatScroll = false;
  private pendingMembershipScroll = false;
  private pendingMeetingPointScroll = false;
  private readonly jwtHelper = new JwtHelperService();
  private readonly router = inject(Router);
  private readonly sessionCallInjector = inject(Injector);
  private readonly readSync = inject(ChatReadSyncService);
  private readonly payments = inject(SessionPaymentService);
  private readonly zone = inject(NgZone);
  private readonly realtimeSubscriptions = new Subscription();
  readonly typing: ChatTypingTracker;

  readonly stripeFee = stripeFeeExample;
  constructor(
    private route: ActivatedRoute,
    private sessionService: SessionService,
    private communityService: CommunityService,
    private directChatService: DirectChatService,
    private reliabilityService: ReliabilityService,
    private realtimeService: DirectChatRealtimeService,
    private mapSanitizer: DomSanitizer
  ) {
    this.typing = new ChatTypingTracker(realtimeService);
  }


  /** The server is authoritative; UI only avoids offering contact to strangers. */
  canContactSessionMember(username: string | null | undefined): boolean {
    if (!this.session || !username || !this.currentUsername
        || username.toLowerCase() === this.currentUsername.toLowerCase()
        || !['OPEN', 'FULL'].includes(this.session.status)) return false;
    const kickoff = Date.parse(this.session.gameDate ?? '');
    if (!Number.isFinite(kickoff) || Date.now() < kickoff - 7 * 24 * 60 * 60 * 1000
        || Date.now() >= kickoff + 4 * 60 * 60 * 1000) return false;
    // Creating the session alone does not grant contact rights: the backend
    // requires two ACTIVE participation rows in the same session.
    const confirmed = (name: string) => this.sessionParticipants.some(
      participant => participant.username.toLowerCase() === name.toLowerCase());
    return confirmed(this.currentUsername) && confirmed(username);
  }

  contactSessionMember(username: string): void {
    if (!this.canContactSessionMember(username)) return;
    void this.router.navigate(['/menu/messages'], { queryParams: { kind: 'direct', id: username } });
  }

  /** Live provider readiness also controls the buttons on the roster. */
  get sessionCallAvailability$() {
    return this.sessionCallInjector.get(DirectCallClientService).available$;
  }

  get sessionCallState$() {
    return this.sessionCallInjector.get(DirectCallClientService).state$;
  }

  callSessionMember(username: string, media: 'voice' | 'video' = 'voice'): void {
    if (!this.canContactSessionMember(username)) return;
    const calls = this.sessionCallInjector.get(DirectCallClientService);
    if (!calls.available$.value || calls.state$.value) return;
    void calls.start(username, media);
  }

  // Only a known, internal navigation source can change the back destination.
  get backToPath(): string {
    return this.route.snapshot.queryParamMap?.get('from') === 'discover'
      ? '/menu/discover' : '/menu/events';
  }

  get backQueryParams(): { sport: string; city: string; player?: string } | null {
    const params = this.route.snapshot.queryParamMap;
    if (params?.get('from') !== 'discover') return null;
    const player = params.get('player')?.trim();
    return {
      sport: params.get('sport') ?? '',
      city: params.get('city') ?? '',
      ...(player ? { player } : {})
    };
  }

  get backLabelKey(): string {
    return this.backToPath === '/menu/discover'
      ? 'discover.backFromProfile' : 'sessionDetail.back';
  }

  ngOnInit(): void {
    this.pendingJoinScroll = this.route.snapshot.queryParamMap?.get('join') === '1';
    this.pendingChatScroll = this.route.snapshot.queryParamMap?.get('chat') === '1';
    this.pendingMembershipScroll = this.route.snapshot.queryParamMap?.get('membership') === '1';
    this.pendingMeetingPointScroll = this.route.snapshot.queryParamMap?.get('meetingPoint') === '1';
    this.promotionOpen = this.route.snapshot.queryParamMap?.get('promote') === '1';
    this.currentUsername = this.readCurrentUsername();

    // In a lazy-loaded empty child route, the :id may live on the parent snapshot.
    const rawId = this.route.snapshot.paramMap.get('id')
      ?? this.route.parent?.snapshot.paramMap.get('id');
    const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : NaN;
    if (!Number.isSafeInteger(id)) {
      this.errorMessage = t('feedback.session.invalid');
      return;
    }

    this.sessionId = id;
    // Deep links can open the chat right here without leaving the session.
    this.sessionChatOpen = this.pendingChatScroll;
    this.restoreRatingDismissal();
    this.loadSession();
    // Run the clock outside Angular so fixture.whenStable() and browser
    // navigation do not wait forever for a persistent repeating task.
    this.zone.runOutsideAngular(() => {
      this.registrationClockTimer = setInterval(
        () => this.zone.run(() => {
          this.registrationClock = Date.now();
          // Fallback reconcile (every minute): the live channel below refreshes players the moment they change.
          // Silent refresh keeps the roster cards mounted instead of flashing loaders.
          if (Date.now() - this.lastRosterSyncAt >= 55000) { this.lastRosterSyncAt = Date.now(); this.syncVisibleRoster(); }
        }), 15000);
    });
    this.liveRoster?.unsubscribe();
    this.liveRoster = this.sessionLive.watch(id).subscribe(() => {
      if (this.sessionId === id) { this.lastRosterSyncAt = Date.now(); this.refreshVisiblePlayers(true); }
    });
    // Session memories are read-only: quietly reconcile while the page is visible.
    this.zone.runOutsideAngular(() => {
      this.sessionMemoriesRefreshTimer = setInterval(() => {
        if (!document.hidden && this.session?.canSharePublicly === true
            && this.currentUsername && !this.sessionMemoriesPending) {
          this.zone.run(() => this.loadSessionMemories(true, true));
        }
      }, 30000);
    });
    this.realtimeService.connect();

    this.realtimeSubscriptions.add(
      this.realtimeService.sessionMessages$.subscribe(message => {
        if (message.sessionId !== this.sessionId) {
          return;
        }

        this.appendMessageIfMissing(message);
        if (this.chatDeliveryUncertain && this.matchesPendingChatDelivery(message)) {
          this.confirmChatDelivery();
        }
      })
    );

    this.realtimeSubscriptions.add(
      this.realtimeService.connected$.subscribe(connected => {
        this.chatRealtimeConnected = connected;
        if (connected) {
          this.chatEverConnected = true;
          
        }
      })
    );
  }

  /** Read-only automatic reconciliation; never changes or cancels a booking. */
  syncVisibleRoster(): void {
    if (document.hidden || this.loading || !this.session
        || (!this.session.joined && !this.session.waitlisted && !this.isCreator())) return;
    this.loadSession(false);
    if (this.isCreator()) this.loadGuestRequests(true);
  }

  @HostListener('window:focus')
  @HostListener('document:visibilitychange')
  onRosterVisibleAgain(): void {
    this.syncVisibleRoster();
  }

  ngOnDestroy(): void {
    this.liveRoster?.unsubscribe();
    if (this.registrationClockTimer) clearInterval(this.registrationClockTimer);
    if (this.sessionMemoriesRefreshTimer) clearInterval(this.sessionMemoriesRefreshTimer);
    ++this.sessionMemoriesVersion;
    this.sessionMemoriesPending=false;
    ++this.officialSocialScoreVersion;
    this.typing.destroy();
    this.closeSessionAttachmentPreview();
    this.realtimeSubscriptions.unsubscribe();
  }

  ngAfterViewChecked(): void {
    if (this.scrollChatToBottomRequested && this.chatMessageList?.nativeElement) {
      const el = this.chatMessageList.nativeElement;
      el.scrollTop = el.scrollHeight;
      this.scrollChatToBottomRequested = false;
      this.newMessagesPending = 0;
    }
    this.markVisibleMessagesRead();
    if (this.loading || !this.session) {
      return;
    }

    if (this.pendingChatScroll) {
      this.pendingChatScroll = false;
      if (this.canSendChat()) {
        document.getElementById('session-inline-chat')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    if (this.pendingMeetingPointScroll) {
      // Consume exactly once after a successful authorised detail fetch.
      // Outdated alerts may refer to a note that has been removed, or a
      // participant who left. Never focus or scroll to private content then.
      this.pendingMeetingPointScroll = false;
      if (this.session.canSeeExactAddress && this.session.meetingPointInstructions) {
        const meetingPoint = document.getElementById('session-meeting-point');
        if (meetingPoint) {
          meetingPoint.scrollIntoView({ behavior: 'smooth', block: 'center' });
          meetingPoint.focus({ preventScroll: true });
        }
      }
    }

    if (this.pendingMembershipScroll) {
      // A historical promotion notification may be opened after the membership
      // changes again. Only scroll if the current session confirms membership.
      this.pendingMembershipScroll = false;
      if (this.session.joined || this.session.waitlisted) {
        document.getElementById('session-membership')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    if (!this.pendingJoinScroll) {
      return;
    }
    if (!this.canJoinSession()) {
      this.pendingJoinScroll = false;
      return;
    }

    const participation = document.getElementById('session-participation');
    if (participation) {
      this.pendingJoinScroll = false;
      participation.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /** Shortcut from "Preparação do jogo" to the team buttons further down the page. */
  scrollToTeams(): void {
    (document.getElementById('session-team-generator') ?? document.getElementById('session-confirmed-teams'))
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  scrollToParticipants(): void {
    if (!this.session || (!this.session.joined && !this.isCreator())) {
      return;
    }

    document.getElementById('session-participants')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  scrollToParticipation(): void {
    if (!this.canJoinSession()) {
      return;
    }

    document.getElementById('session-participation')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  joinSession(): void {
    if (!this.canJoinSession() || !this.sessionId || this.actionLoading) {
      return;
    }
    if (this.session!.privateGame && !this.joinPassword.trim()) {
      this.actionError = t('feedback.session.privatePassword');
      this.actionSuccess = '';
      return;
    }
    this.actionLoading = true;
    this.actionError = '';
    this.actionSuccess = '';
    this.joinStatusMessage = '';

    this.sessionService.join(this.sessionId, this.joinPassword)
      .pipe(timeout(10_000), finalize(() => this.actionLoading = false))
      .subscribe({
        next: response => {
          // The confirmed POST takes precedence over any detail GET already in flight.
          ++this.sessionDetailRequestId;
          this.loading = false;
          this.detailRefreshWarning = '';
          this.joinPassword = '';
          this.joinOutcomeUnknown = false;
          this.actionSuccess = this.joinSuccessMessage(response);
          // The «Comunidades» badge and «Nas tuas comunidades» stop counting this game.
          this.communityOpenGames?.refresh(true);
          // The POST result is authoritative even if the follow-up details GET fails.
          if (this.session) {
            this.session = {
              ...this.session,
              joined: response.state === 'PARTICIPANT',
              waitlisted: response.state === 'WAITLISTED',
              waitlistPosition: response.state === 'WAITLISTED' ? response.waitlistPosition : null
            };
          }
          this.loadSession(false);
        },
        error: error => {
          if (this.isUncertainJoinError(error)) {
            // Timeout or lost response can follow a successful server-side commit.
            // Block repeat POSTs until a separate GET verifies the actual membership.
            this.joinOutcomeUnknown = true;
            this.joinStatusMessage = t('feedback.session.joinChecking');
            this.verifyJoinOutcome();
          } else {
            this.actionError = this.errorFrom(error, t('feedback.session.joinError'));
          }
        }
      });
  }

  verifyJoinOutcome(): void {
    if (!this.joinOutcomeUnknown || this.joinStatusChecking || !this.sessionId) return;
    this.joinStatusChecking = true;
    this.joinStatusMessage = t('feedback.session.joinChecking');
    this.sessionService.detail(this.sessionId)
      .pipe(timeout(10_000), retry({ count: 1 }),
        finalize(() => this.joinStatusChecking = false))
      .subscribe({
        next: detail => {
          this.session = detail;
          if (detail.joined || detail.waitlisted) {
            this.joinOutcomeUnknown = false;
            this.joinStatusMessage = '';
            this.actionSuccess = this.joinSuccessMessage({
              state: detail.waitlisted ? 'WAITLISTED' : 'PARTICIPANT',
              waitlistPosition: detail.waitlisted ? detail.waitlistPosition : null
            });
            this.actionError = '';
            if (detail.joined) {
              this.loadSessionParticipants();
            }
          } else {
            // A new POST is only possible after a successful verification GET.
            this.joinOutcomeUnknown = false;
            this.joinStatusMessage = t('feedback.session.joinNotConfirmed');
          }
        },
        error: () => {
          // Keep repeat POST disabled until membership can be checked.
          this.joinStatusMessage = t('feedback.session.joinVerificationUnavailable');
        }
      });
  }

  private isUncertainJoinError(error: unknown): boolean {
    if (error instanceof TimeoutError) return true;
    if (error instanceof HttpErrorResponse) {
      return error.status === 0 || error.status === 408 || error.status === 429
        || error.status >= 500;
    }
    // Unknown client failures are not proof the server rolled back the transaction.
    return true;
  }

  leaveSession(): void {
    if (!this.canLeaveSession() || !this.sessionId || this.actionLoading) {
      return;
    }

    const wasWaitlisted = Boolean(this.session?.waitlisted);

    this.actionLoading = true;
    this.actionError = '';
    this.actionSuccess = '';

    this.sessionService.leave(this.sessionId)
      .pipe(
        timeout(10_000),
        finalize(() => this.actionLoading = false)
      )
      .subscribe({
        next: () => {
          // Do not let an older membership snapshot undo a successful cancellation.
          ++this.sessionDetailRequestId;
          this.loading = false;
          this.detailRefreshWarning = '';
          this.actionSuccess = wasWaitlisted
            ? t('feedback.session.leftWaitlist')
            : t('feedback.session.left');
          if (this.session) {
            this.session = { ...this.session, joined: false, waitlisted: false, waitlistPosition: null };
          }
          this.loadSession(false);
        },
        error: error => {
          this.actionError = this.errorFrom(error, t('feedback.session.leaveError'));
        }
      });
  }

  canReviewPostGame(): boolean {
    if (!this.session || !this.isCreator()
        || (this.session.status !== 'OPEN' && this.session.status !== 'FULL')) {
      return false;
    }
    const start = Date.parse(this.session.gameDate);
    return Number.isFinite(start) && start + (2 * 60 * 60 * 1000) <= Date.now();
  }

  canRatePostGame(): boolean {
    if (!this.session?.joined || !this.currentUsername
      || this.session.status === 'CANCELLED'
      || this.session.problemType === 'NOT_OCCURRED') {
      return false;
    }

    // Registration alone does not prove participation. Only confirmed
    // attendees should see the editor; the backend checks the stored
    // attendance timestamp independently before accepting any rating.
    const attended = this.sessionParticipants.some(participant =>
      participant.username.toLowerCase() === this.currentUsername!.toLowerCase()
      && participant.attendanceStatus === 'ATTENDED'
    );
    if (!attended) return false;

    const kickoff = Date.parse(this.session.gameDate);
    return Number.isFinite(kickoff)
      && kickoff + (2 * 60 * 60 * 1000) <= Date.now();
  }

  canRateVenuePostGame(): boolean {
    return this.canRatePostGame() && !!this.session?.venue?.id;
  }

  /** A username is the stable identity exposed by the roster; its id is a participation id. */
  eligibleComplimentPlayers(): SessionParticipant[] {
    if (!this.canRatePostGame() || !this.currentUsername) return [];
    const me = this.currentUsername.toLowerCase();
    return this.sessionParticipants.filter(participant =>
      participant.attendanceStatus === 'ATTENDED'
      && participant.username.toLowerCase() !== me
    );
  }

  canOfferCompliments(): boolean {
    return this.eligibleComplimentPlayers().length > 0;
  }

  toggleCompliments(): void {
    if (!this.canOfferCompliments()) return;
    this.complimentsOpen = !this.complimentsOpen;
    if (this.complimentsOpen) this.loadCompliments();
  }

  loadCompliments(): void {
    if (!this.sessionId || !this.canOfferCompliments() || this.complimentsLoading
        || this.complimentSavingUsername
        || this.complimentsLoadedSessionId === this.sessionId) return;

    const sessionId = this.sessionId;
    this.complimentsLoading = true;
    this.complimentsError = '';
    forkJoin({
      sent: this.sessionService.sentCompliments(sessionId),
      received: this.sessionService.receivedCompliments(sessionId)
    }).pipe(
      timeout(10_000),
      finalize(() => this.complimentsLoading = false)
    ).subscribe({
      next: ({ sent, received }) => {
        if (this.sessionId !== sessionId) return;
        this.complimentsSent = sent;
        this.complimentsReceived = received;
        this.complimentsLoadedSessionId = sessionId;
      },
      error: () => {
        if (this.sessionId === sessionId) {
          this.complimentsError = t('sessionDetail.complimentsLoadError');
        }
      }
    });
  }

  myCompliment(recipientUsername: string): PlayerCompliment | undefined {
    return this.complimentsSent.find(item =>
      item.recipientUsername.toLowerCase() === recipientUsername.toLowerCase());
  }

  complimentLabel(type: PlayerComplimentType): string {
    return t('sessionDetail.compliment.' + type);
  }

  giveCompliment(participant: SessionParticipant, type: PlayerComplimentType): void {
    if (!this.sessionId || !this.complimentsOpen || this.complimentsLoading
        || this.complimentsLoadedSessionId !== this.sessionId
        || this.complimentSavingUsername
        || !this.eligibleComplimentPlayers().some(player =>
          player.username.toLowerCase() === participant.username.toLowerCase())
        || !this.complimentTypes.includes(type)
        || this.myCompliment(participant.username)?.type === type) return;

    const sessionId = this.sessionId;
    this.complimentSavingUsername = participant.username;
    this.complimentsError = '';
    this.complimentsSuccess = '';
    this.sessionService.giveCompliment(sessionId, participant.username, type)
      .pipe(timeout(10_000), finalize(() => this.complimentSavingUsername = null))
      .subscribe({
        next: compliment => {
          if (this.sessionId !== sessionId
              || compliment.recipientUsername.toLowerCase() !== participant.username.toLowerCase()) return;
          this.complimentsSent = [
            ...this.complimentsSent.filter(item =>
              item.recipientUsername.toLowerCase() !== participant.username.toLowerCase()),
            compliment
          ];
          this.complimentsSuccess = t('sessionDetail.complimentsSaved');
        },
        error: () => {
          if (this.sessionId === sessionId) {
            this.complimentsError = t('sessionDetail.complimentsSaveError');
          }
        }
      });
  }

  loadMyVenueRating(): void {
    if (!this.sessionId || !this.canRateVenuePostGame()
      || this.venueRatingLoading || this.venueRatingSaving
      || this.venueRatingLoadedSessionId === this.sessionId) return;

    const sessionId = this.sessionId;
    const venueId = this.session?.venue?.id;
    this.venueRatingLoading = true;
    this.venueRatingError = '';
    this.sessionService.myVenueRating(sessionId)
      .pipe(timeout(10_000), finalize(() => this.venueRatingLoading = false))
      .subscribe({
        next: rating => {
          if (this.sessionId !== sessionId || this.session?.venue?.id !== venueId) return;
          this.venueRatingLoadedSessionId = sessionId;
          this.myVenueScore = rating?.score ?? null;
          this.selectedVenueScore = this.myVenueScore;
          this.venueRatingCollapsedByExisting = this.myVenueScore !== null;
        },
        error: () => {
          this.venueRatingError = t('feedback.venue.ratingLoadError');
        }
      });
  }

  selectVenueScore(score: number): void {
    if (!this.canRateVenuePostGame() || this.venueRatingLoading || this.venueRatingSaving
      || this.venueRatingLoadedSessionId !== this.sessionId
      || !Number.isInteger(score) || score < 1 || score > 5) return;
    this.selectedVenueScore = score;
    this.venueRatingError = '';
    this.venueRatingSuccess = '';
  }

  canSaveVenueRating(): boolean {
    return this.canRateVenuePostGame()
      && !this.venueRatingLoading && !this.venueRatingSaving
      && this.venueRatingLoadedSessionId === this.sessionId
      && this.selectedVenueScore !== null
      && this.selectedVenueScore >= 1 && this.selectedVenueScore <= 5
      && this.selectedVenueScore !== this.myVenueScore;
  }

  saveVenueRating(): void {
    if (!this.sessionId || !this.canSaveVenueRating() || this.selectedVenueScore === null) return;
    const sessionId = this.sessionId;
    const venueId = this.session?.venue?.id;
    const wasRated = this.myVenueScore !== null;
    this.venueRatingSaving = true;
    this.venueRatingError = '';
    this.venueRatingSuccess = '';
    this.sessionService.rateVenue(sessionId, this.selectedVenueScore)
      .pipe(timeout(10_000), finalize(() => this.venueRatingSaving = false))
      .subscribe({
        next: (saved: MyVenueRating) => {
          if (this.sessionId !== sessionId || saved.venueId !== venueId) return;
          this.myVenueScore = saved.score;
          this.selectedVenueScore = saved.score;
          this.venueRatingLoadedSessionId = sessionId;
          this.venueRatingSuccess = t(wasRated
            ? 'feedback.venue.ratingUpdated' : 'feedback.venue.ratingSaved');
        },
        error: () => {
          this.venueRatingError = t('feedback.venue.ratingSaveError');
        }
      });
  }

  dismissVenueRating(): void {
    if (this.venueRatingSaving) return;
    this.venueRatingDismissed = true;
    this.venueRatingError = '';
  }

  reopenVenueRating(): void {
    if (!this.canRateVenuePostGame()) return;
    this.venueRatingDismissed = false;
    this.venueRatingCollapsedByExisting = false;
    this.loadMyVenueRating();
  }

  loadMyOverallRating(): void {
    if (!this.sessionId || !this.canRatePostGame()
      || this.ratingLoading || this.ratingSaving
      || this.ratingLoadedSessionId === this.sessionId) {
      return;
    }
    const sessionId = this.sessionId;
    this.ratingLoading = true;
    this.ratingError = '';
    this.sessionService.myOverallRating(sessionId)
      .pipe(timeout(10_000), finalize(() => this.ratingLoading = false))
      .subscribe({
        next: rating => {
          if (this.sessionId !== sessionId) {
            return;
          }
          this.ratingLoadedSessionId = sessionId;
          this.myOverallScore = rating?.overallScore ?? null;
          this.selectedOverallScore = this.myOverallScore;
          // Keep existing ratings collapsed by default, except when the user
          // explicitly chose to reopen the panel before this response arrived.
          this.ratingCollapsedByExisting =
            this.myOverallScore !== null && !this.ratingReopenedByUser;
        },
        error: () => {
          this.ratingError = t('feedback.session.overallRatingLoadError');
        }
      });
  }

  selectOverallScore(score: number): void {
    if (!this.canRatePostGame() || this.ratingLoading || this.ratingSaving
      || this.ratingLoadedSessionId !== this.sessionId
      || !Number.isInteger(score) || score < 1 || score > 5) {
      return;
    }
    this.selectedOverallScore = score;
    this.ratingError = '';
    this.ratingSuccess = '';
  }

  canSaveOverallRating(): boolean {
    return this.canRatePostGame()
      && !this.ratingLoading && !this.ratingSaving
      && this.ratingLoadedSessionId === this.sessionId
      && this.selectedOverallScore !== null
      && this.selectedOverallScore >= 1 && this.selectedOverallScore <= 5
      && this.selectedOverallScore !== this.myOverallScore;
  }

  saveOverallRating(): void {
    if (!this.sessionId || !this.canSaveOverallRating() || this.selectedOverallScore === null) {
      return;
    }
    const sessionId = this.sessionId;
    const wasRated = this.myOverallScore !== null;
    const score = this.selectedOverallScore;
    this.ratingSaving = true;
    this.ratingError = '';
    this.ratingSuccess = '';

    this.sessionService.rateOverall(sessionId, score)
      .pipe(timeout(10_000), finalize(() => this.ratingSaving = false))
      .subscribe({
        next: (saved: SessionOverallRating) => {
          if (this.sessionId !== sessionId) {
            return;
          }
          this.myOverallScore = saved.overallScore;
          this.selectedOverallScore = saved.overallScore;
          this.ratingLoadedSessionId = sessionId;
          this.ratingSuccess = t(wasRated
            ? 'feedback.session.overallRatingUpdated'
            : 'feedback.session.overallRatingSaved');
        },
        error: () => {
          this.ratingError = t('feedback.session.overallRatingSaveError');
        }
      });
  }

  dismissOverallRating(): void {
    if (this.ratingSaving) {
      return;
    }
    this.ratingDismissed = true;
    this.ratingReopenedByUser = false;
    this.ratingError = '';
    const key = this.ratingDismissalKey();
    if (key) {
      try {
        localStorage.setItem(key, '1');
      } catch {
        // Keep the panel dismissed for this visit if browser storage is unavailable.
      }
    }
  }

  reopenOverallRating(): void {
    if (!this.canRatePostGame()) {
      return;
    }
    this.ratingDismissed = false;
    this.ratingCollapsedByExisting = false;
    this.ratingReopenedByUser = true;
    const key = this.ratingDismissalKey();
    if (key) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Re-opening still works if browser storage is unavailable.
      }
    }
    this.loadMyOverallRating();
  }

  private restoreRatingDismissal(): void {
    const key = this.ratingDismissalKey();
    if (!key) {
      return;
    }
    try {
      this.ratingDismissed = localStorage.getItem(key) === '1';
    } catch {
      this.ratingDismissed = false;
    }
  }

  private ratingDismissalKey(): string | null {
    if (!this.sessionId || !this.currentUsername) {
      return null;
    }
    return 'jynlo.session-rating-dismissed:'
      + encodeURIComponent(this.currentUsername.toLowerCase()) + ':' + this.sessionId;
  }

  openPostGameAttendance(): void {
    if (!this.sessionId || !this.canReviewPostGame() || this.actionLoading) {
      return;
    }
    this.actionLoading = true;
    this.actionError = '';
    this.actionSuccess = '';

    this.sessionService.complete(this.sessionId)
      .pipe(timeout(10_000), finalize(() => this.actionLoading = false))
      .subscribe({
        next: () => {
          this.actionSuccess = t('feedback.session.completed');
          this.showAttendanceManager = true;
          this.loadParticipants();
          this.loadSession(false);
        },
        error: error => {
          this.actionError = this.errorFrom(error, t('feedback.session.completeError'));
        }
      });
  }

  /** Finished games (the "Não aconteceu" button only covers open ones): two taps, no browser dialog. */
  notPlayedConfirm = false;
  canMarkNotPlayed(): boolean {
    return !!this.session && this.isCreator() && this.hasStarted() && this.session.status === 'COMPLETED';
  }
  markNotPlayed(): void {
    if (!this.sessionId || !this.canMarkNotPlayed() || this.actionLoading) return;
    if (!this.notPlayedConfirm) { this.notPlayedConfirm = true; return; }
    this.actionLoading = true;
    this.actionError = '';
    this.sessionService.markNotPlayed(this.sessionId)
      .pipe(timeout(10_000), finalize(() => { this.actionLoading = false; this.notPlayedConfirm = false; }))
      .subscribe({
        next: () => {
          if (this.session) this.session = { ...this.session, status: 'CANCELLED' };
          this.actionSuccess = t('Jogo marcado como não realizado. Já não aparece nas listas.');
        },
        error: (e: unknown) => {
          const status = (e as { status?: number })?.status;
          this.actionError = status === 409
            ? t('Este jogo já tem resultado registado. Apaga a jornada primeiro.')
            : t('Não foi possível marcar o jogo como não realizado.');
        }
      });
  }

  confirmGameDidNotHappen(): void {
    if (!this.sessionId || !this.canReviewPostGame() || this.actionLoading) {
      return;
    }
    this.actionLoading = true;
    this.actionError = '';
    this.actionSuccess = '';

    this.sessionService.reportDidNotOccur(this.sessionId)
      .pipe(timeout(10_000), finalize(() => this.actionLoading = false))
      .subscribe({
        next: () => {
          this.showAttendanceManager = false;
          this.actionSuccess = t('sessionDetail.postGameDidNotHappenSaved');
          this.loadSession(false);
        },
        error: error => {
          this.actionError = this.errorFrom(error, t('feedback.session.problemReportError'));
        }
      });
  }

  toggleProblemReport(): void {
    if (!this.canReportProblem() || this.actionLoading) {
      return;
    }

    this.showProblemReport = !this.showProblemReport;
    if (!this.showProblemReport) {
      this.selectedProblemType = '';
      this.problemDetails = '';
    }
    this.actionError = '';
    this.actionSuccess = '';
  }

  reportProblem(): void {
    if (
      !this.sessionId
      || !this.canReportProblem()
      || this.actionLoading
      || !this.selectedProblemType
    ) {
      return;
    }

    const problemType = this.selectedProblemType;
    const details = this.problemDetails.trim();

    if (details.length > 500) {
      this.actionError = t('feedback.session.problemDetailsLong');
      this.actionSuccess = '';
      return;
    }
    this.actionLoading = true;
    this.actionError = '';
    this.actionSuccess = '';

    this.sessionService.reportProblem(this.sessionId, problemType, details)
      .pipe(
        timeout(10_000),
        finalize(() => this.actionLoading = false)
      )
      .subscribe({
        next: () => {
          this.showProblemReport = false;
          this.selectedProblemType = '';
          this.problemDetails = '';
          this.actionSuccess = t('feedback.session.problemReported');
        },
        error: error => {
          this.actionError = this.errorFrom(error, t('feedback.session.problemReportError'));
        }
      });
  }

  loadSessionParticipants(silent = false): void {
    if (!this.sessionId || !this.session
        || (!this.session.joined && !this.isCreator())) {
      return;
    }
    if (this.participantRosterRefreshing) {
      // A save or manual refresh must not be lost behind an in-flight polling GET.
      if (!silent) this.participantRosterRefreshPending = true;
      return;
    }

    this.participantRosterRefreshing = true;
    const rosterSessionId = this.sessionId;
    if (!silent) {
      this.sessionParticipantsLoading = true;
      this.sessionParticipantsError = '';
    }

    this.sessionService.participants(this.sessionId)
      .pipe(
        timeout(10_000),
        retry({ count: 1 }),
        finalize(() => {
          this.participantRosterRefreshing = false;
          if (!silent) this.sessionParticipantsLoading = false;
          const refreshPending = this.participantRosterRefreshPending;
          this.participantRosterRefreshPending = false;
          if (refreshPending && this.sessionId === rosterSessionId) {
            this.loadSessionParticipants();
          }
        })
      )
      .subscribe({
        next: participants => {
          if (this.sessionId !== rosterSessionId || this.participantRosterRefreshPending) return;
          this.sessionParticipants = participants;
          // Opened from "A minha semana" (Fazer equipas / Chat): scroll there once the page has content.
          const fragment = this.route.snapshot.fragment;
          if (fragment && /^session-[a-z-]+$/.test(fragment) && !this.fragmentScrolled) {
            this.fragmentScrolled = true;
            setTimeout(() => document.getElementById(fragment)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
          }
          // The initial session load runs before the participant roster.
          // Load private rating only after the API confirms actual attendance.
          if (this.canRatePostGame() && !this.ratingDismissed) {
            this.loadMyOverallRating();
          }
          if (this.canRateVenuePostGame() && !this.venueRatingDismissed) {
            this.loadMyVenueRating();
          }
          if (this.isCreator()) {
            this.participants = participants;
          }
          this.teamAParticipants = participants.filter(participant => participant.teamCode === 'A');
          this.teamBParticipants = participants.filter(participant => participant.teamCode === 'B');
          this.confirmedTeams = this.teamAParticipants.length > 0 || this.teamBParticipants.length > 0;
        },
        error: error => {
          if (this.sessionId !== rosterSessionId || this.participantRosterRefreshPending) return;
          // A temporary background network error must not erase the last valid roster.
          if (silent) return;
          this.sessionParticipants = [];
          this.teamAParticipants = [];
          this.teamBParticipants = [];
          this.confirmedTeams = false;
          this.sessionParticipantsError = this.errorFrom(
            error,
            t('feedback.session.participantsError')
          );
        }
      });
  }

  loadParticipants(): void {
    if (!this.sessionId || !this.isCreator() || this.participantsLoading || this.attendanceBulkUpdating) {
      return;
    }

    this.participantsLoading = true;
    this.attendanceError = '';

    this.sessionService.participants(this.sessionId)
      .pipe(
        timeout(10_000),
        retry({ count: 1 }),
        finalize(() => this.participantsLoading = false)
      )
      .subscribe({
        next: participants => {
          this.participants = participants;
          this.loadFutureExclusionStatuses(participants);
        },
        error: error => {
          this.participants = [];
          this.attendanceError = this.errorFrom(
            error,
            t('feedback.session.participantsError')
          );
        }
      });
  }

  recordAttendance(participant: SessionParticipant, status: 'ATTENDED' | 'NO_SHOW'): void {
    if (!this.sessionId || !this.isCreator() || this.attendanceUpdatingId !== null
      || this.attendanceBulkUpdating || this.futureExclusionUpdatingId !== null) {
      return;
    }

    if (!this.canRecordAttendance()) {
      this.attendanceError = t('feedback.session.attendanceTooEarly');
      this.attendanceSuccess = '';
      return;
    }

    this.attendanceUpdatingId = participant.id;
    this.attendanceError = '';
    this.attendanceSuccess = '';

    this.reliabilityService.recordAttendance(this.sessionId, participant.id, status)
      .pipe(
        timeout(10_000),
        finalize(() => this.attendanceUpdatingId = null)
      )
      .subscribe({
        next: () => {
          participant.attendanceStatus = status;
          this.attendanceSuccess = status === 'ATTENDED'
            ? t('feedback.session.present', { username: participant.username })
            : t('feedback.session.absent', { username: participant.username });
        },
        error: error => {
          this.attendanceError = this.errorFrom(
            error,
            t('feedback.session.attendanceError')
          );
        }
      });
  }

  hasRecordedNoShows(): boolean {
    return this.participants.some(participant => participant.attendanceStatus === 'NO_SHOW');
  }

  canConfirmPendingAttendance(): boolean {
    return this.isCreator()
      && this.canRecordAttendance()
      && !this.participantsLoading
      && !this.attendanceBulkUpdating
      && this.attendanceUpdatingId === null
      && this.removeLoadingId === null
      && this.futureExclusionUpdatingId === null
      && this.participants.some(participant => participant.attendanceStatus === 'PENDING');
  }

  confirmPendingAttendance(): void {
    if (!this.sessionId || !this.canConfirmPendingAttendance()) {
      return;
    }
    const pending = this.participants.filter(participant => participant.attendanceStatus === 'PENDING');
    const sessionId = this.sessionId;
    this.attendanceBulkUpdating = true;
    this.attendanceError = '';
    this.attendanceSuccess = '';

    from(pending).pipe(
      concatMap(participant => this.reliabilityService.recordAttendance(
        sessionId, participant.id, 'ATTENDED'
      ).pipe(
        timeout(10_000),
        map(() => {
          participant.attendanceStatus = 'ATTENDED';
          return true;
        }),
        catchError(() => of(false))
      )),
      toArray(),
      finalize(() => this.attendanceBulkUpdating = false)
    ).subscribe(results => {
      const confirmed = results.filter(Boolean).length;
      if (confirmed > 0) {
        this.attendanceSuccess = t('feedback.session.bulkAttendanceSuccess', { count: confirmed });
      }
      if (confirmed !== pending.length) {
        this.attendanceError = t('feedback.session.bulkAttendancePartial', {
          confirmed, total: pending.length
        });
      }
    });
  }

  private loadFutureExclusionStatuses(participants: SessionParticipant[]): void {
    if (!this.sessionId || !this.isCreator()) {
      return;
    }
    const sessionId = this.sessionId;
    this.futureExclusions = {};

    // Bounded concurrency: query only the participants, without a request for every render.
    from(participants.filter(participant => this.canRemoveParticipant(participant))).pipe(
      mergeMap(participant => this.sessionService.futureExclusionStatus(sessionId, participant.id).pipe(
        timeout(10_000),
        map(response => ({ id: participant.id, excluded: response.excluded as boolean | null })),
        catchError(() => of({ id: participant.id, excluded: null }))
      ), 4),
      toArray()
    ).subscribe(statuses => {
      if (this.sessionId !== sessionId) {
        return;
      }
      for (const result of statuses) {
        this.futureExclusions[result.id] = result.excluded;
      }
    });
  }

  availableFutureExclusionReasons(participant: SessionParticipant): OrganizerExclusionReason[] {
    return this.futureExclusionReasons.filter(reason =>
      reason !== 'NO_SHOW' || participant.attendanceStatus === 'NO_SHOW'
    );
  }

  chooseFutureExclusionReason(participant: SessionParticipant, value: string): void {
    if (this.pendingFutureExclusionId !== participant.id
      || this.futureExclusionUpdatingId !== null) return;
    const selected = value as OrganizerExclusionReason;
    this.pendingFutureExclusionReason =
      this.availableFutureExclusionReasons(participant).includes(selected) ? selected : '';
  }

  requestFutureExclusion(participant: SessionParticipant): void {
    if (!this.isCreator() || !this.canRemoveParticipant(participant)
      || this.futureExclusions[participant.id] !== false
      || this.futureExclusionUpdatingId !== null) {
      return;
    }
    this.pendingFutureExclusionId = participant.id;
    this.pendingFutureExclusionReason = '';
    this.participantManagementError = '';
    this.participantManagementSuccess = '';
  }

  cancelFutureExclusion(): void {
    if (this.futureExclusionUpdatingId === null) {
      this.pendingFutureExclusionId = null;
      this.pendingFutureExclusionReason = '';
    }
  }

  confirmFutureExclusion(participant: SessionParticipant): void {
    if (!this.sessionId || !this.isCreator() || !this.canRemoveParticipant(participant)
      || !this.pendingFutureExclusionReason
      || !this.availableFutureExclusionReasons(participant).includes(this.pendingFutureExclusionReason)
      || this.pendingFutureExclusionId !== participant.id
      || this.futureExclusions[participant.id] !== false
      || this.futureExclusionUpdatingId !== null || this.attendanceUpdatingId !== null
      || this.attendanceBulkUpdating || this.removeLoadingId !== null) {
      return;
    }
    this.futureExclusionUpdatingId = participant.id;
    this.participantManagementError = '';
    this.sessionService.excludeFromFutureSessions(this.sessionId, participant.id, this.pendingFutureExclusionReason as OrganizerExclusionReason)
      .pipe(timeout(10_000), finalize(() => this.futureExclusionUpdatingId = null))
      .subscribe({
        next: result => {
          this.futureExclusions[participant.id] = result.excluded;
          this.pendingFutureExclusionId = null;
          this.pendingFutureExclusionReason = '';
          this.participantManagementSuccess =
            t('feedback.session.futureExclusionSaved', { username: participant.username });
        },
        error: error => this.participantManagementError =
          this.errorFrom(error, t('feedback.session.futureExclusionError'))
      });
  }

  allowFutureSessions(participant: SessionParticipant): void {
    if (!this.sessionId || !this.isCreator() || !this.canRemoveParticipant(participant)
      || this.futureExclusions[participant.id] !== true
      || this.futureExclusionUpdatingId !== null || this.attendanceUpdatingId !== null
      || this.attendanceBulkUpdating || this.removeLoadingId !== null) {
      return;
    }
    this.futureExclusionUpdatingId = participant.id;
    this.participantManagementError = '';
    this.sessionService.allowFutureSessions(this.sessionId, participant.id)
      .pipe(timeout(10_000), finalize(() => this.futureExclusionUpdatingId = null))
      .subscribe({
        next: result => {
          this.futureExclusions[participant.id] = result.excluded;
          this.participantManagementSuccess =
            t('feedback.session.futureExclusionRemoved', { username: participant.username });
        },
        error: error => this.participantManagementError =
          this.errorFrom(error, t('feedback.session.futureExclusionError'))
      });
  }

  /** Only another registered player can be removed; the owner keeps organiser control. */
  canCancelRegisteredPresence(participant: SessionParticipant): boolean {
    return this.isCreator()
      && !!this.session
      && (this.session.status === 'OPEN' || this.session.status === 'FULL')
      && this.canRemoveParticipant(participant);
  }

  minimumToPlay(): number {
    if (!this.session) return 0;
    const minimum = this.session.minParticipants;
    return Number.isSafeInteger(minimum) && minimum! >= 2
      && minimum! <= this.session.maxParticipants
      ? minimum! : suggestedMinimumPlayers(this.session.sport, this.session.maxParticipants);
  }

  visibleConfirmedForMinimum(): number {
    return this.session?.participantCount ?? 0;
  }

  MathMax(a: number, b: number): number {
    return Math.max(a, b);
  }

  canRemoveParticipant(participant: SessionParticipant): boolean {
    if (!this.session?.creatorUsername) {
      return false;
    }

    return participant.username.toLowerCase() !== this.session.creatorUsername.toLowerCase();
  }

  requestRemoveParticipant(participant: SessionParticipant): void {
    if (!this.canRemoveParticipant(participant) || this.removeLoadingId !== null
      || this.attendanceBulkUpdating || this.futureExclusionUpdatingId !== null) {
      return;
    }

    this.pendingRemovalId = participant.id;
    this.participantManagementError = '';
    this.participantManagementSuccess = '';
  }

  cancelRemoveParticipant(): void {
    if (this.removeLoadingId !== null) {
      return;
    }

    this.pendingRemovalId = null;
  }

  confirmRemoveParticipant(participant: SessionParticipant): void {
    if (
      !this.sessionId
      || !this.isCreator()
      || !this.canRemoveParticipant(participant)
      || this.pendingRemovalId !== participant.id
      || this.removeLoadingId !== null
      || this.attendanceBulkUpdating
      || this.futureExclusionUpdatingId !== null
    ) {
      return;
    }

    this.removeLoadingId = participant.id;
    this.participantManagementError = '';
    this.participantManagementSuccess = '';

    this.sessionService.removeParticipant(this.sessionId, participant.id)
      .pipe(
        timeout(10_000),
        finalize(() => this.removeLoadingId = null)
      )
      .subscribe({
        next: () => {
          this.pendingRemovalId = null;
          this.sessionParticipants = this.sessionParticipants.filter(item => item.id !== participant.id);
          this.participants = this.participants.filter(item => item.id !== participant.id);
          this.teamAParticipants = this.teamAParticipants.filter(item => item.id !== participant.id);
          this.teamBParticipants = this.teamBParticipants.filter(item => item.id !== participant.id);
          this.confirmedTeams = this.teamAParticipants.length > 0 || this.teamBParticipants.length > 0;
          this.participantManagementSuccess =
            t('feedback.session.removed', { username: participant.username });
          this.loadSession(false);
        },
        error: error => {
          this.participantManagementError = this.errorFrom(
            error,
            t('feedback.session.removeError')
          );
        }
      });
  }

  attendanceLabel(status: string): string {
    switch (status) {
      case 'ATTENDED':
        return t('status.attended');
      case 'NO_SHOW':
        return t('status.noShow');
      case 'LATE_CANCELLED':
        return t('status.lateCancelShort');
      default:
        return appTranslate('Por marcar');
    }
  }

  toggleAttendanceManager(): void {
    if (!this.isCreator() || !this.canRecordAttendance() || this.attendanceBulkUpdating) {
      return;
    }

    this.showAttendanceManager = !this.showAttendanceManager;
    if (this.showAttendanceManager) {
      this.loadParticipants();
    }
  }

  canRecordAttendance(): boolean {
    if (!this.session?.gameDate || this.session.status === 'CANCELLED') {
      return false;
    }

    const attendanceAvailableAt =
      new Date(this.session.gameDate).getTime() + (30 * 60 * 1000);

    return attendanceAvailableAt <= Date.now();
  }

  @HostListener('window:scroll')
  @HostListener('window:focus')
  @HostListener('document:visibilitychange')
  onSessionChatScroll(): void {
    if (this.isNearChatBottom()) this.newMessagesPending = 0;
    this.markVisibleMessagesRead();
  }

  jumpToLatestMessages(): void {
    const log = this.chatMessageList?.nativeElement;
    if (!log) return;
    log.scrollTop = log.scrollHeight;
    this.newMessagesPending = 0;
    this.markVisibleMessagesRead();
  }

  private markVisibleMessagesRead(): void {
    // Never acknowledge messages until the inline chat is actually visible.
    if (!this.sessionChatOpen || !this.chatMessageList?.nativeElement
        || !this.sessionId || !this.canSendChat()
        || this.chatLoading || this.chatError || this.messages.length === 0) return;
    const highestId = this.messages.reduce((max, message) => Math.max(max, message.id), 0);
    this.readSync.markVisible('session', this.sessionId,
      highestId, this.chatMessageList?.nativeElement);
  }

  private isNearChatBottom(): boolean {
    const el = this.chatMessageList?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  toggleInlineSessionChat(): void {
    if (!this.canSendChat()) return;
    this.sessionChatOpen = !this.sessionChatOpen;
    this.typing.stop();
    // The open chat is the Messages conversation of this game (app-messages-center).
    if (!this.sessionChatOpen) {
      ++this.attachmentCheckVersion;
      this.attachmentAvailable = false;
      this.attachmentFile = null;
      this.closeSessionAttachmentPreview();
      this.attachmentFeedback = '';
      this.showEmojiPicker = false;
      this.replyingToSessionMessage = null;
    }
  }

  refreshMessages(showLoading = true): void {
    if (!this.sessionId || !this.canSendChat() || this.chatLoading) {
      return;
    }

    if (showLoading) {
      this.chatLoading = true;
    }
    this.chatError = '';

    this.sessionService.messages(this.sessionId)
      .pipe(
        timeout(10_000),
        retry({ count: 1 }),
        finalize(() => {
          if (showLoading) {
            this.chatLoading = false;
          }
        })
      )
      .subscribe({
        next: messages => {
          // A websocket event may arrive while HTTP is still in flight.
          const follow = this.messages.length === 0 || this.isNearChatBottom();
          this.messages = this.sortedMessages([
            ...this.messages.filter(existing => !messages.some(incoming => incoming.id === existing.id)),
            ...messages
          ]);
          if (follow) this.scrollChatToBottomRequested = true;
          if (this.chatDeliveryUncertain &&
              this.messages.some(message => this.matchesPendingChatDelivery(message))) {
            this.confirmChatDelivery();
          }
        },
        error: error => {
          this.chatError = this.errorFrom(error, t('feedback.session.chatLoadError'));
        }
      });
  }

  replyToSessionMessage(message: SessionMessage): void {
    if (!this.canSendChat() || this.messageSending || this.chatDeliveryUncertain) return;
    this.replyingToSessionMessage = message;
    this.sessionComposer?.nativeElement.focus({ preventScroll: true });
  }

  cancelSessionReply(): void {
    if (!this.messageSending && !this.chatDeliveryUncertain) this.replyingToSessionMessage = null;
  }

  refreshAttachmentAvailability(): void {
    if (!this.sessionId || !this.canSendChat()) {
      this.attachmentAvailable = false;
      return;
    }
    const sessionId = this.sessionId;
    const version = ++this.attachmentCheckVersion;
    this.attachmentChecking = true;
    this.attachmentAvailable = false;
    this.sessionService.attachmentsAvailable(sessionId).pipe(timeout(8_000)).subscribe({
      next: result => {
        if (version !== this.attachmentCheckVersion || this.sessionId !== sessionId
            || !this.canSendChat()) return;
        this.attachmentChecking = false;
        this.attachmentAvailable = result?.available === true;
      },
      error: () => {
        if (version !== this.attachmentCheckVersion || this.sessionId !== sessionId) return;
        this.attachmentChecking = false;
        this.attachmentAvailable = false;
      }
    });
  }

  chooseSessionAttachment(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    input.value = '';
    if (!file) return;
    this.selectSessionAttachment(file);
  }

  onSessionChatPaste(event: ClipboardEvent): void {
    if (!this.attachmentAvailable || !this.canSendChat()) return;
    const file = Array.from(event.clipboardData?.files ?? [])
      .find(item => item.type.startsWith('image/'));
    if (!file) return; // Keep ordinary text paste unchanged.
    event.preventDefault();
    this.selectSessionAttachment(file);
  }

  private selectSessionAttachment(file: File): void {
    if (!this.canSendChat() || !this.attachmentAvailable || this.messageSending
        || this.attachmentSending || this.chatDeliveryUncertain) return;
    if (file.size === 0 || file.size > this.maxSessionAttachmentBytes) {
      this.attachmentFeedback = 'O ficheiro deve ter entre 1 byte e 5 MB.';
      this.attachmentFile = null;
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'application/pdf', 'audio/webm', 'audio/ogg'];
    if (!allowed.includes(file.type.toLowerCase())) {
      this.attachmentFeedback = appTranslate('Formato não suportado. Usa imagem, PDF ou áudio WebM/Ogg.');
      this.attachmentFile = null;
      return;
    }
    this.attachmentFile = file;
    this.attachmentFeedback = '';
  }

  clearSessionAttachment(): void {
    if (!this.attachmentSending) this.attachmentFile = null;
  }

  sendSessionAttachment(): void {
    if (!this.sessionId || !this.canSendChat() || !this.attachmentAvailable
        || !this.attachmentFile || this.attachmentSending || this.messageSending
        || this.chatDeliveryUncertain) return;
    const file = this.attachmentFile;
    const sessionId = this.sessionId;
    const body = this.messageBody.trim();
    if (body.length > 2000) {
      this.attachmentFeedback = t('feedback.chat.messageLong');
      return;
    }
    this.typing.stop();
    this.attachmentSending = true;
    this.attachmentFeedback = '';
    this.sessionService.sendAttachment(sessionId, file, body,
      this.replyingToSessionMessage?.id).pipe(timeout(30_000)).subscribe({
      next: message => {
        this.attachmentSending = false;
        if (this.sessionId !== sessionId) return;
        this.appendMessageIfMissing(message);
        this.attachmentFile = null;
        this.messageBody = '';
        this.replyingToSessionMessage = null;
        this.scrollChatToBottomRequested = true;
      },
      error: error => {
        this.attachmentSending = false;
        if (this.sessionId !== sessionId) return;
        if (this.isUncertainChatSendError(error)) {
          // The server may have accepted the upload before the response was lost.
          // Never automatically post the same attachment twice.
          this.attachmentFile = null;
          this.attachmentFeedback = appTranslate('Não foi possível confirmar o envio. Atualiza o chat antes de tentares novamente.');
          this.refreshMessages(false);
        } else {
          this.attachmentFeedback = this.errorFrom(error, appTranslate('Não foi possível enviar o anexo.'));
          if (error instanceof HttpErrorResponse && [403, 409, 503].includes(error.status)) {
            this.attachmentAvailable = false;
          }
        }
      }
    });
  }

  previewSessionAttachment(message: SessionMessage): void {
    if (!this.sessionId || !this.canSendChat() || !message.attachmentName
        || !message.attachmentMimeType?.startsWith('image/')
        || message.deletedAt || this.attachmentDownloadingId !== null) return;
    if (this.attachmentPreviewId === message.id && this.attachmentPreviewUrl) {
      this.closeSessionAttachmentPreview();
      return;
    }
    this.closeSessionAttachmentPreview();
    const sessionId = this.sessionId;
    const version = ++this.attachmentPreviewVersion;
    this.attachmentDownloadingId = message.id;
    this.attachmentFeedback = '';
    this.sessionService.downloadAttachment(sessionId, message.id)
      .pipe(timeout(30_000)).subscribe({
        next: blob => {
          this.attachmentDownloadingId = null;
          if (version !== this.attachmentPreviewVersion
              || this.sessionId !== sessionId || !this.canSendChat()) return;
          // The server must supply the requested image type; never render HTML/SVG.
          if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(blob.type)) {
            this.attachmentFeedback = appTranslate('Não foi possível pré-visualizar esta imagem.');
            return;
          }
          this.attachmentPreviewUrl = URL.createObjectURL(blob);
          this.attachmentPreviewId = message.id;
        },
        error: error => {
          this.attachmentDownloadingId = null;
          if (version === this.attachmentPreviewVersion && this.sessionId === sessionId) {
            this.attachmentFeedback = this.errorFrom(error, appTranslate('Não foi possível abrir a imagem.'));
          }
        }
      });
  }

  closeSessionAttachmentPreview(): void {
    ++this.attachmentPreviewVersion;
    if (this.attachmentPreviewUrl) URL.revokeObjectURL(this.attachmentPreviewUrl);
    this.attachmentPreviewUrl = null;
    this.attachmentPreviewId = null;
  }

  downloadSessionAttachment(message: SessionMessage): void {
    if (!this.sessionId || !this.canSendChat() || !message.attachmentName
        || message.deletedAt || this.attachmentDownloadingId !== null) return;
    const sessionId = this.sessionId;
    this.attachmentDownloadingId = message.id;
    this.attachmentFeedback = '';
    this.sessionService.downloadAttachment(sessionId, message.id)
      .pipe(timeout(30_000)).subscribe({
        next: blob => {
          this.attachmentDownloadingId = null;
          if (this.sessionId !== sessionId || !this.canSendChat()) return;
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = message.attachmentName || 'anexo';
          anchor.click();
          // Revoking on a later task lets the browser start the download.
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
        error: error => {
          this.attachmentDownloadingId = null;
          if (this.sessionId === sessionId) {
            this.attachmentFeedback = this.errorFrom(error, appTranslate('Não foi possível descarregar o anexo.'));
          }
        }
      });
  }

  sendMessage(): void {
    this.typing.stop();
    const body = this.messageBody.trim();

    if (!this.sessionId || !this.canSendChat() || this.messageSending
        || this.attachmentSending || this.chatDeliveryUncertain) {
      return;
    }

    if (!body) {
      this.chatError = t('feedback.chat.writeFirst');
      return;
    }

    if (body.length > 2000) {
      this.chatError = t('feedback.chat.messageLong');
      return;
    }

    this.messageSending = true;
    this.chatError = '';
    const replyId = this.replyingToSessionMessage?.id ?? null;
    this.sessionComposer?.nativeElement.focus({ preventScroll: true });
    const pending = {
      text: body, replyToMessageId: replyId,
      knownIds: new Set(this.messages.map(message => message.id)),
      startedAt: Date.now()
    };

    const send = replyId
      ? this.sessionService.postMessage(this.sessionId, body, replyId)
      : this.sessionService.postMessage(this.sessionId, body);
    send.pipe(
        timeout(10_000),
        finalize(() => this.messageSending = false)
      )
      .subscribe({
        next: message => {
          this.appendMessageIfMissing(message);
          this.messageBody = '';
          this.replyingToSessionMessage = null;
          this.showEmojiPicker = false;
          this.chatDeliveryUncertain = false;
          this.pendingChatDelivery = undefined;
          this.scrollChatToBottomRequested = true;
        },
        error: error => {
          if (this.isUncertainChatSendError(error)) {
            // Timeout / dropped response can occur after a committed POST.
            // Keep the draft and do not automatically issue another POST.
            this.pendingChatDelivery = pending;
            this.chatDeliveryUncertain = true;
            this.chatError = t('chat.sendUncertain');
            this.verifyChatDelivery();
          } else {
            this.chatError = this.errorFrom(error, t('feedback.chat.sendError'));
          }
        }
      });
  }

  verifyChatDelivery(): void {
    if (!this.chatDeliveryUncertain || this.chatDeliveryChecking
        || !this.pendingChatDelivery || !this.sessionId || !this.canAccessChat()) return;
    const existing = this.messages.find(message => this.matchesPendingChatDelivery(message));
    if (existing) {
      this.confirmChatDelivery();
      return;
    }
    this.chatDeliveryChecking = true;
    this.sessionService.messages(this.sessionId)
      .pipe(timeout(10_000), finalize(() => this.chatDeliveryChecking = false))
      .subscribe({
        next: messages => {
          const follow = this.isNearChatBottom();
          this.messages = this.sortedMessages([
            ...this.messages.filter(existing => !messages.some(incoming => incoming.id === existing.id)),
            ...messages
          ]);
          if (follow) this.scrollChatToBottomRequested = true;
          if (this.messages.some(message => this.matchesPendingChatDelivery(message))) {
            this.confirmChatDelivery();
          } else {
            this.chatError = t('chat.sendUnconfirmed');
          }
        },
        error: () => { this.chatError = t('chat.verifyUnavailable'); }
      });
  }

  resumeChatAfterUncertainSend(): void {
    if (this.chatDeliveryChecking) return;
    this.pendingChatDelivery = undefined;
    this.chatDeliveryUncertain = false;
    this.chatError = t('chat.sendRetryWarning');
  }

  private confirmChatDelivery(): void {
    this.pendingChatDelivery = undefined;
    this.chatDeliveryUncertain = false;
    this.messageBody = '';
    this.replyingToSessionMessage = null;
    this.chatError = '';
    this.scrollChatToBottomRequested = true;
  }

  private matchesPendingChatDelivery(message: SessionMessage): boolean {
    const pending = this.pendingChatDelivery;
    if (!pending || pending.knownIds.has(message.id)
        || !this.sessionId || message.sessionId !== this.sessionId
        || !this.isOwnMessage(message) || message.body !== pending.text) return false;
    const sentAt = Date.parse(message.createdAt);
    return Number.isFinite(sentAt) && sentAt >= pending.startedAt - 60_000
      && (message.replyToMessageId ?? null) === pending.replyToMessageId;
  }

  private isUncertainChatSendError(error: unknown): boolean {
    if (error instanceof TimeoutError) return true;
    if (error instanceof HttpErrorResponse) {
      return error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500;
    }
    return true;
  }

  onTypingInput(): void {
    if (this.sessionId != null) this.typing.input('session', this.sessionId,
      this.messageBody, this.canSendChat() && !this.messageSending && !this.chatDeliveryUncertain);
  }

  onChatEnter(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.shiftKey || keyboardEvent.isComposing || keyboardEvent.keyCode === 229) {
      return;
    }

    keyboardEvent.preventDefault();
    this.sendMessage();
  }

  toggleEmojiPicker(): void {
    this.showEmojiPicker = !this.showEmojiPicker;
  }

  addEmoji(emoji: string): void {
    if (this.messageBody.length + emoji.length <= 2000) {
      this.messageBody += emoji;
      this.showEmojiPicker = false;
    }
  }

  dayLabelAt(index: number): string {
    const current = this.messages[index];
    return current ? chatDaySeparator(current.createdAt,
      index > 0 ? this.messages[index - 1].createdAt : null) : '';
  }

  continuesGroupAt(index: number): boolean {
    if (index <= 0) return false;
    const current = this.messages[index], before = this.messages[index - 1];
    return chatContinuesGroup(current.senderUsername, current.createdAt,
      before.senderUsername, before.createdAt);
  }

  messageDate(message: SessionMessage): string {
    if (!message.createdAt) {
      return '';
    }

    const parsed = Date.parse(message.createdAt);
    if (Number.isNaN(parsed)) {
      return message.createdAt;
    }

    return this.messageDateFormatter.format(new Date(parsed));
  }

  private appendMessageIfMissing(message: SessionMessage): void {
    if (this.messages.some(existing => existing.id === message.id)) {
      return;
    }

    const follow = this.isNearChatBottom() || this.isOwnMessage(message);
    this.messages = this.sortedMessages([...this.messages, message]);
    if (follow) {
      this.newMessagesPending = 0;
      this.scrollChatToBottomRequested = true;
    } else {
      this.newMessagesPending++;
    }
  }

  private sortedMessages(messages: SessionMessage[]): SessionMessage[] {
    return [...messages].sort((a, b) => {
      const aTime = Date.parse(a.createdAt || '') || 0;
      const bTime = Date.parse(b.createdAt || '') || 0;
      return aTime - bTime;
    });
  }

  canAccessChat(): boolean {
    return Boolean(this.session?.joined || this.isCreator());
  }

  canSendChat(): boolean {
    if (!this.canAccessChat() || !this.session
        || this.session.status === 'COMPLETED'
        || this.session.status === 'CANCELLED'
        || this.session.problemType === 'NOT_OCCURRED') {
      return false;
    }

    // No session chat from kick-off onward.
    const kickoff = Date.parse(this.session.gameDate);
    return Number.isFinite(kickoff) && Date.now() < kickoff;
  }

  isOwnMessage(message: SessionMessage): boolean {
    return Boolean(
      this.currentUsername
      && message.senderUsername.toLowerCase() === this.currentUsername.toLowerCase()
    );
  }

  /** "Jogar outra vez": same sport, city and time next week, then invite the same players. */
  teamsShareBusy = false;
  teamsShareError = '';

  /** Opens WhatsApp with a link to the teams page (game details and both teams, no account needed). */
  shareTeamsOnWhatsApp(): void {
    const session = this.session;
    if (!session || this.teamsShareBusy) return;
    // Open the window now (inside the click) so pop-up blockers allow it; fill the address when the link arrives.
    const win = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    this.teamsShareBusy = true;
    this.teamsShareError = '';
    this.sessionService.shareTeams(session.id)
      .pipe(timeout(10_000), finalize(() => { this.teamsShareBusy = false; }))
      .subscribe({
        next: link => {
          const when = session.gameDate ? new Date(session.gameDate).toLocaleString(appLocale(),
            { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
          const text = t('Equipas para o jogo de {{sport}} · {{when}}', { sport: session.sport || '', when })
            + '\n' + location.origin + link.path;
          const url = 'https://wa.me/?text=' + encodeURIComponent(text);
          if (win) win.location.href = url; else location.href = url;
        },
        error: error => {
          win?.close();
          this.teamsShareError = error?.error?.message || t('Não foi possível criar o link das equipas.');
        }
      });
  }

  repeatParams(): Record<string, string | number> {
    const session = this.session;
    if (!session) return {};
    const params: Record<string, string | number> = { repeatFrom: session.id };
    if (session.sport) params['sport'] = session.sport;
    if (session.city) params['city'] = session.city;
    const original = session.gameDate ? new Date(session.gameDate) : null;
    if (original && !Number.isNaN(original.getTime())) {
      const next = new Date(original.getTime());
      do next.setDate(next.getDate() + 7); while (next.getTime() < Date.now() + 60 * 60_000);
      const pad = (n: number) => String(n).padStart(2, '0');
      params['when'] = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
    }
    if (session.communityId) params['community'] = session.communityId;
    return params;
  }

  isCreator(): boolean {
    if (!this.session?.creatorUsername || !this.currentUsername) {
      return false;
    }

    return this.session.creatorUsername.toLowerCase() === this.currentUsername.toLowerCase();
  }

  problemTypeLabel(type: 'NOT_OCCURRED' | 'VENUE_PROBLEM' | 'OTHER'): string {
    switch (type) {
      case 'NOT_OCCURRED':
        return t('sessionDetail.didNotOccur');
      case 'VENUE_PROBLEM':
        return t('sessionDetail.venueProblem');
      default:
        return t('sessionDetail.otherProblem');
    }
  }

  canReportProblem(): boolean {
    if (!this.session || !this.isCreator() || this.session.problemType) {
      return false;
    }

    if (this.session.status !== 'OPEN' && this.session.status !== 'FULL') {
      return false;
    }

    const startTime = new Date(this.session.gameDate).getTime();
    return Number.isFinite(startTime) && startTime <= Date.now();
  }

  toggleFriendInvites(): void {
    if (!this.canFindPlayers()) {
      return;
    }
    this.inviteFriendsOpen = !this.inviteFriendsOpen;
    this.inviteFeedback = '';
    this.inviteError = '';
    if (!this.inviteFriendsOpen) {
      return;
    }
    this.inviteFriendsLoading = true;
    this.communityService.friends()
      .pipe(timeout(10_000), finalize(() => this.inviteFriendsLoading = false))
      .subscribe({
        next: friends => this.inviteFriends = friends.filter(friend =>
          !friend.chatBlocked && !friend.blockedByMe
          && friend.username.toLowerCase() !== this.currentUsername?.toLowerCase()
        ),
        error: () => this.inviteError = appTranslate('Não foi possível carregar os contactos.')
      });
  }

  sendFormalSessionInvite(username: string): void {
    if (!this.sessionId || !this.canFindPlayers() || !this.canShareSession()
        || this.formalInviteSendingTo || this.formalInvitedFriends.has(username)
        || !this.inviteFriends.some(friend => friend.username === username)) {
      return;
    }
    this.formalInviteSendingTo = username;
    this.inviteError = '';
    this.inviteFeedback = '';
    this.sessionService.invitePlayer(this.sessionId, username)
      .pipe(timeout(10_000), finalize(() => this.formalInviteSendingTo = null))
      .subscribe({
        next: () => {
          this.formalInvitedFriends.add(username);
          this.inviteFeedback = appTranslate('Convite enviado a @{{username}}.', {username});
        },
        error: (error: HttpErrorResponse) => {
          this.inviteError = error.status === 409
            ? appTranslate('@{{username}} já está inscrito, em espera ou tem um convite pendente.', {username})
            : appTranslate('Não foi possível convidar @{{username}}.', {username});
        }
      });
  }

  sendSessionInvite(username: string): void {
    if (!this.canFindPlayers() || this.inviteSendingTo || !this.canShareSession()
        || !this.inviteFriends.some(friend => friend.username === username)) {
      return;
    }
    const url = this.publicShareUrl();
    if (!url) {
      return;
    }
    this.inviteSendingTo = username;
    this.inviteFeedback = '';
    this.inviteError = '';
    this.directChatService.send(username, appTranslate('Queres juntar-te ao nosso jogo de {{sport}}? {{url}}', {sport: venueCatalogueDisplayLabel(this.session!.sport, 'sport'), url}))
      .pipe(timeout(10_000), finalize(() => this.inviteSendingTo = null))
      .subscribe({
        next: () => this.inviteFeedback = appTranslate('Mensagem enviada a @{{username}}.', {username}),
        error: () => this.inviteError = appTranslate('Não foi possível enviar a mensagem a @{{username}}.', {username})
      });
  }

  missingPlayers(): number {
    if (!this.session) {
      return 0;
    }
    return Math.max(0, this.session.maxParticipants - this.session.participantCount);
  }

  organizerPreparation(): { confirmed: number; capacity: number; missing: number; full: boolean } | null {
    const session = this.session;
    if (!session || !this.isCreator() || (session.status !== 'OPEN' && session.status !== 'FULL')) {
      return null;
    }
    const kickoff = Date.parse(session.gameDate);
    if (!Number.isFinite(kickoff) || kickoff <= Date.now()
        || !Number.isSafeInteger(session.maxParticipants) || session.maxParticipants <= 0
        || !Number.isSafeInteger(session.participantCount) || session.participantCount < 0
        || session.participantCount > session.maxParticipants) {
      return null;
    }

    // FULL from the backend takes precedence over a potentially delayed count.
    const full = session.status === 'FULL' || session.participantCount === session.maxParticipants;
    return {
      confirmed: session.participantCount,
      capacity: session.maxParticipants,
      missing: full ? 0 : session.maxParticipants - session.participantCount,
      full
    };
  }

  canFindPlayers(): boolean {
    const preparation = this.organizerPreparation();
    return !!preparation && !preparation.full
      && this.session?.status === 'OPEN'
      && this.session.privateGame === false
      && this.session.audience !== 'COMMUNITY_ONLY';
  }

  scrollToPlayerSearch(): void {
    if (this.canFindPlayers()) {
      document.getElementById('session-player-search')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  isFull(): boolean {
    if (!this.session) {
      return false;
    }

    return this.session.maxParticipants > 0
      && this.session.participantCount >= this.session.maxParticipants;
  }

  private fragmentScrolled = false;
  private readonly communityOpenGames = (() => { try { return inject(CommunityOpenGamesService, { optional: true }); } catch { return null; } })();

  /** Places still open when the organiser makes the teams early (they can redo them later). */
  missingForTeams(): number {
    const s = this.session;
    return s ? Math.max(0, (s.maxParticipants ?? 0) - (s.participantCount ?? 0)) : 0;
  }

  canGenerateTeams(): boolean {
    const sport = this.session?.sport;
    const eligibleTeamSports = new Set([
      'Andebol', 'Basebol', 'Basquetebol', 'Basquetebol 3x3', 'Corfebol',
      'Cricket', 'Curling', 'Flag Football', 'Futebol', 'Futebol Americano',
      'Futsal', 'Hóquei', 'Hóquei em Campo', 'Hóquei em Patins',
      'Hóquei no Gelo', 'Lacrosse', 'Polo Aquático', 'Rugby',
      'Rugby Sevens', 'Softbol', 'Voleibol', 'Voleibol de Praia'
    ]);
    const capacity = this.session?.maxParticipants ?? 0;
    const validFormat = capacity >= 4 && capacity % 2 === 0
      && (sport !== 'Basquetebol 3x3' || capacity === 6)
      && (sport !== 'Rugby Sevens' || capacity === 14)
      && (sport !== 'Voleibol de Praia' || capacity === 4);
    return Boolean(
      this.session
      && this.isCreator()
      && sport && eligibleTeamSports.has(sport)
      && validFormat
      && ((this.session.participantCount ?? 0) >= capacity || !!this.confirmedTeams)
      && this.session.status !== 'CANCELLED'
      && this.session.status !== 'COMPLETED'
      && !this.hasStarted()
    );
  }

  /** The game's start time has passed. */
  hasStarted(): boolean {
    const start = Date.parse(this.session?.gameDate ?? '');
    return Number.isFinite(start) && start <= Date.now();
  }

  /** "Depois do jogo" on the game screen: from kick-off on, for the organiser, unless cancelled. */
  showAfterGame(): boolean {
    return !!this.session && this.isCreator() && this.hasStarted() && this.session.status !== 'CANCELLED';
  }

  /** "Top 5 vs Bottom 5" for a game of 10: the better half against the rest (extra player on the weaker side). */
  get topBottomSplit(): [number, number] {
    const total = this.session?.maxParticipants || 10;
    return [Math.floor(total / 2), total - Math.floor(total / 2)];
  }

  generateTeams(source: SessionTeamScoreSource = 'AUTO'): void {
    if (!this.sessionId || !this.canGenerateTeams() || this.teamsLoading || this.teamsConfirming) {
      return;
    }

    this.teamsLoading = true;
    this.teamsError = '';
    this.teamsSuccess = '';
    this.teamsScoreSource = (this.session?.teamBalanceSupported || source === 'MANUAL' || source === 'RANDOM')
      ? source : 'RANDOM';
    this.teamSuggestion = undefined;
    this.teamSuggestionPendingConfirmation = false;

    this.sessionService.teamSuggestion(this.sessionId, this.teamsScoreSource)
      .pipe(
        timeout(10_000),
        finalize(() => this.teamsLoading = false)
      )
      .subscribe({
        next: suggestion => {
          this.teamSuggestion = suggestion;
          this.teamSuggestionPendingConfirmation = true;
        },
        error: error => {
          this.teamSuggestion = undefined;
          this.teamSuggestionPendingConfirmation = false;
          this.teamsError = this.errorFrom(error, t('feedback.session.teamsError'));
        }
      });
  }

  /** Confirmed teams are shown once; the builder comes back only when the organiser wants to change them. */
  teamsEditing = false;

  moveSuggestedPlayer(username: string, from: 'A' | 'B'): void {
    if (this.teamsScoreSource !== 'MANUAL' || !this.teamSuggestion
      || !this.teamSuggestionPendingConfirmation || this.teamsLoading || this.teamsConfirming) return;
    const source = from === 'A' ? this.teamSuggestion.teamA : this.teamSuggestion.teamB;
    const player = source.find(item => item.username === username);
    if (!player) return;
    this.teamSuggestion = {
      ...this.teamSuggestion,
      teamA: from === 'A' ? source.filter(item => item.username !== username)
        : [...this.teamSuggestion.teamA, player],
      teamB: from === 'B' ? source.filter(item => item.username !== username)
        : [...this.teamSuggestion.teamB, player]
    };
  }

  get manualTeamsBalanced(): boolean {
    return !!this.teamSuggestion &&
      Math.abs(this.teamSuggestion.teamA.length - this.teamSuggestion.teamB.length) <= 1;
  }

  confirmTeams(): void {
    if (
      !this.sessionId
      || !this.teamSuggestion
      || !this.canGenerateTeams()
      || !this.teamSuggestionPendingConfirmation
      || (this.teamsScoreSource === 'MANUAL' && !this.manualTeamsBalanced)
      || this.teamsConfirming
    ) {
      return;
    }

    this.teamsConfirming = true;
    this.teamsError = '';
    this.teamsSuccess = '';

    this.sessionService.confirmTeams(this.sessionId, this.teamsScoreSource, this.teamSuggestion)
      .pipe(
        timeout(10_000),
        finalize(() => this.teamsConfirming = false)
      )
      .subscribe({
        next: suggestion => {
          this.teamSuggestion = suggestion;
          this.teamSuggestionPendingConfirmation = false;
          this.teamsEditing = false;
          this.teamsSuccess = t('feedback.session.teamsConfirmed');
          this.loadSessionParticipants();
          if (this.isCreator()) this.loadGuestRequests();
        },
        error: error => {
          this.teamsError = this.errorFrom(error, t('feedback.session.teamsConfirmError'));
        }
      });
  }

  /** The team of the person looking at the game, once the organiser confirmed the teams. */
  myTeamCode(): 'A' | 'B' | null {
    const me = this.currentUsername?.toLowerCase();
    if (!me) return null;
    if (this.teamParticipants('A').some(p => p.username?.toLowerCase() === me)) return 'A';
    if (this.teamParticipants('B').some(p => p.username?.toLowerCase() === me)) return 'B';
    return null;
  }

  teamParticipants(code: 'A' | 'B'): SessionParticipant[] {
    return code === 'A' ? this.teamAParticipants : this.teamBParticipants;
  }

  private loadMemberConfirmedGuests(silent = false): void {
    if (!this.sessionId || !this.session?.joined || this.isCreator()) return;
    if (this.memberConfirmedGuestsLoading) {
      if (!silent) this.memberConfirmedGuestsRefreshPending = true;
      return;
    }
    const id=this.sessionId;
    this.memberConfirmedGuestsLoading=true;
    if (!silent) this.memberConfirmedGuestsError='';
    this.sessionService.confirmedGuests(id)
      .pipe(timeout(10000),finalize(()=>{
        this.memberConfirmedGuestsLoading=false;
        const refreshPending=this.memberConfirmedGuestsRefreshPending;
        this.memberConfirmedGuestsRefreshPending=false;
        if (refreshPending && this.sessionId===id) this.loadMemberConfirmedGuests();
      }))
      .subscribe({
        next: rows => {
          if (this.session?.id !== id || !this.session.joined
              || this.memberConfirmedGuestsRefreshPending) return;
          this.memberConfirmedGuestsError = '';
          this.memberConfirmedGuests=Array.isArray(rows)
            ? rows.filter(g=>Number.isSafeInteger(g?.id) && typeof g?.name==='string'
                && (g.teamCode===null || g.teamCode==='A' || g.teamCode==='B'))
            : [];
        },
        error: () => {
          if (this.session?.id !== id || silent || this.memberConfirmedGuestsRefreshPending) return;
          this.memberConfirmedGuests=[];
          this.memberConfirmedGuestsError=t('sessionDetail.confirmedGuestsError');
        }
      });
  }

  /** Confirmed guests are real reserved places, even before they create accounts. */
  confirmedGuestParticipants(): SessionGuestRequest[] {
    if (this.isCreator()) return this.guestRequests.filter(g => g.status === 'APPROVED');
    if (!this.session?.joined) return [];
    return this.memberConfirmedGuests.map(guest=>({
      id:guest.id,name:guest.name,teamCode:guest.teamCode,
      status:'APPROVED' as const,note:''
    }));
  }

  waitlistEntries: {position:number;name:string;username:string|null;guest:boolean}[] = [];
  loadWaitlist(): void {
    const id = this.sessionId;
    if (!id || typeof this.sessionService.waitlist !== 'function'
        || !(this.session?.joined || this.isCreator() || this.session?.waitlisted)) { this.waitlistEntries = []; return; }
    this.sessionService.waitlist(id)?.pipe(timeout(10000)).subscribe({
      next: rows => { if (this.sessionId === id) this.waitlistEntries = Array.isArray(rows) ? rows : []; },
      error: () => { if (this.sessionId === id) this.waitlistEntries = []; }
    });
  }

  visiblePlayerCount(): number {
    return this.sessionParticipants.length + this.confirmedGuestParticipants().length;
  }

  refreshVisiblePlayers(silent = false): void {
    this.loadSessionParticipants(silent);
    if (this.isCreator()) this.loadGuestRequests(silent);
    else this.loadMemberConfirmedGuests(silent);
    this.loadWaitlist();
    // The confirmed count in the detail header also includes external people.
    this.loadSession(false);
  }

  guestTeamParticipants(code: 'A' | 'B'): SessionGuestRequest[] {
    return this.confirmedGuestParticipants().filter(guest=>guest.teamCode===code);
  }

  hasConfirmedTeams(): boolean {
    return this.confirmedTeams
      || this.guestTeamParticipants('A').length > 0
      || this.guestTeamParticipants('B').length > 0;
  }

  canShareGuestInvites(): boolean {
    return !!this.session && this.isCreator()
      && (this.session.audience === 'PUBLIC' || this.session.audience === 'COMMUNITY_ONLY')
      && (this.session.status === 'OPEN' || this.session.status === 'FULL')
      && Date.parse(this.session.gameDate) > Date.now();
  }

  openRegisteredInvitePicker(): void {
    if (!this.canFindPlayers()) return;
    if (!this.inviteFriendsOpen) this.toggleFriendInvites();
    this.scrollToPlayerSearch();
  }

  createGuestLink(): void {
    if (!this.sessionId || !this.canShareGuestInvites() || this.guestLinkWorking) return;
    this.guestLinkWorking=true;
    this.guestPanelError='';
    this.guestPanelSuccess='';
    this.sessionService.issueGuestLink(this.sessionId).pipe(
      timeout(10000),finalize(()=>this.guestLinkWorking=false)
    ).subscribe({
      next:({token})=>{
        this.guestLinkUrl=new URL('/sessions/'+this.sessionId+'?guest='+encodeURIComponent(token),
          window.location.origin).href;
        // The summary page reuses the latest link instead of replacing it.
        try { localStorage.setItem('jynlo:guest-link:'+this.sessionId, this.guestLinkUrl); } catch {}
        this.guestPanelSuccess=t('guestAdmin.newLink');
        this.loadGuestRequests();
      },
      error:()=>{this.guestPanelError=t('guestAdmin.linkError');}
    });
  }

  get guestLinkWhatsAppUrl(): string {
    return this.guestLinkUrl
      ? 'https://wa.me/?text='+encodeURIComponent(this.guestLinkUrl)
      : '';
  }

  async copyGuestLink(): Promise<void> {
    if (!this.guestLinkUrl) return;
    try {
      await navigator.clipboard.writeText(this.guestLinkUrl);
      this.guestPanelSuccess=t('guestAdmin.copied');
    } catch {
      this.guestPanelError=t('guestAdmin.copyError');
    }
  }

  loadGuestRequests(silent = false): void {
    if (!this.sessionId || !this.isCreator() || this.guestRequestBusyId !== null) return;
    if (this.guestRequestsRefreshing) {
      if (!silent) this.guestRequestsRefreshPending = true;
      return;
    }
    this.guestRequestsRefreshing = true;
    if (!silent) {
      this.guestRequestsLoading = true;
      this.guestPanelError = '';
    }
    const id = this.sessionId;
    this.sessionService.guestRequests(id).pipe(
      timeout(10000),
      finalize(() => {
        this.guestRequestsRefreshing = false;
        if (!silent) this.guestRequestsLoading = false;
        const refreshPending = this.guestRequestsRefreshPending;
        this.guestRequestsRefreshPending = false;
        if (refreshPending && id === this.sessionId) this.loadGuestRequests();
      })
    ).subscribe({
      next: rows => {
        if (id === this.sessionId && !this.guestRequestsRefreshPending) {
          this.guestRequests = rows;
          if (this.guestCancellationPendingId !== null &&
              !rows.some(g => g.id === this.guestCancellationPendingId && g.status === 'APPROVED')) {
            this.guestCancellationPendingId = null;
          }
        }
      },
      error: () => {
        if (silent || id !== this.sessionId || this.guestRequestsRefreshPending) return; // Keep the last good list on transient errors.
        this.guestRequestsLoadedForSession = null;
        this.guestPanelError = t('guestAdmin.loadError');
      }
    });
  }

  canCancelGuestPresence(guest: SessionGuestRequest): boolean {
    return guest.status === 'APPROVED' && this.canShareGuestInvites();
  }

  requestGuestCancellation(guest: SessionGuestRequest): void {
    if (!this.canCancelGuestPresence(guest) || this.guestRequestBusyId !== null) return;
    this.guestCancellationPendingId = guest.id;
    this.guestRosterSuccess = '';
    this.guestRosterError = '';
  }

  dismissGuestCancellation(): void {
    if (this.guestRequestBusyId !== null) return;
    this.guestCancellationPendingId = null;
  }

  confirmGuestCancellation(guest: SessionGuestRequest): void {
    if (this.guestCancellationPendingId !== guest.id
        || !this.canCancelGuestPresence(guest)) return;
    this.cancelApprovedGuest(guest);
  }

  reviewGuest(request:SessionGuestRequest,approve:boolean): void {
    if(!this.sessionId || !this.isCreator() || this.guestRequestBusyId!==null
      || request.status!=='PENDING') return;
    this.guestRequestBusyId=request.id;
    this.guestPanelError='';
    this.guestPanelSuccess='';
    this.sessionService.reviewGuestRequest(this.sessionId,request.id,approve).pipe(
      timeout(10000),finalize(()=>this.guestRequestBusyId=null)
    ).subscribe({
      next:updated=>{
        this.guestRequests=this.guestRequests.map(g=>g.id===updated.id?updated:g);
        this.guestPanelSuccess=t('guestAdmin.saved');
        this.teamSuggestion=undefined;
        this.teamSuggestionPendingConfirmation=false;
        this.loadSession(false);
      },
      error:()=>{this.guestPanelError=t('guestAdmin.decisionError');}
    });
  }

  cancelApprovedGuest(request:SessionGuestRequest): void {
    if(!this.sessionId || !this.isCreator() || this.guestRequestBusyId!==null
      || request.status!=='APPROVED' || !this.canShareGuestInvites()) return;
    this.guestRequestBusyId=request.id;
    this.guestPanelError='';
    this.guestPanelSuccess='';
    this.sessionService.cancelGuestRequest(this.sessionId,request.id).pipe(
      timeout(10000),finalize(()=>this.guestRequestBusyId=null)
    ).subscribe({
      next:updated=>{
        this.guestRequests=this.guestRequests.map(g=>g.id===updated.id?updated:g);
        this.guestCancellationPendingId = null;
        this.guestRosterError = '';
        this.guestRosterSuccess = t('guestAdmin.cancelled');
        this.teamSuggestion = undefined;
        this.teamSuggestionPendingConfirmation = false;
        this.loadSession(false);
        this.loadGuestRequests(true);
      },
      error: () => { this.guestRosterError = t('guestAdmin.cancelError'); }
    });
  }

  canPromoteSession(): boolean {
    const session = this.session;
    return !!session && this.isCreator() && this.canShareSession()
      && session.privateGame === false
      && session.audience !== 'COMMUNITY_ONLY'
      && (session.status === 'OPEN' || session.status === 'FULL')
      && Date.parse(session.gameDate) > Date.now();
  }

  /** Public sessions may be shared openly; restricted links work only for authorized users. */
  canOpenOrganizerShare(): boolean {
    return !!this.session && this.isCreator()
      && (this.session.status === 'OPEN' || this.session.status === 'FULL')
      && Date.parse(this.session.gameDate) > Date.now()
      && this.session.id > 0;
  }

  showCreationSharePanel(): boolean {
    return !this.creationShareDismissed
      && this.route.snapshot.queryParamMap?.get('created') === '1'
      && this.canOpenOrganizerShare();
  }

  togglePromotionPanel(): void {
    if (this.canOpenOrganizerShare()) {
      this.promotionOpen = !this.promotionOpen;
    }
  }

  dismissCreationShare(): void {
    this.creationShareDismissed = true;
  }

  private compactShareText(): string {
    return compactSessionShareMessage({
      sport: this.session?.sport,
      city: this.session?.city,
      gameDate: this.session?.gameDate,
      remainingPlaces: this.session?.status === 'OPEN' && this.session.maxParticipants != null
        && this.session.participantCount != null
        ? Math.max(0, this.session.maxParticipants - this.session.participantCount) : null
    }, appLocale());
  }

  /** The invitation token added to the organiser's link, so anyone who opens it can confirm (with or without an account). */
  private oneLinkToken: string | null = null;
  private oneLinkRequestedFor: number | null = null;

  /** «Só jogadores com conta» (organiser): guests without an account cannot confirm through the link. */
  accountsOnly = false;
  accountsOnlySaving = false;
  accountsOnlyError = '';
  toggleAccountsOnly(value: boolean): void {
    const id = this.session?.id;
    if (!id || this.accountsOnlySaving) return;
    const before = this.accountsOnly;
    this.accountsOnly = value;
    this.accountsOnlySaving = true;
    this.accountsOnlyError = '';
    this.sessionService.setAccountsOnly(id, value).pipe(timeout(10000), finalize(() => this.accountsOnlySaving = false)).subscribe({
      next: r => { this.accountsOnly = !!r?.accountsOnly; },
      error: () => { this.accountsOnly = before; this.accountsOnlyError = t('Não foi possível guardar. Tenta de novo.'); }
    });
  }

  private ensureOneLinkToken(): void {
    const id = this.session?.id;
    if (!id || this.oneLinkRequestedFor === id || !this.canShareGuestInvites()) return;
    this.oneLinkRequestedFor = id;
    this.sessionService.accountsOnly?.(id)?.pipe(timeout(10000)).subscribe({
      next: r => { if (this.session?.id === id) this.accountsOnly = !!r?.accountsOnly; },
      error: () => { /* stays off */ }
    });
    // The server returns the link already in use and only creates one the first time.
    this.sessionService.currentGuestLink(id).pipe(timeout(10000)).subscribe({
      next: reply => {
        if (this.session?.id === id && reply && typeof reply.token === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(reply.token)) {
          this.oneLinkToken = reply.token;
        }
      },
      error: () => { /* the plain link still opens the game */ }
    });
  }

  /** Never use the public /sessions route for member-only or password-protected games. */
  organizerShareUrl(): string | null {
    if (!this.session || !this.canOpenOrganizerShare()) return null;
    this.ensureOneLinkToken();
    const guest = this.oneLinkToken && this.canShareGuestInvites() ? '?guest=' + encodeURIComponent(this.oneLinkToken) : '';
    if (this.canShareSession()) return shareCardUrl('sessions', this.session.id, window.location.origin) + guest;
    return new URL('/menu/events/' + this.session.id, window.location.origin).href + guest;
  }

  whatsappShareUrl(): string | null {
    const url = this.organizerShareUrl();
    if (!url) return null;
    return 'https://wa.me/?text=' + encodeURIComponent(url);
  }

  async copyPublicShareLink(): Promise<void> {
    const url = this.organizerShareUrl();
    if (!url || this.sharingSession) {
      return;
    }
    this.sharingSession = true;
    this.shareFeedback = '';
    this.manualShareUrl = '';
    try {
      await this.copyShareUrl(url);
      this.shareFeedback = t('publicSession.linkCopied');
    } catch {
      this.manualShareUrl = url;
      this.shareFeedback = t('publicSession.manualShare');
    } finally {
      this.sharingSession = false;
    }
  }

  canShareSession(): boolean {
    const session = this.session;
    return session?.canSharePublicly === true
      && Number.isSafeInteger(session.id)
      && session.id > 0;
  }

  canSharePostGameMoment(): boolean {
    return this.canShareSession()
      && this.session?.status === 'COMPLETED'
      && (this.session.joined || this.isCreator());
  }

  publicShareUrl(): string | null {
    return this.canShareSession()
      ? new URL('/sessions/' + this.session!.id, window.location.origin).href
      : null;
  }

  async shareSession(): Promise<void> {
    const url = this.publicShareUrl();
    if (!url || this.sharingSession) {
      return;
    }

    this.sharingSession = true;
    this.shareFeedback = '';
    this.manualShareUrl = '';

    try {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({
            url
          });
          this.shareFeedback = 'Partilhado';
          return;
        } catch (error) {
          if (error instanceof Error && error.name === 'AbortError') {
            return;
          }
          // The native share sheet may be unavailable on this device.
        }
      }

      await this.copyShareUrl(url);
      this.shareFeedback = appTranslate('Ligação copiada');
    } catch {
      this.manualShareUrl = url;
      this.shareFeedback = appTranslate('Não foi possível copiar automaticamente. Seleciona a ligação abaixo.');
    } finally {
      this.sharingSession = false;
    }
  }

  private copyShareUrl(url: string): Promise<void> {
    if (!navigator.clipboard?.writeText) {
      return Promise.reject(new Error('Clipboard unavailable'));
    }
    return navigator.clipboard.writeText(url);
  }

  canLeaveSession(): boolean {
    const session = this.session;
    if (!session || !(session.joined || session.waitlisted)
      || (this.isCreator() && !this.isCommunityGame())
      || (session.status !== 'OPEN' && session.status !== 'FULL')) {
      return false;
    }

    const startTime = Date.parse(session.gameDate);
    return Number.isFinite(startTime) && startTime > Date.now();
  }

  registrationPending(): boolean {
    if (!this.session || this.session.joined && !this.isCreator()) return false;
    if (this.session.registrationOpeningMode === 'MANUAL') return true;
    if (this.session.registrationOpeningMode === 'SCHEDULED') {
      const when = Date.parse(this.session.registrationOpensAt ?? '');
      return !Number.isFinite(when) || this.registrationClock < when;
    }
    return false;
  }

  openCallup(): void {
    if (!this.sessionId || !this.session || !this.isCreator()
        || this.session.registrationOpeningMode !== 'MANUAL' || this.actionLoading) return;
    this.actionLoading = true;
    this.actionError = '';
    this.actionSuccess = '';
    this.sessionService.openRegistration(this.sessionId)
      .pipe(timeout(10000), finalize(() => this.actionLoading = false))
      .subscribe({
        next: detail => {
          this.session = detail;
          this.actionSuccess = t('sessionDetail.callupOpened');
          this.loadSession(false);
        },
        error: error => {
          this.actionError = this.errorFrom(error, t('sessionDetail.callupOpenError'));
        }
      });
  }

  /** Community call-ups: the organiser may organise without taking a place. */
  isCommunityGame(): boolean {
    const session = this.session;
    return !!session && (session.communityId != null || session.audience === 'COMMUNITY_ONLY');
  }

  organiserCanToggleOwnPlace(): boolean {
    if (!this.isCreator() || !this.isCommunityGame()) return false;
    return this.session!.joined ? this.canLeaveSession() : this.canJoinSession();
  }

    canJoinSession(): boolean {
    if (this.joinOutcomeUnknown || !this.session || this.session.joined || this.session.waitlisted
      || (this.session.status !== 'OPEN' && this.session.status !== 'FULL')) {
      return false;
    }

    const startTime = Date.parse(this.session.gameDate);
    return !this.registrationPending()
      && Number.isFinite(startTime) && startTime > Date.now();
  }

  joinButtonLabel(): string {
    if (this.actionLoading) {
      return t('session.joinProcessing');
    }

    return this.isFull() ? t('session.joinWaitlist') : t('session.join');
  }

  photoUrl(path: string | null): string | null {
    if (!path) {
      return null;
    }
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return path;
    }
    return environment.apiUrl + (path.startsWith('/') ? path : '/' + path);
  }

  googleCalendarUrl(): string | null {
    if (!this.session) {
      return null;
    }

    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: this.calendarTitle(),
      // Google needs start AND end; without the end the date is not filled in.
      dates: this.calendarStartUtc() + '/' + this.calendarEndUtc(),
      details: this.calendarDescription(),
      location: this.calendarLocation()
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  outlookCalendarUrl(): string | null {
    if (!this.session) {
      return null;
    }

    const params = new URLSearchParams({
      path: '/calendar/action/compose',
      rru: 'addevent',
      subject: this.calendarTitle(),
      startdt: new Date(this.session.gameDate).toISOString(),
      enddt: this.calendarEnd().toISOString(),
      body: this.calendarDescription(),
      location: this.calendarLocation()
    });

    return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
  }

  calendarIcsContent(): string | null {
    if (!this.session) {
      return null;
    }

    const uid = `session-${this.session.id}@jynlo`;
    const dtStamp = this.toIcsUtc(new Date());
    const dtStart = this.toIcsUtc(new Date(this.session.gameDate));

    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Jynlo//Session Calendar//PT',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${this.toIcsUtc(this.calendarEnd())}`,
      `SUMMARY:${this.escapeIcs(this.calendarTitle())}`,
      `DESCRIPTION:${this.escapeIcs(this.calendarDescription())}`,
      `LOCATION:${this.escapeIcs(this.calendarLocation())}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
  }

  downloadIcs(): void {
    if (!this.session) {
      return;
    }

    const content = this.calendarIcsContent();
    if (!content) {
      return;
    }

    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = `jynlo-sessao-${this.session.id}.ics`;
    anchor.click();

    URL.revokeObjectURL(url);
  }

  private calendarTitle(): string {
    return `Jynlo — ${this.session?.sport ?? 'Jogo'}`;
  }

  private calendarDescription(): string {
    const creator = this.session?.creatorUsername
      ? ' ' + appTranslate('Criada por {{user}}.', {user: this.session.creatorUsername})
      : '';

    return appTranslate('Jogo de {{sport}} na Jynlo.', {sport: venueCatalogueDisplayLabel(this.session?.sport, 'sport') || appTranslate('desporto')}) + creator;
  }

  /** The session endpoint supplies profile photos only to authorised attendees. */
  rosterAvatar(url: string | null | undefined): string | null {
    return playerAvatarUrl(url, environment.apiUrl);
  }

  rosterInitials(name: string): string {
    return playerAvatarInitials(name);
  }

  rosterAvatarFailed(event: Event): void {
    (event.target as HTMLImageElement).remove();
  }

  /** GPS can identify a venue site without certifying its public entrance. */
  /** Use the session's resolved pin, not an unrelated catalogue venue pin. */
  private sessionMapPin(): {latitude: number; longitude: number} | null {
    if (!this.session?.canSeeExactAddress) return null;
    const lat = this.session.pinLatitude;
    const lon = this.session.pinLongitude;
    if (venueHasPortugueseCoordinates(lat, lon))
      return {latitude: Number(lat), longitude: Number(lon)};
    // A manually saved link may point elsewhere. Never present a different
    // venue pin as the location selected by the organiser.
    if (this.verifiedGoogleMapsUrl(this.session.googleMapsUrl)) return null;
    if (venueHasPortugueseCoordinates(this.session.venue?.latitude, this.session.venue?.longitude))
      return {latitude: Number(this.session.venue!.latitude), longitude: Number(this.session.venue!.longitude)};
    return null;
  }

  hasVenueMapCoordinates(): boolean {
    return this.sessionMapPin() !== null;
  }

  private embeddedMapKey = '';
  private embeddedMapValue: SafeResourceUrl | null = null;

  /** Show the registered GPS pin when available. For address-only sessions
   * show a search map of the area, never claiming it is an exact entrance. */
  exactEmbeddedMapUrl(): SafeResourceUrl | null {
    if (!this.session?.canSeeExactAddress) {
      this.embeddedMapKey = '';
      this.embeddedMapValue = null;
      return null;
    }
    let url: string;
    const pin = this.sessionMapPin();
    if (pin) {
      const {latitude:lat,longitude:lon} = pin;
      const delta = 0.0025;
      const box = [lon-delta, lat-delta, lon+delta, lat+delta].join(',');
      url = 'https://www.openstreetmap.org/export/embed.html?bbox='
        + encodeURIComponent(box) + '&layer=mapnik&marker='
        + encodeURIComponent(lat + ',' + lon);
    } else {
      // A saved Maps link takes precedence. An address search would show
      // a misleading, often different marker from the exact selected place.
      if (this.verifiedGoogleMapsUrl(this.session.googleMapsUrl)) {
        this.embeddedMapKey = '';
        this.embeddedMapValue = null;
        return null;
      }
      const address = venueUsableAddress(this.session.address);
      // A place name without street details would pin a random business with that name.
      if (!address || !looksLikeStreetAddress(address)) {
        this.embeddedMapKey = '';
        this.embeddedMapValue = null;
        return null;
      }
      url = 'https://www.google.com/maps?q='
        + encodeURIComponent(address + ', ' + this.session.city) + '&output=embed';
    }
    if (this.embeddedMapValue && this.embeddedMapKey === url) return this.embeddedMapValue;
    this.embeddedMapKey = url;
    this.embeddedMapValue = this.mapSanitizer.bypassSecurityTrustResourceUrl(url);
    return this.embeddedMapValue;
  }

  /** No route link for viewers without exact-location permission. Even when
   * authorised, a venue GPS point is not a certified building entrance.
   */
  exactDirectionsUrl(mode: VenueTravelMode): string | null {
    if (!this.session?.canSeeExactAddress) return null;
    const saved = this.verifiedGoogleMapsUrl(this.session.googleMapsUrl);
    if (saved) return saved;
    const pin = this.sessionMapPin();
    return pin ? venueDirectionsUrl(pin.latitude,pin.longitude,mode) : null;
  }

  googleMapsEditorOpen = false;
  googleMapsDraft = '';
  googleMapsSaving = false;
  googleMapsError = '';
  googleMapsNotice = '';

  private verifiedGoogleMapsUrl(raw: string | null | undefined): string | null {
    if (!raw || raw.length > 512) return null;
    try {
      const url = new URL(raw);
      const official = ['www.google.com', 'google.com'].includes(url.hostname.toLowerCase())
        && url.pathname.startsWith('/maps');
      const short = url.hostname.toLowerCase() === 'maps.app.goo.gl'
        && url.pathname.length > 1;
      return url.protocol === 'https:' && !url.username && !url.password
        && !url.port && (official || short) ? url.href : null;
    } catch { return null; }
  }

  beginGoogleMapsEdit(): void {
    if (!this.canEditCapacity() || !this.session) return;
    this.googleMapsDraft = this.session.googleMapsUrl || '';
    this.googleMapsError = '';
    this.googleMapsNotice = '';
    this.googleMapsEditorOpen = true;
  }

  saveGoogleMapsLink(): void {
    if (!this.canEditCapacity() || !this.sessionId || this.googleMapsSaving) return;
    const trimmed = this.googleMapsDraft.trim();
    if (trimmed && !this.verifiedGoogleMapsUrl(trimmed)) {
      this.googleMapsError = appTranslate('Insere um link HTTPS válido do Google Maps.');
      return;
    }
    this.googleMapsSaving = true;
    this.googleMapsError = '';
    this.sessionService.updateGoogleMapsUrl(this.sessionId, trimmed || null)
      .pipe(timeout(12_000), finalize(() => this.googleMapsSaving = false))
      .subscribe({
        next: detail => {
          ++this.sessionDetailRequestId;
          this.session = detail;
          this.googleMapsEditorOpen = false;
          this.googleMapsNotice = appTranslate('Localização Google Maps atualizada.');
        },
        error: () => {
          this.googleMapsError = appTranslate('Não foi possível confirmar a atualização. Consulta novamente antes de repetir.');
        }
      });
  }

  /** Only share precise coordinates with people authorised by the session API.
   * Many Jynlo venues have verified catalogue GPS but no postal address: a
   * missing street must not disable their navigation link.
   */
  /** The organiser wrote only a place name: no pin, no Maps link, no street address. */
  needsExactPlace(): boolean {
    if (!this.session?.canSeeExactAddress) return false;
    if (this.verifiedGoogleMapsUrl(this.session.googleMapsUrl) || this.sessionMapPin()) return false;
    const address = venueUsableAddress(this.session.address);
    return !!address && !looksLikeStreetAddress(address);
  }

  exactGoogleMapsUrl(): string | null {
    if (!this.session?.canSeeExactAddress) return null;
    const saved = this.verifiedGoogleMapsUrl(this.session.googleMapsUrl);
    if (saved) return saved;
    const pin = this.sessionMapPin();
    const hasGps = pin !== null;
    const address = venueUsableAddress(this.session.address);
    if (!hasGps && !address) return null;
    const query = pin ? pin.latitude + ',' + pin.longitude : address + ', ' + this.session.city;
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
  }

  /** Never present an OSM GPS-only location as a confirmed postal address. */
  exactLocationLabel(): string {
    if (this.session?.canSeeExactAddress && this.verifiedGoogleMapsUrl(this.session.googleMapsUrl))
      return 'Ver ponto escolhido no Google Maps';
    const address = venueUsableAddress(this.session?.address);
    return address && this.session?.venue?.locationStatus !== 'GPS_ONLY_ADDRESS_UNKNOWN'
      ? address : t('sessionDetail.openMaps');
  }

  /** Calendar exports must obey the same server-controlled visibility rule
   * as the map link. If the venue has GPS but no postal address, preserve the
   * coordinates for authorised attendees instead of degrading to city only.
   * Coordinates identify a catalogue point, NOT a certified venue entrance.
   */
  private calendarLocation(): string {
    const session = this.session;
    if (!session) return '';
    if (!session.canSeeExactAddress) return session.city;

    const address = venueUsableAddress(session.address);
    if (address) return address;

    const latitude = session.venue?.latitude;
    const longitude = session.venue?.longitude;
    return venueHasPortugueseCoordinates(latitude, longitude)
      ? latitude + ',' + longitude : session.city;
  }

  private calendarStartUtc(): string {
    return this.toIcsUtc(new Date(this.session?.gameDate ?? ''));
  }

  /** Sessions have no stored duration: 90 minutes by default (same as the app). */
  private calendarEnd(): Date {
    return new Date(new Date(this.session?.gameDate ?? '').getTime() + 90 * 60_000);
  }

  private calendarEndUtc(): string {
    return this.toIcsUtc(this.calendarEnd());
  }

  private toIcsUtc(date: Date): string {
    return date.toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  }

  private escapeIcs(value: string): string {
    return value
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  retrySessionLoad(): void {
    this.loadSession();
  }

  private sessionDetailRequestId = 0;

  private loadSession(showPageLoader = true): void {
    if (!this.sessionId) {
      return;
    }

    // Silent refreshes and manual reloads can overlap; only the newest response
    // may replace the detail, show an error or clear the page loader.
    const requestId = ++this.sessionDetailRequestId;
    const isCurrentRequest = () => requestId === this.sessionDetailRequestId;

    if (showPageLoader) {
      this.loading = true;
    }
    this.errorMessage = '';
    this.detailRefreshWarning = '';

    this.sessionService.detail(this.sessionId)
      .pipe(
        timeout(10_000),
        retry({ count: 1 }),
        finalize(() => {
          // A silent refresh may supersede a manual reload; it must also
          // release the older reload's spinner when the latest request ends.
          if (isCurrentRequest()) {
            this.loading = false;
          }
        })
      )
      .subscribe({
        next: session => {
          if (!isCurrentRequest()) return;
          const promotedFromWaitlist = this.session?.id === session.id
            && this.session.waitlisted && !this.session.joined
            && session.joined && !session.waitlisted;
          this.session = session;
          if(this.officialSocialScoreSessionId!==null&&this.officialSocialScoreSessionId!==session.id){
            ++this.officialSocialScoreVersion;
            this.officialSocialScore=null;this.officialSocialScoreSessionId=null;
            this.officialSocialScoreError='';this.officialSocialScoreLoading=false;
          }
          if(session.canSharePublicly===true&&session.status==='COMPLETED'
             &&(session.joined||this.isCreator()))this.loadOfficialSocialScore();
          else{
            ++this.officialSocialScoreVersion;
            this.officialSocialScore=null;this.officialSocialScoreSessionId=null;
            this.officialSocialScoreError='';this.officialSocialScoreLoading=false;
          }
          if(this.sessionMemoriesLoadedId!==null&&this.sessionMemoriesLoadedId!==session.id){
            ++this.sessionMemoriesVersion;
            this.sessionMemoriesPending=false;
            this.sessionMemories=[];this.sessionMemoriesLoadedId=null;
            this.sessionMemoriesLoading=false;this.sessionMemoriesError='';
          }
          if(session.canSharePublicly===true && this.currentUsername){
            if(this.sessionMemoriesLoadedId!==session.id)this.loadSessionMemories();
          }else{
            ++this.sessionMemoriesVersion;
            this.sessionMemories=[];this.sessionMemoriesLoadedId=null;
            this.sessionMemoriesLoading=false;this.sessionMemoriesError='';
          }
          if (promotedFromWaitlist) {
            this.actionError = '';
            this.actionSuccess = t('sessionDetail.waitlistPromoted');
          }
          if (!this.sessionContextLoading && (showPageLoader || !this.sessionContext)) {
            this.loadSessionContext(session.id);
          }
          if (session.status === 'COMPLETED' && session.joined && !this.isCreator()) {
            this.loadPostGameCommunities(session.id);
          } else {
            this.postGameCommunities = [];
          }
          // The organiser keeps seeing who confirmed through the link after kick-off (teams, payments).
          if (this.isCreator()
              && this.guestRequestsLoadedForSession !== session.id) {
            this.guestRequestsLoadedForSession = session.id;
            this.loadGuestRequests();
          }
          // Rating eligibility is determined after the participant roster loads,
          // not from the joined flag alone.
          if (session.creatorUsername) {
            this.loadCreatorReliability(session.creatorUsername);
          }

          if (!this.isCreator()) {
            this.participants = [];
            this.showAttendanceManager = false;
          }

          if (!this.canGenerateTeams()) {
            this.teamSuggestion = undefined;
            this.teamsError = '';
          }

          if (session.joined || this.isCreator()) {
            // Creator has organizer guest controls; ordinary members get only a
            // minimal approved-guest display roster from a separately guarded API.
            this.loadSessionParticipants(!showPageLoader);
            if (session.joined && !this.isCreator()) this.loadMemberConfirmedGuests(!showPageLoader);
            this.loadWaitlist();
          } else {
            this.memberConfirmedGuests=[];
            this.memberConfirmedGuestsError='';
            this.sessionParticipants = [];
            this.teamAParticipants = [];
            this.teamBParticipants = [];
            this.confirmedTeams = false;
            this.sessionParticipantsError = '';
          }

          // Preserve the visible conversation across silent roster refreshes.
          // Deep-linked chat opens only after membership has been verified.
          if (!this.canSendChat()) {
            ++this.attachmentCheckVersion;
            this.attachmentAvailable = false;
            this.attachmentFile = null;
            this.closeSessionAttachmentPreview();
            this.sessionChatOpen = false;
            this.messages = [];
            this.chatError = '';
          }
        },
        error: () => {
          if (!isCurrentRequest()) return;
          if (showPageLoader) {
            this.errorMessage = t('feedback.session.detailsError');
          } else {
            this.detailRefreshWarning = t('feedback.session.detailsRefreshError');
          }
        }
      });
  }

  private loadCreatorReliability(username: string): void {
    this.reliabilityLoading = true;
    this.reliabilityError = '';

    this.reliabilityService.summary(username)
      .pipe(
        timeout(10_000),
        retry({ count: 1 }),
        finalize(() => this.reliabilityLoading = false)
      )
      .subscribe({
        next: summary => this.creatorReliability = summary,
        error: () => {
          this.creatorReliability = undefined;
          this.reliabilityError = t('feedback.session.reliabilityError');
        }
      });
  }

  private joinSuccessMessage(response: JoinSessionResponse): string {
    if (response.state === 'WAITLISTED') {
      return response.waitlistPosition
        ? t('feedback.session.waitlistedPos', { position: response.waitlistPosition })
        : t('feedback.session.waitlisted');
    }

    return t('feedback.session.joined');
  }

  private errorFrom(error: HttpErrorResponse, fallback: string): string {
    const apiMessage = error.error?.message;
    return typeof apiMessage === 'string' && apiMessage.trim()
      ? apiMessage
      : fallback;
  }

  private readCurrentUsername(): string | null {
    const token = localStorage.getItem('t');
    if (!token) {
      return null;
    }

    try {
      return this.jwtHelper.decodeToken(token)?.sub ?? null;
    } catch {
      return null;
    }
  }
}
