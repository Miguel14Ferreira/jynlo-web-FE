import { ZoomableImageComponent } from '../../shared/zoomable-image.component';
import { currentAppLanguage } from '../../i18n/i18n.service';
import { isSingleEmoji } from '../../shared/emoji-catalog/emoji-utils';
import { InboxPostCardComponent } from './inbox-post-card.component';
import { readSharedPostId } from '../social-feed/post-save-share.component';
import { HttpClient } from '@angular/common/http';
import { environment } from 'src/environment/environment';
import { playerAvatarUrl } from '../../shared/player-avatar';
import { TypingBubbleComponent } from '../../shared/typing-bubble.component';
import { reportSlowSend } from '../../shared/slow-send-report';
import { AcceptedMessagePeer, IncomingMessageRequest, MessageRequestsService } from '../../services/message-requests.service';
import { RequestComposePaneComponent } from '../../shared/message-requests/request-compose-pane.component';
import { MessageComposeService } from '../../services/message-compose.service';
import { AutoGrowDirective } from '../../shared/auto-grow.directive';
import { linkParts } from '../../shared/link-parts';
import { ActiveChatService } from '../../services/active-chat.service';
import { appTranslate, appLocale } from '../../i18n/i18n.service';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, OnDestroy, OnInit, AfterViewChecked, ViewChild, ChangeDetectionStrategy, Optional, HostListener, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageRequestsPanelComponent } from '../../shared/message-requests/message-requests-panel.component';
import { JwtHelperService } from '@auth0/angular-jwt';
import { catchError, finalize, forkJoin, map, Observable, of, Subscription, tap, TimeoutError, timeout, auditTime } from 'rxjs';
import { appTranslate as t } from '../../i18n/i18n.service';
import { SessionDetail } from '../model/session-detail';
import { ChatSearchResponse, InboxApiService, InboxKind as InboxApiKind, InboxSummary } from '../../services/inbox-api.service';
import { ConversationMuteService, MutedConversation, isConversationMuted } from '../../services/conversation-mute.service';

import { TranslatePipe } from '../../i18n/translate.pipe';
import { CommunityService } from '../../services/community.service';
import type { CommunityProfile } from '../model/community-profile';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { SessionService } from '../../services/session.service';
import { DirectChatService } from '../../services/direct-chat.service';
import type { PrivateGroup } from '../../services/private-group.service';
import { CommunityTimelineService } from '../../services/community-timeline.service';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';
import { DirectCallClientService } from '../../services/direct-call-client.service';
import { ProfileQuickViewService } from '../../services/profile-quick-view.service';
import { ChatTypingTracker } from '../../services/chat-typing-tracker';
import { chatContinuesGroup, chatDaySeparator, chatFullTimeLabel, chatTimeLabel } from '../../shared/chat-thread-presentation';
import { chatMediaPreviewKind } from '../../shared/chat-media-preview';
import { readPastedChatImage } from '../../shared/chat-clipboard-image';
import { ChatImageInViewDirective } from '../../shared/chat-image-in-view.directive';
import { ChatReactionsComponent } from '../../shared/chat-reactions/chat-reactions.component';
import { DirectChatMessage } from '../model/direct-chat';
import { SessionMessage } from '../model/session-message';
import { CommunityTimelineEntry } from '../../services/community-timeline.service';
import {
  InboxConversation, InboxFilter, InboxKind, InboxMessage,
  inboxKey, matchesInboxSearch, mergeInboxMessages, orderInbox
} from './inbox.model';
import type { InboxRowAction } from './inbox-conversation-list.component';
/** Per-user list choices (pinned, archived, deleted for me, marked unread), same as the app. */
export interface ConversationPref { kind: string; id: string; pinnedAt: string | null; archivedAt: string | null; clearedAt: string | null; markedUnread: boolean }
import { RecoverableSend, restorePendingSends, savePendingSends } from './pending-send-session';
import { encodeSticker, readSticker } from '../../shared/chat-stickers/chat-stickers';
import { ChatStickerComponent } from '../../shared/chat-stickers/chat-sticker.component';
import { GifChoice, encodeGiphyText, findGiphy, readGifProviderKey, readGiphyText } from './gif-picker.client';
import { ChatLocation, chatLocationText, osmEmbedUrl, readChatLocation } from '../../shared/chat-location';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ShareChoice, ShareKind, encodeShareMessage, readSharedMessage } from './share-message';
import { GiphyEmbedComponent } from './giphy-embed.component';
import { InboxEmojiGifPickerComponent } from './inbox-emoji-gif-picker.component';
import { InboxShareMenuComponent } from './inbox-share-menu.component';
import { InboxSharePickerComponent } from './inbox-share-picker.component';
import { InboxHistorySearchComponent } from './inbox-history-search.component';
import { ConversationDetailsPanelComponent, DetailsFile, DetailsMember } from './conversation-details-panel.component';
import { InboxPeopleResultsComponent } from './inbox-people-results.component';
import { InboxConversationListComponent, InboxListFormatters } from './inbox-conversation-list.component';
import { findCuratedGifs } from './curated-gifs';
import { InboxStoryCardComponent } from './inbox-story-card.component';
import { InboxCallUpCardComponent } from './inbox-callup-card.component';
import { CallUpChoice, encodeCallUp, readCallUp } from './callup-message';
import { InboxPollCardComponent } from './inbox-poll-card.component';
import { POLL_TEMPLATES } from './poll-message';
import { ChatPollContent, encodePoll, POLL_MAX_OPTION, POLL_MAX_OPTIONS, POLL_MAX_QUESTION, readPoll } from './poll-message';
import { storyIdFromChatText, storyShareFromChatText } from './inbox-story-share';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';
import { SportsTeamsService, TeamContentEntry } from '../../services/sports-teams.service';

export const VOICE_NOTE_MAX_DURATION_MS = 5 * 60_000;
const VOICE_NOTE_AUDIO_BITRATE = 48_000;

@Component({
  selector: 'app-messages-center',
  standalone: true,
  imports: [JyIconComponent, CommonModule, FormsModule, RouterLink, TranslatePipe, ChatReactionsComponent, GiphyEmbedComponent, InboxConversationListComponent, InboxEmojiGifPickerComponent, ChatStickerComponent, InboxShareMenuComponent, InboxSharePickerComponent, InboxHistorySearchComponent, ChatImageInViewDirective, InboxStoryCardComponent, InboxCallUpCardComponent, InboxPostCardComponent, InboxPollCardComponent, AutoGrowDirective, MessageRequestsPanelComponent, RequestComposePaneComponent, TypingBubbleComponent, InboxPeopleResultsComponent, ConversationDetailsPanelComponent, ZoomableImageComponent],
  templateUrl: './messages-center.component.html',
  styleUrls: ['./messages-center.component.css', './messages-center-premium.component.css', './messages-center-v3-finish.css', './messages-center-embedded.css'],
  changeDetection: ChangeDetectionStrategy.Eager
})
export class MessagesCenterComponent implements OnInit, OnDestroy, AfterViewChecked, OnChanges {
  /** Reuse the exact Messages conversation in the community detail, without a second chat client. */
  @Input() embeddedCommunityId: number | null = null;
  /** Same for a team's "Mensagens" tab: the team chat is the Messages conversation. */
  @Input() embeddedTeamId: number | null = null;
  /** Same for a game page: its chat is the Messages conversation of that game. */
  @Input() embeddedSessionId: number | null = null;
  /** Compact single-column mode for the floating chat window (list, then one conversation). */
  @Input() dock = false;
  /** The floating window is minimised: its chat is not on screen. */
  @Input() dockHidden = false;
  // Unit tests construct this component with `new` (no injection context).
  private readonly activeChat = (() => { try { return inject(ActiveChatService, { optional: true }); } catch { return null; } })();
  get embedded(): boolean { return this.embeddedCommunityId !== null || this.embeddedTeamId !== null || this.embeddedSessionId !== null; }
  private embeddedReady = false;
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['dockHidden'] && !changes['dockHidden'].firstChange) this.syncViewing();
    if (changes['embeddedCommunityId'] && this.embeddedReady && this.embeddedCommunityId) {
      this.queueDeepLink('community', String(this.embeddedCommunityId));
    }
    if (changes['embeddedTeamId'] && this.embeddedReady && this.embeddedTeamId) {
      this.queueDeepLink('team', String(this.embeddedTeamId));
    }
    if (changes['embeddedSessionId'] && this.embeddedReady && this.embeddedSessionId) {
      this.queueDeepLink('session', String(this.embeddedSessionId));
    }
  }
  /** Stable wrappers preserve the existing date, preview and unread formatting rules. */
  readonly conversationListFormatters: InboxListFormatters = {
    date: value => this.formatDate(value),
    time: value => this.formatInboxListTime(value),
    kind: kind => this.kindLabel(kind),
    preview: value => this.displayMessagePreview(value),
    unread: conversation => this.unreadBadgeText(conversation)
  };
  @ViewChild('previewLog') previewLog?: ElementRef<HTMLElement>;
  @ViewChild('composerTextarea') composerTextarea?: ElementRef<HTMLTextAreaElement>;

  conversations: InboxConversation[] = [];
  readonly failedAvatarKeys = new Set<string>();
  selectedKey: string | null = null;
  mutedConversations: MutedConversation[] = [];
  muteLoading = false;
  muteError = '';
  contactPreviewOpen = false;
  /** Compact message actions are visible on hover, or explicitly by tap. */
  openMessageActionsId:number|null=null;
  toggleMessageActions(id:number):void {
    this.openMessageActionsId=this.openMessageActionsId===id?null:id;
  }
  messages: InboxMessage[] = [];
  filter: InboxFilter = 'all';
  /** WhatsApp-style list: Jogos and Equipas behind «+», the rarer options in «⋯». */
  filtersExpanded = false;
  inboxMenuOpen = false;
  search = '';
  loading = false;
  previewLoading = false;
  previewError = false;
  failedSources: InboxKind[] = [];
  serverSummariesAvailable = true;
  private summaryVersion = 0;
  private readVersion = 0;
  /** Only a confirmed response about the currently selected private peer applies. */
  private peerReadCursor: number | null = null;
  private peerReceiptVersion = 0;
  private readonly ownReadSyncVersions = new Map<string, number>();
  private peerReceiptCheckedAt = 0;
  /** Token active when this inbox mounted; a different login must not inherit receipts. */
  private receiptSessionToken: string | null = null;
  private summaryTimer?: ReturnType<typeof setInterval>;
  private receiptTimer?: ReturnType<typeof setInterval>;
  // A precise selected-session timer closes live previews at kickoff rather
  // than waiting for the 45-second inbox summary refresh.
  private sessionCutoffTimer?: ReturnType<typeof setTimeout>;
  private attachmentRetryTimer?: ReturnType<typeof setTimeout>;
  /** Only a foreground inbox can acknowledge messages as actually viewed. */
  private isPageActive(): boolean {
    return document.visibilityState === 'visible' && document.hasFocus();
  }
  /** Focus loss can happen without a visibilitychange (e.g. another window). */
  private readonly onWindowBlur = (): void => {
    if (this.voiceRecording || this.voiceFinalizing) this.cancelVoiceRecording();
  };
  private readonly onAuthStorageChange = (event: StorageEvent): void => {
    // localStorage changes in *other* tabs on the same origin.
    if ((event.key === 't' || event.key === null) && !this.isAttachmentIdentityCurrent()) {
      this.clearMediaOnAccountChange();
    }
  };
  private accountSessionRevoked = false;
  private clearMediaOnAccountChange(): void {
    if (this.accountSessionRevoked) return;
    this.accountSessionRevoked = true;
    // A previous account must not remain visible in a mounted inbox.
    // Keep tab-scoped uncertain-send storage partitioned by its ORIGINAL
    // login so it cannot be inherited or silently resent by the new login.
    ++this.inboxVersion;
    ++this.selectionVersion;
    ++this.composerVersion;
    ++this.historyLocateVersion;
    ++this.messageSearchVersion;
    ++this.summaryVersion;
    ++this.peerReceiptVersion;
    this.conversations = [];
    this.failedAvatarKeys.clear();
    this.selectedKey = null;
    this.messages = [];
    this.draft = '';
    this.replyingTo = null;
    this.drafts.clear();
    this.replyDrafts.clear();
    this.pendingByConversation.clear();
    this.inFlightByConversation.clear();
    this.confirmedWhileSending.clear();
    this.sendingKeys.clear();
    this.verifyingKeys.clear();
    this.verifyingPendingByConversation.clear();
    this.sendErrorsByConversation.clear();
    this.seenRealtimeIds.clear();
    this.realtimeDuringLoad.clear();
    this.sessionKickoffs.clear();
    this.ownReadSyncVersions.clear();
    this.currentUsername = '';
    this.pendingDeepLinkKey = null;
    this.observedDeepLinkKey = null;
    this.composerAllowed = false;
    this.composerAccessLoading = false;
    this.composerError = '';
    this.deliveryUncertain = false;
    this.deliveryChecking = false;
    this.sending = false;
    this.loading = false;
    this.previewLoading = false;
    this.previewError = false;
    this.newMessagesPending = 0;
    this.resetMessageSearch();
    this.typing.stop();
    if (this.sessionCutoffTimer) clearTimeout(this.sessionCutoffTimer);
    this.sessionCutoffTimer = undefined;
    this.recentThreadCache.clear();
    this.clearAttachmentRetry();
    ++this.attachmentViewVersion;
    this.attachmentReady = false;
    this.setSelectedAttachment(null);
    this.selectedGif = null;
    this.selectedShare = null;
    this.selectedCallUp = null;
    this.selectedPoll = null;
    this.closeSharePicker();
    this.closeAttachmentMenu();
    ++this.mutationVersion;
    this.openMessageActionsId=null;
    this.cancelMessageMutation();
    this.closeEmojiPicker();
    this.cancelVoiceRecording();
    this.clearAttachmentPreviews();
  }
  private readonly onPageActive = (): void => {
    // Browser timers can be suspended during sleep/backgrounding. Re-evaluate
    // the session's real kickoff before showing a previously loaded Blob.
    this.scheduleSelectedSessionCutoff();
    // Never keep capturing microphone audio while another tab is foregrounded.
    if (!this.isPageActive()) {
      if (this.voiceRecording || this.voiceFinalizing) this.cancelVoiceRecording();
      return;
    }
    if (!this.isAttachmentIdentityCurrent()) {
      this.clearMediaOnAccountChange();
      return;
    }
    if (this.selectedKey) this.markRenderedRead(this.selectedKey);
    this.refreshPeerReadReceipt(true);
    // A laptop may have resumed without a socket reconnect notification.
    // Only GET server history; never retry an ambiguous message POST.
    this.reconcilePendingDeliveries(false);
  };
  realtimeConnected = false;
  everConnected = false;
  draft = '';
  /** The upload composer stays hidden until the authenticated backend confirms private storage readiness. */
  attachmentReady = false;
  // Invalidate in-flight private media responses on chat navigation or teardown.
  private attachmentViewVersion = 0;
  get attachmentControlsReady(): boolean {
    return this.attachmentReady && this.isAttachmentIdentityCurrent() && this.isSelectedSessionOpen();
  }
  selectedAttachment: File | null = null;
  extraSelectedAttachments: {file: File; url: string | null}[] = [];
  readonly maxChatFiles = 4;
  readonly maxChatBytes = 40 * 1024 * 1024;
  get selectedChatFiles(): File[] {
    return [...(this.selectedAttachment ? [this.selectedAttachment] : []), ...this.extraSelectedAttachments.map(x => x.file)];
  }
  selectedAttachmentPreviewUrl: string | null = null;
  // GIPHY media is NOT copied to R2: only validated CDN URLs travel as chat text.
  selectedGif: GifChoice | null = null;
  selectedShare: ShareChoice | null = null;
  /** Convocatória: one of my upcoming sessions, sent as its own message. */
  selectedCallUp: CallUpChoice | null = null;
  selectedPoll: ChatPollContent | null = null;
  pollEditorOpen = false;
  /** Quick polls friends use before a game ("Quem leva bola?"). */
  readonly pollTemplates = POLL_TEMPLATES;
  applyPollTemplate(tpl: { question: string; options: string[] }): void {
    this.pollQuestion = t(tpl.question);
    this.pollOptions = tpl.options.map(o => t(o));
    this.pollInvalid = false;
  }
  pollQuestion = '';
  pollOptions: string[] = ['', ''];
  pollInvalid = false;
  readonly pollMaxQuestion = POLL_MAX_QUESTION;
  readonly pollMaxOption = POLL_MAX_OPTION;
  readonly pollMaxOptions = POLL_MAX_OPTIONS;
  callUpPickerOpen = false;
  callUpLoading = false;
  callUpError = false;
  callUpChoices: CallUpChoice[] = [];
  private callUpVersion = 0;
  attachmentMenuOpen = false;
  sharePickerOpen = false;
  sharePickerLoading = false;
  sharePickerError = false;
  sharePickerTab: ShareKind = 'profile';
  sharePickerSearch = '';
  shareChoices: ShareChoice[] = [];
  private sharePickerVersion = 0;
  get visibleShareChoices(): ShareChoice[] {
    const q = this.sharePickerSearch.trim().toLocaleLowerCase();
    return this.shareChoices.filter(i => i.kind === this.sharePickerTab
      && (!q || (i.title + ' ' + i.subtitle).toLocaleLowerCase().includes(q)));
  }
  voiceRecording = false;
  voiceFinalizing = false;
  voiceElapsedSeconds = 0;
  readonly voiceMaxSeconds = VOICE_NOTE_MAX_DURATION_MS / 1000;
  get voiceElapsedLabel(): string {
    const seconds = this.voiceElapsedSeconds;
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }
  voicePreviewUrl: string | null = null;
  voicePreviewPlaying = false;
  voicePreviewMuted = false;
  voicePreviewDuration = 0;
  voicePreviewPosition = 0;
  private voicePreviewPlayer: HTMLAudioElement | null = null;

  voicePreviewProgress(): number {
    return this.voicePreviewDuration > 0
      ? Math.min(100, Math.max(0, Math.round(this.voicePreviewPosition / this.voicePreviewDuration * 100)))
      : 0;
  }

  voicePreviewTimeLabel(): string {
    const format = (seconds: number) => {
      const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
      return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
    };
    return format(this.voicePreviewPosition) + ' / ' + format(this.voicePreviewDuration);
  }

  toggleVoicePreview(player: HTMLAudioElement): void {
    if (!this.voicePreviewUrl || !this.selectedAttachment || this.sending || this.deliveryUncertain) return;
    if (player.paused) {
      for (const other of this.voicePlayers.values()) {
        if (!other.paused) other.pause();
      }
      void player.play().catch(() => { /* Browser remains authoritative. */ });
    } else {
      player.pause();
    }
  }

  onVoicePreviewTimeUpdate(player: HTMLAudioElement): void {
    if (!this.voicePreviewUrl) return;
    this.voicePreviewPlayer = player;
    if (Number.isFinite(player.duration) && player.duration > 0)
      this.voicePreviewDuration = player.duration;
    if (Number.isFinite(player.currentTime) && player.currentTime >= 0)
      this.voicePreviewPosition = player.currentTime;
  }

  onVoicePreviewPlaybackEvent(player: HTMLAudioElement): void {
    if (!this.voicePreviewUrl) {
      if (!player.paused) player.pause();
      this.voicePreviewPlaying = false;
      return;
    }
    this.onVoicePreviewTimeUpdate(player);
    this.voicePreviewPlaying = !player.paused && !player.ended;
    if (this.voicePreviewPlaying) {
      for (const other of this.voicePlayers.values()) {
        if (!other.paused) other.pause();
      }
    }
  }

  seekVoicePreview(player: HTMLAudioElement, event: Event): void {
    if (!Number.isFinite(player.duration) || player.duration <= 0) return;
    const percent = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(percent)) return;
    player.currentTime = Math.max(0, Math.min(player.duration, percent * player.duration / 100));
    this.onVoicePreviewTimeUpdate(player);
  }

  toggleVoicePreviewMute(player: HTMLAudioElement): void {
    player.muted = !player.muted;
    this.voicePreviewMuted = player.muted;
  }
  private voiceRecorder: MediaRecorder | null = null;
  private voiceStream: MediaStream | null = null;
  private voiceTimer?: ReturnType<typeof setTimeout>;
  private voiceElapsedTimer?: ReturnType<typeof setInterval>;
  private voiceGeneration = 0;
  readonly attachmentPreviews = new Map<number, string>();
  readonly attachmentLoading = new Set<number>();
  readonly extraAttachmentPreviews = new Map<string, string>();
  readonly extraAttachmentLoading = new Set<string>();
  readonly inlineImageFailures = new Set<number>();
  expandedImageId: number | null = null;
  // Only transient playback state is retained. URLs remain private and are
  // revoked whenever the chat, account or active session changes.
  readonly voicePlaying = new Set<number>();
  readonly voiceMuted = new Set<number>();
  private readonly voicePlayers = new Map<number, HTMLAudioElement>();
  private readonly voiceDurations = new Map<number, number>();
  private readonly voicePositions = new Map<number, number>();
  private readonly voiceAutoplayRequested = new Set<number>();
  emojiPickerOpen = false;
  pickerTab: 'emoji' | 'gif' | 'sticker' = 'emoji';
  gifQuery = '';
  gifResults: GifChoice[] = [];
  gifLoading = false;
  gifError = '';
  gifAvailable: boolean | null = null;
  gifHasMore = false;
  gifSelectingId: string | null = null;
  private gifApiKey = '';
  private gifRequestVersion = 0;
  private gifTimer?: ReturnType<typeof setTimeout>;
  private gifSearchAbort?: AbortController;
  private gifDownloadAbort?: AbortController;
  private gifConfigAbort?: AbortController;
  readonly gifCategories = [
    { icon: '😂', phrase: 'funny' }, { icon: '❤️', phrase: 'love' },
    { icon: '⚽', phrase: 'football' }, { icon: '👍', phrase: 'yes' },
    { icon: '🎉', phrase: 'celebration' }, { icon: '🏆', phrase: 'victory' }
  ];
  readonly composerEmojis = [
    '😀', '😃', '😄', '😁', '😂', '🤣', '😊', '😍', '🥰', '😘',
    '😎', '🥳', '😢', '😭', '😮', '😅', '😉', '🤔', '🙏', '👏',
    '👍', '👎', '💪', '🙌', '❤️', '🔥', '💯', '✨', '🎉', '✅',
    '⚽', '🏀', '🏐', '🎾', '🏓', '🚴', '🏃', '🏆', '🥇', '🎯',
    '😇', '😜', '🤩', '🥹', '🤗', '🤝', '💚', '💕', '🚀', '🎊',
    '💬', '👀', '🤷', '😴', '😤', '🥲', '🫶', '💥', '🎮', '🎵'
  ];
  replyingTo: InboxMessage | null = null;
  editingMessageId: number | null = null;
  editDraft = '';
  confirmingDeleteMessageId: number | null = null;
  mutationPending = false;
  mutationError = '';
  private mutationVersion = 0;
  sending = false;
  deliveryUncertain = false;
  deliveryChecking = false;
  composerAccessLoading = false;
  composerAccessError = false;
  composerAllowed = false;
  composerError = '';
  private composerVersion = 0;
  private readonly drafts = new Map<string, string>();
  // A short-lived in-memory view avoids reloading an already-visited thread
  // just to switch back. Never persist private content or object URLs.
  private readonly recentThreadCache = new Map<string, {
    messages: InboxMessage[]; expiresAt: number
  }>();
  // Text and reply target form one draft. Switching chat must never turn
  // a quoted reply into a plain message, or leak the quote to another chat.
  private readonly replyDrafts = new Map<string, InboxMessage>();
  private readonly pendingByConversation = new Map<string, RecoverableSend>();
  private restorePendingAfterInitialInbox = false;
  // Send and delivery checks belong to conversations, not the entire inbox.
  // A delayed response must not lock or mutate a different selected thread.
  private readonly sendingKeys = new Set<string>();
  /** Match an AFTER_COMMIT socket event that beats the POST timeout/error. */
  private readonly inFlightByConversation = new Map<string, RecoverableSend>();
  private readonly confirmedWhileSending = new Map<string, InboxMessage>();
  private readonly verifyingKeys = new Set<string>();
  /** Identifies the exact send being verified; stale GET cleanup cannot unlock a newer send. */
  private readonly verifyingPendingByConversation = new Map<string, RecoverableSend>();
  private lastPendingRecheckAt = 0;
  private readonly sendErrorsByConversation = new Map<string, string>();
  private readonly subscriptions = new Subscription();
  private readonly jwt = new JwtHelperService();
  private currentUsername = '';
  private selectionVersion = 0;
  private inboxVersion = 0;
  private scrollRequested = false;
  newMessagesPending = 0;
  messageSearchOpen = false;
  messageSearchTerm = '';
  messageSearchResults: InboxMessage[] = [];
  selectedSearchResultId: number | null = null;
  searchResultNotInPreview = false;
  messageSearchLoading = false;
  messageSearchError = false;
  messageSearchSearched = false;
  messageSearchHasMore = false;
  messageSearchPage = 0;
  private messageSearchVersion = 0;
  historicalPreview = false;
  historyLocateLoading = false;
  historyLocateError = false;
  private historyLocateVersion = 0;
  private pendingScrollToMessageId: number | null = null;
  private readonly seenRealtimeIds = new Set<string>();
  private readonly realtimeDuringLoad = new Map<number, InboxMessage>();
  private pendingDeepLinkKey: string | null = null;
  private observedDeepLinkKey: string | null = null;
  private readonly sessionKickoffs = new Map<number, number>();
  readonly typing: ChatTypingTracker;

  constructor(
    private readonly contacts: CommunityService,
    private readonly groups: CommunityGroupsService,
    private readonly sessions: SessionService,
    private readonly direct: DirectChatService,
    private readonly timeline: CommunityTimelineService,
    private readonly realtime: DirectChatRealtimeService,
    private readonly inboxApi: InboxApiService,
    @Optional() private readonly route: ActivatedRoute | null = null,
    @Optional() public readonly calls: DirectCallClientService | null = null,
    @Optional() private readonly profilePeek: ProfileQuickViewService | null = null,
    @Optional() private readonly conversationMutes: ConversationMuteService | null = null,
    @Optional() private readonly teams: SportsTeamsService | null = null
  ) {
    this.typing = new ChatTypingTracker(realtime);
  }

  isMuted(conversation: InboxConversation): boolean {
    return isConversationMuted(this.mutedConversations, conversation.kind, conversation.id);
  }

  toggleConversationMute(conversation: InboxConversation): void {
    if (!this.conversationMutes || this.muteLoading) return;
    this.muteLoading = true;
    this.muteError = '';
    const next = !this.isMuted(conversation);
    this.conversationMutes.set(conversation.kind, conversation.id, next).subscribe({
      next: () => {
        this.muteLoading = false;
        const others = this.mutedConversations.filter(item =>
          !(item.kind === conversation.kind && item.id.toLowerCase() === String(conversation.id).toLowerCase()));
        this.mutedConversations = next
          ? [...others, {kind: conversation.kind, id: String(conversation.id).toLowerCase()}] : others;
      },
      error: () => {
        this.muteLoading = false;
        this.muteError = t('chat.muteFailed');
      }
    });
  }

  private loadConversationMutes(): void {
    if (!this.conversationMutes) return;
    this.conversationMutes.list().subscribe({
      next: items => this.mutedConversations = items,
      error: () => { this.muteError = t('chat.muteFailed'); }
    });
  }

  private readonly profileRouter=inject(Router);
  private readonly profileHttp=(() => { try { return inject(HttpClient, { optional: true }); } catch { return null; } })();
  /** Usernames that already have a direct conversation (not repeated under "Mais contas"). */
  get directPeers(): string[] {
    const next = this.conversations.filter(c => c.kind === 'direct').map(c => String(c.id));
    if (next.join('|') !== this.directPeersCache.join('|')) this.directPeersCache = next;
    return this.directPeersCache;
  }
  private directPeersCache: string[] = [];
  get me(): string { return this.currentUsername; }
  /** "Mais contas": a friend opens the chat; anyone else gets the message-request composer. */
  openPersonChat(username: string): void {
    this.search = '';
    // Clicking the same person again (after closing the chat) must open it again.
    this.observedDeepLinkKey = null;
    this.queueDeepLink('direct', username);
    void this.profileRouter.navigate(['/menu/messages'], { queryParams: { kind: 'direct', id: username } });
  }
  composeToPerson(username: string): void {
    this.search = '';
    this.composeService.open(username);
  }
  openContact(username: string | null | undefined): void {
    if(!username?.trim())return;
    const safeUsername=username.trim().replace(/^@/,'');
    if(!/^[\p{L}\p{N}_.-]{1,80}$/u.test(safeUsername))return;
    void this.profileRouter.navigate(['/menu/profiles',safeUsername]);
  }

  get callsEnabled(): boolean {
    return this.calls?.available$.value === true;
  }

  recheckCalls(): void {
    this.calls?.refreshAvailability();
  }

  startCall(conversation: InboxConversation, media: 'voice' | 'video'): void {
    if (conversation.kind !== 'direct' || !this.composerAllowed || !this.callsEnabled) return;
    // Same as the app: a "voice" call is a call with the camera off that either person can turn on later.
    void this.calls?.start(String(conversation.id), 'video', media === 'video');
  }

  /** «Detalhes» panel (click the name at the top), like Instagram / WhatsApp and the app. */
  detailsOpen = false;
  detailsMembers(c: InboxConversation): DetailsMember[] {
    const g = this.groupMembers;
    if (c.kind === 'direct' || !g || g.key !== c.key) return [];
    return g.members.map(m => ({ username: m.username, fullName: m.fullName, photo: this.memberPhoto(m) }));
  }
  /** Files shared in the loaded history, newest first. */
  get detailsFiles(): DetailsFile[] {
    const key = this.selected?.key;
    return this.messages.filter(m => m.key === key && !m.deletedAt && !!m.attachmentName && !!m.attachmentMimeType && m.id > 0)
      .reverse().map(m => ({ key: String(m.id), name: m.attachmentName!, mime: m.attachmentMimeType!, ref: m,
        preview: this.attachmentPreviews.get(m.id) ?? null }));
  }
  /** Opens «Detalhes» and loads the photos and voice notes it shows, so they appear as in the app. */
  openDetails(): void {
    this.detailsOpen = true;
    // Always the current members: people join and leave while the chat stays open.
    this.refreshGroupMembers();
    const media = this.detailsFiles.filter(f => f.mime.startsWith('image/')).slice(0, 9);
    for (const f of media) {
      const m = f.ref as InboxMessage;
      if (!this.attachmentPreviews.has(m.id)) this.openAttachment(m, true);
    }
  }
  /** Image → full screen; voice note → load it to play in the panel; other files → download. Never hides a loaded photo. */
  private expandWhenLoaded: number | null = null;
  openDetailsFile(ref: unknown): void {
    const message = ref as InboxMessage;
    if (!message?.id) return;
    const mime = message.attachmentMimeType || '';
    if (mime.startsWith('image/')) {
      if (this.attachmentPreviews.has(message.id)) { this.detailsOpen = false; this.expandedImageId = message.id; }
      else { this.expandWhenLoaded = message.id; this.openAttachment(message, true); }
      return;
    }
    if (mime.startsWith('audio/')) {
      if (!this.attachmentPreviews.has(message.id)) this.openAttachment(message, true);
      return;
    }
    this.openAttachment(message);
  }
  /** Left a private group from the details panel: back to the list, which no longer shows it. */
  leftGroup(): void {
    this.backToList();
    this.loadInbox();
  }

  /** Members of the open group conversation, for the line under its name (as in WhatsApp). */
  groupMembers: { key: string; total: number; members: { username: string | null; fullName: string | null; profilePicUrl: string | null; guest: boolean }[] } | null = null;
  membersOpen = false;
  private loadGroupMembers(): void {
    this.membersOpen = false;
    this.detailsOpen = false;
    this.refreshGroupMembers();
  }
  /** Reloads the member list without closing anything: someone joined the game after the chat was opened. */
  private refreshGroupMembers(): void {
    const c = this.selected;
    if (!c || c.kind === 'direct') { this.groupMembers = null; return; }
    const key = c.key;
    if (!this.profileHttp) return;
    this.profileHttp.get<{ total: number; members: { username: string | null; fullName: string | null; profilePicUrl: string | null; guest: boolean }[] }>(
      environment.apiUrl + '/api/conversations/' + encodeURIComponent(c.kind) + '/' + encodeURIComponent(String(c.id)) + '/members'
    ).subscribe({
      next: r => { if (this.selected?.key === key) this.groupMembers = { key, total: r?.total ?? 0, members: Array.isArray(r?.members) ? r.members : [] }; },
      error: () => { if (this.selected?.key === key) this.groupMembers = null; }
    });
  }
  memberName(m: { username: string | null; fullName: string | null }): string {
    if (m.username && m.username.toLowerCase() === this.currentUsername.toLowerCase()) return appTranslate('Tu');
    return (m.fullName || m.username || '').split(/\s+/)[0] || (m.username ?? '');
  }
  /** "Ana, Rui, Tiago e mais 9 · 12 membros", with you last. */
  get membersLine(): string {
    const g = this.groupMembers;
    if (!g || g.key !== this.selected?.key || !g.total) return '';
    const me = this.currentUsername.toLowerCase();
    const others = g.members.filter(m => (m.username ?? '').toLowerCase() !== me);
    const mine = g.members.length !== others.length;
    const ordered = mine ? [...others, ...g.members.filter(m => (m.username ?? '').toLowerCase() === me)] : others;
    const total = appTranslate(g.total === 1 ? '1 membro' : '{{n}} membros', { n: g.total });
    if (g.total <= 4) return ordered.map(m => this.memberName(m)).join(', ') + ' · ' + total;
    const shown = others.slice(0, 3).map(m => this.memberName(m));
    return appTranslate('{{names}} e mais {{n}}', { names: shown.join(', '), n: g.total - shown.length }) + ' · ' + total;
  }
  memberPhoto(m: { profilePicUrl: string | null }): string | null {
    return playerAvatarUrl(m.profilePicUrl, environment.apiUrl);
  }

  /** The call going on in the open group conversation, if any (checked every 20 s). */
  groupCall: { key: string; active: boolean; participants: number; media: 'voice' | 'video' | null } | null = null;
  private groupCallTimer: ReturnType<typeof setInterval> | undefined;
  refreshGroupCall(): void {
    const c = this.selected;
    if (!c || c.kind === 'direct' || !this.calls || !this.callsEnabled) { this.groupCall = null; return; }
    if (!this.groupCallTimer) this.groupCallTimer = setInterval(() => this.refreshGroupCall(), 20_000);
    const key = c.key;
    this.calls.groupStatus(c.kind, String(c.id)).subscribe({
      next: st => { if (this.selected?.key === key) { this.groupCall = { key, active: !!st?.active, participants: st?.participants ?? 0, media: st?.media ?? null }; } },
      error: () => { if (this.selected?.key === key) this.groupCall = null; }
    });
  }
  /** Starts the group's call (or joins it). The first person also posts a line in the chat so members know. */
  async startGroupCall(conversation: InboxConversation, media: 'voice' | 'video'): Promise<void> {
    if (conversation.kind === 'direct' || !this.composerAllowed || !this.callsEnabled || !this.calls) return;
    const wasActive = this.groupCall?.key === conversation.key && this.groupCall.active;
    const ok = await this.calls.startGroup(conversation.kind, String(conversation.id), conversation.title, wasActive ? (this.groupCall?.media ?? media) : media);
    if (ok && !wasActive && this.selected?.key === conversation.key && !this.draft.trim()) {
      this.draft = media === 'video' ? appTranslate('📹 Comecei uma videochamada. Entra pelo botão no topo da conversa.')
        : appTranslate('📞 Comecei uma chamada. Entra pelo botão no topo da conversa.');
      this.sendMessage();
    }
    this.refreshGroupCall();
  }

  private teamPollTimer: ReturnType<typeof setInterval> | undefined;
  private viewingTimer: ReturnType<typeof setInterval> | undefined;
  private viewingKey: string | null = null;
  private viewingSentAt = 0;

  /** The conversation on screen right now, as the server should know it (no alerts for it). */
  private visibleConversation(): InboxConversation | null {
    if (this.dockHidden || typeof document === 'undefined' || document.visibilityState !== 'visible') return null;
    return this.selected ?? null;
  }

  private syncViewing(force = false): void {
    if (typeof this.inboxApi?.viewing !== 'function') return;
    const current = this.visibleConversation();
    const key = current?.key ?? null;
    const now = Date.now();
    if (key !== this.viewingKey && this.viewingKey) {
      const [kind, ...rest] = this.viewingKey.split(':');
      this.inboxApi.viewing({ kind: kind as InboxApiKind, id: rest.join(':') }, false)
        .pipe(timeout(8000), catchError(() => of(undefined))).subscribe();
    }
    if (current && (force || key !== this.viewingKey || now - this.viewingSentAt > 20_000)) {
      this.viewingSentAt = now;
      this.inboxApi.viewing({ kind: current.kind, id: String(current.id) }, true)
        .pipe(timeout(8000), catchError(() => of(undefined))).subscribe();
    }
    this.viewingKey = key;
  }

  @HostListener('document:visibilitychange')
  onViewingVisibility(): void { this.syncViewing(true); }

  ngOnInit(): void {
    this.loadSentRequests();
    this.activeChat?.register(this, () =>
      this.dockHidden || (typeof document !== 'undefined' && document.visibilityState !== 'visible')
        ? null : this.selectedKey);
    this.loadConversationMutes();
    if (this.teams) this.teamPollTimer = setInterval(() => this.pollSelectedTeam(), 8000);
    this.viewingTimer = setInterval(() => this.syncViewing(), 2000);
    // Angular reuses the component when only the query changes.
    this.embeddedReady = true;
    if (this.embeddedCommunityId) {
      this.filter = 'community';
      this.queueDeepLink('community', String(this.embeddedCommunityId));
    } else if (this.embeddedTeamId) {
      this.filter = 'team';
      this.queueDeepLink('team', String(this.embeddedTeamId));
    } else if (this.embeddedSessionId) {
      this.filter = 'session';
      this.queueDeepLink('session', String(this.embeddedSessionId));
    } else if (this.route?.queryParamMap) {
      this.subscriptions.add(this.route.queryParamMap.subscribe(params =>
        this.queueDeepLink(params.get('kind'), params.get('id'))));
    } else {
      this.queueDeepLink(
        this.route?.snapshot?.queryParamMap?.get('kind') ?? null,
        this.route?.snapshot?.queryParamMap?.get('id') ?? null);
      const compose = this.route?.snapshot?.queryParamMap?.get('compose');
      if (compose) this.composeService.open(compose);
    }
    try {
      const token = localStorage.getItem('t');
      this.receiptSessionToken = token;
      this.currentUsername = (token ? this.jwt.decodeToken(token)?.sub : '') || '';
    } catch { this.currentUsername = ''; this.receiptSessionToken = null; }
    // Provider settings can change while the user stays logged in.
    if (this.currentUsername) this.recheckCalls();
    // sessionStorage is scoped to this browser tab and exact login token.
    // Restore the original text ONLY as a blocked, uncertain draft. Never
    // submit it again without an explicit user action.
    if (this.receiptSessionToken && this.currentUsername) {
      const restored = restorePendingSends(this.currentUsername, this.receiptSessionToken);
      for (const pending of restored) {
        this.pendingByConversation.set(pending.key, pending);
        this.drafts.set(pending.key, pending.text);
      }
      this.restorePendingAfterInitialInbox = restored.length > 0;
    }

    this.subscriptions.add(this.realtime.messages$.subscribe(message => {
      const from = message.username1.toLowerCase();
      const to = message.username2.toLowerCase();
      const self = this.currentUsername.toLowerCase();
      if (!self || (from !== self && to !== self)) return;
      const peer = from === self ? message.username2 : message.username1;
      this.acceptRealtime(inboxKey('direct', peer), this.fromDirect(message, peer));
    }));
    // These events are pushed only AFTER_COMMIT by the server and address
    // the original sender. Unknown peers/sessions must never affect the UI.
    this.subscriptions.add(this.realtime.readReceipts$.subscribe(receipt => {
      this.acceptPersistedPeerReadReceipt(receipt);
    }));
    this.subscriptions.add(this.realtime.ownReads$.subscribe(read => {
      this.refreshOwnPersistedRead(read);
    }));
    this.subscriptions.add(this.realtime.communityMessages$.subscribe(message => {
      if (message.kind !== 'CHAT') return;
      this.acceptRealtime(inboxKey('community', message.communityId), this.fromCommunity(message));
    }));
    this.subscriptions.add(this.realtime.sessionMessages$.subscribe(message => {
      this.acceptRealtime(inboxKey('session', message.sessionId), this.fromSession(message));
    }));
    let connectedOnce = false;
    let disconnectedAfterAuth = false;
    let sawConnectionSignal = false;
    let failedBeforeFirstAuth = false;
    this.subscriptions.add(this.realtime.connected$.subscribe(connected => {
      this.realtimeConnected = connected;
      if (!connected) {
        if (connectedOnce) disconnectedAfterAuth = true;
        else if (sawConnectionSignal) {
          // The first false is the initial BehaviorSubject state, not a
          // transport failure. Another false before AUTH means the socket
          // failed and messages may have arrived after the initial REST GET.
          failedBeforeFirstAuth = true;
        }
        sawConnectionSignal = true;
        return;
      }
      this.everConnected = true;
      // Reconcile only after a genuine socket outage. This includes a failure
      // before the first successful AUTH: the initial history GET may be stale.
      // Repeated AUTH without a disconnect must never cause another GET.
      if (((connectedOnce && disconnectedAfterAuth)
          || (!connectedOnce && failedBeforeFirstAuth))
          && this.isReceiptSessionCurrent()) {
        this.loadInbox(true);
        this.refreshPeerReadReceipt(true);
      }
      connectedOnce = true;
      sawConnectionSignal = true;
      disconnectedAfterAuth = false;
      failedBeforeFirstAuth = false;
    }));

    this.realtime.connect();
    this.loadInbox();
    window.addEventListener('focus', this.onPageActive);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('storage', this.onAuthStorageChange);
    document.addEventListener('visibilitychange', this.onPageActive);
    this.summaryTimer = setInterval(() => {
      if (this.loading || !this.isReceiptSessionCurrent()) return;
      // Retry a failed membership lookup only after the normal 45s interval.
      // Otherwise keep the existing cheap, batched summary refresh.
      if (this.failedSources.length) this.loadInbox(true);
      else if (this.serverSummariesAvailable) this.refreshSummaries();
    }, 45_000);
    // Only an actively viewed private chat polls its receipt, at most once
    // every 15 seconds. Background tabs do not add API traffic.
    this.receiptTimer = setInterval(() => this.refreshPeerReadReceipt(), 15_000);
  }

  ngOnDestroy(): void {
    if (this.groupCallTimer) clearInterval(this.groupCallTimer);
    this.composeSub.unsubscribe();
    this.sentSub.unsubscribe();
    this.inboxRealtimeSub?.unsubscribe();
    this.activeChat?.unregister(this);
    if (this.viewingTimer) clearInterval(this.viewingTimer);
    this.dockHidden = true;
    this.syncViewing();
    if (this.teamPollTimer) clearInterval(this.teamPollTimer);
    if(this.mentionTimer)clearTimeout(this.mentionTimer);
    this.mentionQueryVersion++;
    this.recentThreadCache.clear();
    ++this.mutationVersion;
    this.typing.destroy();
    ++this.peerReceiptVersion;
    this.subscriptions.unsubscribe();
    window.removeEventListener('focus', this.onPageActive);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('storage', this.onAuthStorageChange);
    document.removeEventListener('visibilitychange', this.onPageActive);
    if (this.summaryTimer) clearInterval(this.summaryTimer);
    if (this.receiptTimer) clearInterval(this.receiptTimer);
    if (this.sessionCutoffTimer) clearTimeout(this.sessionCutoffTimer);
    this.sessionCutoffTimer = undefined;
    this.clearAttachmentRetry();
    this.closeEmojiPicker();
    this.closeSharePicker();
    this.closeAttachmentMenu();
    this.cancelVoiceRecording();
    ++this.attachmentViewVersion;
    this.clearAttachmentPreviews();
    this.setSelectedAttachment(null);
    // The navbar owns the shared socket lifecycle. Never disconnect it here.
  }

  timeLabel(value: string): string { return chatTimeLabel(value); }
  fullTimeLabel(value: string): string { return chatFullTimeLabel(value); }

  dayLabelAt(index: number): string {
    const current = this.messages[index];
    return current ? chatDaySeparator(current.createdAt,
      index > 0 ? this.messages[index - 1].createdAt : null) : '';
  }

  continuesGroupAt(index: number): boolean {
    if (index <= 0) return false;
    const current = this.messages[index], previous = this.messages[index - 1];
    return chatContinuesGroup(current.sender, current.createdAt,
      previous.sender, previous.createdAt);
  }

  private isNearPreviewBottom(): boolean {
    const log = this.previewLog?.nativeElement;
    return !log || log.scrollHeight - log.scrollTop - log.clientHeight < 120;
  }

  /** Close a composer warning (never the "delivery not confirmed" one, which needs an answer). */
  dismissComposerError(): void {
    if (this.deliveryUncertain) return;
    this.composerError = '';
    if (this.selectedKey) this.sendErrorsByConversation.delete(this.selectedKey);
  }

  /** Opening a chat shows the latest messages, even while images and GIFs are still loading. */
  private stickToBottomUntil = 0;
  private lastAutoScrollTop = -1;
  private observedLog: HTMLElement | null = null;
  private readonly onLogMediaLoaded = (): void => {
    const log = this.previewLog?.nativeElement;
    if (!log || this.historicalPreview || this.pendingScrollToMessageId !== null) return;
    if (Date.now() < this.stickToBottomUntil || this.isNearPreviewBottom()) {
      log.scrollTop = log.scrollHeight;
      this.lastAutoScrollTop = log.scrollTop;
    }
  };

  onPreviewLogScroll(): void {
    const log = this.previewLog?.nativeElement;
    // The person scrolled up by themselves: stop pulling the view to the bottom.
    if (log && this.lastAutoScrollTop >= 0 && log.scrollTop < this.lastAutoScrollTop - 40) this.stickToBottomUntil = 0;
    if (this.isNearPreviewBottom()) {
      this.newMessagesPending = 0;
      if (this.selectedKey) this.markRenderedRead(this.selectedKey);
    }
  }

  jumpToLatestMessages(): void {
    if (this.historicalPreview || !this.previewLog?.nativeElement) return;
    const log = this.previewLog.nativeElement;
    log.scrollTop = log.scrollHeight;
    this.newMessagesPending = 0;
    if (this.selectedKey) this.markRenderedRead(this.selectedKey);
  }

  ngAfterViewChecked(): void {
    const log = this.previewLog?.nativeElement;
    if (!log) return;
    if (this.observedLog !== log && typeof log.addEventListener === 'function') {
      this.observedLog?.removeEventListener?.('load', this.onLogMediaLoaded, true);
      log.addEventListener('load', this.onLogMediaLoaded, true);
      this.observedLog = log;
    }
    if (this.dock && Date.now() < this.stickToBottomUntil && this.pendingScrollToMessageId === null && !this.historicalPreview
        && log.scrollHeight - log.scrollTop - log.clientHeight > 2) {
      log.scrollTop = log.scrollHeight;
      this.lastAutoScrollTop = log.scrollTop;
    }
    if (this.pendingScrollToMessageId !== null) {
      const target = log.querySelector<HTMLElement>(
        '[data-message-id="' + this.pendingScrollToMessageId + '"]');
      if (target) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.focus({ preventScroll: true });
        this.pendingScrollToMessageId = null;
      }
      return;
    }
    if (this.scrollRequested) {
      log.scrollTop = log.scrollHeight;
      this.scrollRequested = false;
      this.newMessagesPending = 0;
      if (this.selectedKey) this.markRenderedRead(this.selectedKey);
    }
  }

  get selected(): InboxConversation | undefined {
    return this.conversations.find(conversation => conversation.key === this.selectedKey);
  }

  get filteredConversations(): InboxConversation[] {
    return this.arrangedConversations(this.archivedView).filter(conversation =>
      (this.filter === 'all' || (this.filter === 'recent'
        ? this.unreadCountFor(conversation) > 0 : conversation.kind === this.filter))
      && matchesInboxSearch(conversation, this.search));
  }

  /** One source of truth for both persistent unread badges and the filter. */
  unreadCountFor(conversation: InboxConversation): number {
    const count = conversation.unreadCount ?? conversation.newThisVisit;
    return count > 0 ? count : this.prefs.get(conversation.key)?.markedUnread ? 1 : count;
  }
  readonly unreadForList = (conversation: InboxConversation) => this.unreadCountFor(conversation);

  // ---- WhatsApp-style choices, saved on the server so the app shows the same ----
  prefs = new Map<string, ConversationPref>();
  archivedView = false;
  prefBusy = false;
  prefError = '';
  private prefLoading = false;

  private static time(value?: string | null): number {
    const n = Date.parse(value || '');
    return Number.isFinite(n) ? n : 0;
  }
  /** A newer message brings an archived or deleted conversation back. */
  private hiddenBy(conversation: InboxConversation, moment?: string | null): boolean {
    return !!moment && MessagesCenterComponent.time(conversation.latestAt) <= MessagesCenterComponent.time(moment);
  }
  private arrangedConversations(archived: boolean): InboxConversation[] {
    const list = this.conversations.filter(conversation => {
      const pref = this.prefs.get(conversation.key);
      if (pref && this.hiddenBy(conversation, pref.clearedAt)) return false;
      return archived === (!!pref && this.hiddenBy(conversation, pref.archivedAt));
    });
    const pinned = (c: InboxConversation) => this.prefs.get(c.key)?.pinnedAt || null;
    return list.map((c, index) => ({ c, index })).sort((a, b) => {
      const pa = pinned(a.c), pb = pinned(b.c);
      if (!!pa !== !!pb) return pa ? -1 : 1;
      if (pa && pb) return MessagesCenterComponent.time(pb) - MessagesCenterComponent.time(pa);
      return a.index - b.index;
    }).map(item => item.c);
  }
  get archivedCount(): number {
    return this.arrangedConversations(true).length;
  }
  // Cached by source so template bindings keep the same reference between checks.
  private pinnedCache: { from: Map<string, ConversationPref> | null; keys: Set<string> } = { from: null, keys: new Set() };
  private mutedCache: { from: MutedConversation[] | null; keys: Set<string> } = { from: null, keys: new Set() };
  get pinnedKeys(): Set<string> {
    if (this.pinnedCache.from !== this.prefs)
      this.pinnedCache = { from: this.prefs, keys: new Set([...this.prefs.entries()].filter(([, p]) => p.pinnedAt).map(([k]) => k)) };
    return this.pinnedCache.keys;
  }
  get mutedKeys(): Set<string> {
    if (this.mutedCache.from !== this.mutedConversations)
      this.mutedCache = { from: this.mutedConversations,
        keys: new Set(this.mutedConversations.map(m => inboxKey(m.kind as InboxKind, m.id))) };
    return this.mutedCache.keys;
  }
  private refreshPrefs(): void {
    const http = this.profileHttp;
    if (!http || this.prefLoading) return;
    this.prefLoading = true;
    http.get<ConversationPref[]>(environment.apiUrl + '/api/messages/inbox/preferences')
      .pipe(timeout(10000), catchError(() => of(null)), finalize(() => { this.prefLoading = false; }))
      .subscribe(list => {
        if (!Array.isArray(list)) return;
        this.prefs = new Map(list.filter(p => p && p.kind && p.id)
          .map(p => [inboxKey(p.kind as InboxKind, p.id), p] as [string, ConversationPref]));
      });
  }
  openArchived(open: boolean): void {
    this.archivedView = open;
  }
  onRowAction(event: { conversation: InboxConversation; action: InboxRowAction }): void {
    const { conversation, action } = event;
    if (action === 'mute' || action === 'unmute') {
      if (this.isMuted(conversation) !== (action === 'mute')) this.toggleConversationMute(conversation);
      return;
    }
    const http = this.profileHttp;
    if (!http || this.prefBusy) return;
    this.prefError = '';
    if (action === 'read') {
      const latest = conversation.latestMessageId;
      const done = () => {
        conversation.unreadCount = 0;
        conversation.newThisVisit = 0;
        const pref = this.prefs.get(conversation.key);
        if (pref) { const next = new Map(this.prefs); next.set(conversation.key, { ...pref, markedUnread: false }); this.prefs = next; }
        this.prefBusy = false;
      };
      this.prefBusy = true;
      const call = latest && latest > 0
        ? http.put(environment.apiUrl + '/api/messages/inbox/read', { kind: conversation.kind, id: String(conversation.id), lastSeenMessageId: latest })
        : http.put(environment.apiUrl + '/api/messages/inbox/preferences', { kind: conversation.kind, id: String(conversation.id), markedUnread: false });
      call.pipe(timeout(10000)).subscribe({ next: done, error: () => { this.prefBusy = false; this.prefError = t('Não foi possível concluir. Tenta outra vez.'); } });
      return;
    }
    const body: Record<string, unknown> = { kind: conversation.kind, id: String(conversation.id) };
    if (action === 'pin' || action === 'unpin') body['pinned'] = action === 'pin';
    if (action === 'archive' || action === 'unarchive') body['archived'] = action === 'archive';
    if (action === 'unread') body['markedUnread'] = true;
    if (action === 'delete') body['cleared'] = true;
    if (action === 'pin' && this.pinnedKeys.size >= 3) {
      this.prefError = t('Só podes fixar até 3 conversas.');
      return;
    }
    this.prefBusy = true;
    http.put<ConversationPref>(environment.apiUrl + '/api/messages/inbox/preferences', body).pipe(timeout(10000)).subscribe({
      next: pref => {
        this.prefBusy = false;
        if (pref && pref.kind) {
          const next = new Map(this.prefs);
          next.set(conversation.key, pref);
          this.prefs = next;
        }
        if ((action === 'delete' || action === 'archive') && this.selectedKey === conversation.key) this.selectedKey = null;
      },
      error: (e: { error?: { message?: string } }) => {
        this.prefBusy = false;
        this.prefError = e?.error?.message || t('Não foi possível concluir. Tenta outra vez.');
      }
    });
  }

  unreadBadgeText(conversation: InboxConversation): string {
    const count = this.unreadCountFor(conversation);
    return count > 99 ? '99+' : String(count);
  }

  get recentCount(): number {
    return this.conversations.reduce((total, conversation) =>
      total + this.unreadCountFor(conversation), 0);
  }

  get sourceError(): boolean {
    return this.failedSources.length > 0;
  }

  setFilter(filter: InboxFilter): void {
    this.filter = filter;
  }

  /** An accepted message request becomes a normal conversation: refresh and open it. */
  /** "New message to @x" opened from a profile (someone who is not a friend). */
  composeTarget: string | null = null;
  readonly composeService = inject(MessageComposeService);
  /** Requests I sent that are still waiting: shown at the top of the list, like Instagram. */
  sentRequests: IncomingMessageRequest[] = [];
  /** Direct chats opened by an accepted message request with someone who is not a friend (shows 'Adicionar amigo'). */
  acceptedNotFriends = new Set<string>();
  private acceptedPeerCache: AcceptedMessagePeer[] = [];
  private acceptedPeerLoading = false;
  /** Fetches accepted message-request peers; rebuilds the inbox only when that list changed. */
  private refreshAcceptedPeers(): void {
    const api = this.requestsApi;
    if (!api?.accepted || this.acceptedPeerLoading) return;
    this.acceptedPeerLoading = true;
    api.accepted().pipe(timeout(10000), catchError(() => of(null)), finalize(() => { this.acceptedPeerLoading = false; }))
      .subscribe(list => {
        if (!list) return;
        const sig = (l: AcceptedMessagePeer[]) => l.map(p => p.username + ':' + p.friend).sort().join('|');
        if (sig(list) === sig(this.acceptedPeerCache)) return;
        this.acceptedPeerCache = list;
        this.loadInbox();
      });
  }
  private privateGroupCache: PrivateGroup[] = [];
  private privateGroupLoading = false;
  /** Fetches the private group chats; rebuilds the inbox only when that list changed. */
  private refreshPrivateGroups(): void {
    const http = this.profileHttp;
    if (!http || this.privateGroupLoading) return;
    this.privateGroupLoading = true;
    http.get<PrivateGroup[]>(environment.apiUrl + '/api/private-groups')
      .pipe(timeout(10000), catchError(() => of(null)), finalize(() => { this.privateGroupLoading = false; }))
      .subscribe(list => {
        if (!Array.isArray(list)) return;
        const sig = (l: PrivateGroup[]) => l.map(g => g.id + ':' + (g.title || '') + ':' + (g.photoUrl || '')).join('|');
        if (sig(list) === sig(this.privateGroupCache)) return;
        this.privateGroupCache = list;
        this.loadInbox();
      });
  }
  friendAsked = new Set<string>();
  friendAsking = false;
  /** Sends a friend request from a chat opened by an accepted message request. */
  addFriendFromChat(username: string): void {
    const name = (username || '').toLowerCase();
    if (!name || this.friendAsking) return;
    this.friendAsking = true;
    this.contacts.sendFriendRequest(username).pipe(timeout(10000), finalize(() => { this.friendAsking = false; }))
      .subscribe({ next: () => { this.friendAsked.add(name); }, error: () => { this.friendAsked.add(name); } });
  }
  private readonly requestsApi = inject(MessageRequestsService, { optional: true });
  withdrawSentRequest(id: number): void {
    const api = this.requestsApi;
    if (!api || this.prefBusy) return;
    this.prefBusy = true;
    api.withdraw(id).subscribe({
      next: () => { this.sentRequests = this.sentRequests.filter(r => r.id !== id); this.prefBusy = false; },
      error: () => { this.prefBusy = false; this.composerError = t('Não foi possível retirar o pedido. Tenta novamente.'); }
    });
  }

  private loadSentRequests(): void {
    this.requestsApi?.sent?.()?.subscribe({ next: list => { this.sentRequests = list || []; }, error: () => {} });
  }
  private sentSub = this.composeService.changed$.subscribe(() => this.loadSentRequests());
  /** Requests sent/accepted/declined elsewhere (e.g. the other person) refresh this screen on their own. */
  private inboxRealtimeSub = this.realtime?.inboxInvalidated$?.pipe(auditTime(400)).subscribe(() => {
    this.loadSentRequests();
    this.loadInbox();
  });
  private composeSub = this.composeService.target$.subscribe(target => {
    this.composeTarget = target;
    if (target) this.selectedKey = null;
  });
  closeCompose(): void { this.composeService.close(); }

  onMessageRequestAccepted(username: string): void {
    this.loadSentRequests();
    this.queueDeepLink('direct', username);
    this.loadInbox();
  }

  loadInbox(recoverAfterReconnect = false): void {
    if (this.accountSessionRevoked
        || (this.receiptSessionToken && !this.isAttachmentIdentityCurrent())) return;
    // Support snapshot-only navigation contexts as well as live route streams.
    if (this.observedDeepLinkKey === null && this.route?.snapshot?.queryParamMap) {
      this.queueDeepLink(this.route.snapshot.queryParamMap.get('kind'),
        this.route.snapshot.queryParamMap.get('id'));
    }
    const request = ++this.inboxVersion;
    this.loading = true;
    this.failedSources = [];
    const failedKinds = new Set<InboxKind>();
    // Outdated requests must never corrupt another request's error state.
    const failed = (kind: InboxKind) => {
      failedKinds.add(kind);
    };
    forkJoin({
      friends: this.contacts.friends().pipe(timeout(10000), catchError(() => {
        failed('direct');
        return of([]);
      })),
      communities: this.groups.mine().pipe(timeout(10000), catchError(() => {
        failed('community');
        return of([]);
      })),
      sessions: this.sessions.mine().pipe(timeout(10000), catchError(() => {
        failed('session');
        return of({ created: [], joined: [], waitlisted: [] });
      })),
      teamList: (this.teams ? this.teams.mine() : of([])).pipe(timeout(10000), catchError(() => {
        failed('team');
        return of([]);
      })),
      // Accepted message requests open a private chat without being friends (cached; refreshed below).
      acceptedPeers: of(this.acceptedPeerCache),
      // Everyone with an existing private conversation, as in the app (friends or not).
      chatPeers: (this.direct?.peers ? this.direct.peers() : of([] as string[])).pipe(timeout(10000), catchError(() => of([] as string[]))),
      // Private group chats in the same list, as in the app (they open on the Conversas de grupo page).
      privateGroups: of(this.privateGroupCache)
    }).pipe(finalize(() => {
      if (request === this.inboxVersion) this.loading = false;
    })).subscribe(({ friends, communities, sessions, teamList, acceptedPeers, chatPeers, privateGroups }) => {
      if (request !== this.inboxVersion || this.accountSessionRevoked
          || (this.receiptSessionToken && !this.isAttachmentIdentityCurrent())
          || (recoverAfterReconnect && !this.isReceiptSessionCurrent())) return;
      this.failedSources = [...failedKinds];
      const existing = new Map(this.conversations.map(item => [item.key, item]));
      const entries: InboxConversation[] = [];

      for (const friend of friends) {
        entries.push({
          key: inboxKey('direct', friend.username),
          kind: 'direct',
          id: friend.username,
          title: friend.nickname || friend.fullName || friend.username,
          subtitle: '@' + friend.username,
          avatarUrl: friend.profilePicUrl,
          newThisVisit: 0
        });
      }

      const friendNames = new Set(friends.map(f => (f.username || '').toLowerCase()));
      this.acceptedNotFriends = new Set<string>();
      for (const peer of acceptedPeers || []) {
        const name = (peer.username || '').toLowerCase();
        if (!name || friendNames.has(name)) continue;
        friendNames.add(name);
        if (!peer.friend) this.acceptedNotFriends.add(name);
        entries.push({
          key: inboxKey('direct', peer.username),
          kind: 'direct',
          id: peer.username,
          title: peer.nickname || peer.fullName || peer.username,
          subtitle: '@' + peer.username,
          avatarUrl: peer.profilePicUrl,
          newThisVisit: 0
        });
      }

      // Same list as the app: any private conversation that already exists shows here too,
      // except a request still waiting for an answer (it shows as «Pedido enviado» at the top).
      const waiting = new Set(this.sentRequests.map(r => (r.username || '').toLowerCase()));
      for (const peer of Array.isArray(chatPeers) ? chatPeers : []) {
        const name = typeof peer === 'string' ? peer.trim() : '';
        if (!/^[a-zA-Z0-9_.@\u00C0-\u024F-](?:[a-zA-Z0-9_.@\u00C0-\u024F -]{0,126}[a-zA-Z0-9_.@\u00C0-\u024F-])?$/.test(name) || friendNames.has(name.toLowerCase()) || waiting.has(name.toLowerCase())) continue;
        friendNames.add(name.toLowerCase());
        entries.push({
          key: inboxKey('direct', name),
          kind: 'direct',
          id: name,
          title: name,
          subtitle: '@' + name,
          avatarUrl: null,
          newThisVisit: 0
        });
      }

      for (const group of Array.isArray(privateGroups) ? privateGroups : []) {
        if (!group || typeof group.id !== 'number') continue;
        entries.push({
          key: inboxKey('private', group.id),
          kind: 'private',
          id: group.id,
          title: group.title || t('Grupo'),
          subtitle: t('Grupo'),
          avatarUrl: group.photoUrl || null,
          newThisVisit: 0
        });
      }

      for (const community of communities) {
        entries.push({
          key: inboxKey('community', community.id),
          kind: 'community',
          id: community.id,
          title: community.name,
          subtitle: community.sport || '',
          avatarUrl: community.photoUrl,
          newThisVisit: 0
        });
      }

      // 'waitlisted' users have not yet been admitted to session chat.
      this.sessionKickoffs.clear();
      const included = new Set<number>();
      for (const session of [...sessions.created, ...sessions.joined]) {
        // The only available session conversations are games yet to happen.
        const kickoff = Date.parse(session.gameDate || '');
        if (!Number.isFinite(kickoff) || kickoff <= Date.now()
            || session.status === 'CANCELLED' || session.status === 'COMPLETED'
            || session.status === 'NOT_OCCURRED' || included.has(session.id)) continue;
        included.add(session.id);
        this.sessionKickoffs.set(session.id, kickoff);
        entries.push({
          key: inboxKey('session', session.id),
          kind: 'session',
          id: session.id,
          title: session.sport + ' · ' + session.city,
          subtitle: this.formatDate(session.gameDate),
          // Session summaries do not expose a dedicated image. Reuse the
          // associated community photo only when its membership was returned.
          avatarUrl: communities.find(group => group.id === session.communityId)?.photoUrl ?? null,
          newThisVisit: 0
        });
      }

      // Team chats (only where the owner left the chat switched on).
      for (const team of teamList) {
        if (!team.chatEnabled) continue;
        entries.push({
          key: inboxKey('team', team.id),
          kind: 'team',
          id: team.id,
          title: team.name,
          subtitle: team.sport || '',
          avatarUrl: this.teams?.logoSrc?.(team.logoUrl ?? null) ?? null,
          newThisVisit: 0
        });
      }

      // A failed membership source is not proof that membership was revoked:
      // keep its already-authorized rows while the retry is pending. A
      // successful source may remove genuinely revoked/deleted conversations.
      for (const previous of existing.values()) {
        if (failedKinds.has(previous.kind) && !entries.some(item => item.key === previous.key)) {
          entries.push(previous);
        }
      }
      // A successful membership lookup may prove the conversation was
      // revoked. Its old pending draft must not stay in sessionStorage.
      // A failing lookup is inconclusive and must retain recovery state.
      let discarded = false;
      for (const key of this.pendingByConversation.keys()) {
        const kind = key.split(':', 1)[0] as InboxKind;
        if (!failedKinds.has(kind) && !entries.some(item => item.key === key)) {
          this.pendingByConversation.delete(key);
          this.drafts.delete(key);
          this.replyDrafts.delete(key);
          this.recentThreadCache.delete(key);
          discarded = true;
        }
      }
      if (discarded) this.persistPendingSends();
      // Revoke cached content when a successful membership lookup removes a chat.
      for (const key of this.recentThreadCache.keys()) {
        const kind = key.split(':', 1)[0] as InboxKind;
        if (!failedKinds.has(kind) && !entries.some(item => item.key === key)) {
          this.recentThreadCache.delete(key);
        }
      }
      // Still using the previous selected row here: close any expired or
      // revoked session and revoke its Blob URLs before replacing the list.
      this.scheduleSelectedSessionCutoff();
      this.conversations = orderInbox(entries.map(item => ({
        ...item,
        // Successful membership refreshes are authoritative, including when
        // a user removes their profile/community photo. Retain the previous
        // image only if that membership source failed.
        avatarUrl: failedKinds.has(item.kind)
          ? (item.avatarUrl ?? existing.get(item.key)?.avatarUrl ?? null)
          : item.avatarUrl ?? null,
        latestText: existing.get(item.key)?.latestText,
        latestAt: existing.get(item.key)?.latestAt,
        newThisVisit: existing.get(item.key)?.newThisVisit || 0,
        unreadCount: existing.get(item.key)?.unreadCount,
        latestMessageId: existing.get(item.key)?.latestMessageId
      })));
      // The server may have moved the kickoff since this chat was opened.
      // Also revoke any open private previews if a session disappeared.
      this.scheduleSelectedSessionCutoff();
      this.refreshSummaries(request);
      this.refreshAcceptedPeers();
      this.refreshPrivateGroups();
      this.refreshPrefs();
      // Consume a link only once; a refresh must not override manual selection.
      this.openPendingDeepLink();
      // Leave the initial choice to the user: no N+1 history requests at page load.
      if (this.selectedKey && !this.conversations.some(item => item.key === this.selectedKey)) {
        this.selectedKey = null;
        this.messages = [];
        ++this.selectionVersion;
      }
      // A delayed history refresh must never run for a removed conversation,
      // a failed membership source, or a detached historical search window.
      const active = this.selected;
      if (recoverAfterReconnect && active && !this.historicalPreview
          && !failedKinds.has(active.kind)) this.loadHistory(active);
      // Check uncertain POSTs for ALL still-authorized conversations. The
      // selected recent history above already performs its own confirmation.
      const recovery = recoverAfterReconnect || this.restorePendingAfterInitialInbox;
      this.restorePendingAfterInitialInbox = false;
      if (recovery) this.reconcilePendingDeliveries(
        true, active && !this.historicalPreview && !failedKinds.has(active.kind)
          ? active.key : null, failedKinds
      );
    });
  }

  private queueDeepLink(kind: string | null, id: string | null): void {
    const supported = kind === 'direct' || kind === 'community' || kind === 'session' || kind === 'team';
    const value = id?.trim() || '';
    const numericId = /^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value));
    const next = supported && value && value.length <= 128
      && (kind === 'direct' || numericId) ? inboxKey(kind, value) : null;
    if (next === this.observedDeepLinkKey) return;
    this.observedDeepLinkKey = next;
    this.pendingDeepLinkKey = next;
    // Keys are lower-case, but the server looks the account up by its exact username («Vicente», not «vicente»).
    if (kind === 'direct' && next) this.pendingDirectUsername = value;
    // Initial navigation must wait until membership lists have been built.
    // Otherwise a synchronous authorization response is overwritten by loadInbox.
    if (this.inboxVersion > 0 && !this.loading) this.openPendingDeepLink();
  }

  /** Embedded game chat that is not available (closed at kickoff, cancelled, or not a confirmed player). */
  embeddedUnavailable = false;
  private validatingDirectDeepLink: string | null = null;
  private pendingDirectUsername: string | null = null;

  private openPendingDeepLink(): void {
    const key = this.pendingDeepLinkKey;
    if (!key) return;
    const target = this.conversations.find(item => item.key === key);
    if (target) {
      this.pendingDeepLinkKey = null;
      this.embeddedUnavailable = false;
      if (target.key !== this.selectedKey) this.selectConversation(target);
      return;
    }
    // Inside a game page: the inbox is loaded and this chat is not in it (the game already started,
    // was cancelled, or the viewer is not a confirmed player). Say so instead of «A abrir…» forever.
    if (this.embedded && key.startsWith('session:')) {
      this.pendingDeepLinkKey = null;
      this.embeddedUnavailable = true;
      return;
    }
    // A fellow confirmed player is not necessarily a friend. Never infer
    // permission from a URL: only the backend can authorize this conversation.
    if (!key.startsWith('direct:') || this.validatingDirectDeepLink === key) return;
    const typed = this.pendingDirectUsername;
    const username = typed && typed.toLowerCase() === key.slice('direct:'.length) ? typed : key.slice('direct:'.length);
    if (!/^[a-zA-Z0-9_.-]{1,80}$/.test(username)) {
      this.pendingDeepLinkKey = null;
      return;
    }
    this.validatingDirectDeepLink = key;
    this.direct.info(username).pipe(timeout(10000)).subscribe({
      next: () => {
        this.validatingDirectDeepLink = null;
        if (this.pendingDeepLinkKey !== key || this.accountSessionRevoked) return;
        this.pendingDeepLinkKey = null;
        const authorized: InboxConversation = {
          key, kind: 'direct', id: username, title: '@' + username,
          subtitle: '@' + username, newThisVisit: 0
        };
        if (!this.conversations.some(item => item.key === key)) {
          this.conversations = orderInbox([...this.conversations, authorized]);
        }
        const selected = this.conversations.find(item => item.key === key);
        if (selected) this.selectConversation(selected);
      },
      error: () => {
        this.validatingDirectDeepLink = null;
        if (this.pendingDeepLinkKey === key) this.pendingDeepLinkKey = null;
      }
    });
  }

  isSelectedSessionOpen(): boolean {
    const target = this.selected;
    return !target || target.kind !== 'session'
      || Date.now() < (this.sessionKickoffs.get(Number(target.id)) ?? 0);
  }

  /**
   * Enforce the server's pre-kickoff rule locally as well. The date is supplied
   * by the authenticated sessions list; the backend remains authoritative.
   */
  private scheduleSelectedSessionCutoff(): void {
    if (this.sessionCutoffTimer) clearTimeout(this.sessionCutoffTimer);
    this.sessionCutoffTimer = undefined;
    const conversation = this.selected;
    if (!conversation || conversation.kind !== 'session') return;
    const kickoff = this.sessionKickoffs.get(Number(conversation.id));
    if (!Number.isFinite(kickoff) || (kickoff as number) <= Date.now()) {
      this.closeSelectedSessionChat();
      return;
    }
    const delay = (kickoff as number) - Date.now();
    const key = conversation.key;
    // JavaScript clamps very large timeouts; reschedule if clock changed.
    this.sessionCutoffTimer = setTimeout(() => {
      this.sessionCutoffTimer = undefined;
      if (this.selectedKey === key) this.scheduleSelectedSessionCutoff();
    }, Math.min(delay, 2_147_483_647));
  }

  private closeSelectedSessionChat(): void {
    const conversation = this.selected;
    if (!conversation || conversation.kind !== 'session') return;
    if (this.embedded) this.embeddedUnavailable = true;
    this.typing.stop();
    this.cancelVoiceRecording();
    this.clearAttachmentRetry();
    ++this.attachmentViewVersion; // Reject any authenticated Blob still in flight.
    this.setSelectedAttachment(null);
    this.selectedGif = null;
    this.selectedShare = null;
    this.selectedCallUp = null;
    this.selectedPoll = null;
    this.closeSharePicker();
    this.closeAttachmentMenu();
    this.attachmentReady = false;
    this.clearAttachmentPreviews(); // Revoke images and stop audio playback.
    this.drafts.delete(conversation.key);
    this.replyDrafts.delete(conversation.key);
    this.draft = '';
    this.replyingTo = null;
    this.closeEmojiPicker();
    ++this.selectionVersion;
    ++this.composerVersion;
    ++this.historyLocateVersion;
    ++this.peerReceiptVersion;
    this.resetMessageSearch();
    this.messages = [];
    this.recentThreadCache.delete(conversation.key);
    this.previewLoading = false;
    this.historicalPreview = false;
    this.composerAllowed = false;
    this.composerAccessLoading = false;
    this.selectedKey = null;
    this.conversations = this.conversations.filter(item => item.key !== conversation.key);
    this.sessionKickoffs.delete(Number(conversation.id));
  }

  /** Dock mode: go back from a conversation to the list, keeping its draft. */
  backToList(): void {
    if (!this.selectedKey) return;
    this.drafts.set(this.selectedKey, this.draft);
    if (this.replyingTo?.key === this.selectedKey && this.replyingTo.id > 0)
      this.replyDrafts.set(this.selectedKey, this.replyingTo);
    ++this.mutationVersion;
    this.cancelMessageMutation();
    this.typing.stop();
    this.cancelVoiceRecording();
    this.closeEmojiPicker();
    this.closeSharePicker();
    this.closeAttachmentMenu();
    this.setSelectedAttachment(null);
    this.selectedGif = null;
    this.selectedShare = null;
    this.selectedCallUp = null;
    this.selectedPoll = null;
    this.clearAttachmentRetry();
    this.attachmentReady = false;
    ++this.attachmentViewVersion;
    this.clearAttachmentPreviews();
    ++this.selectionVersion;
    ++this.composerVersion;
    this.resetMessageSearch();
    this.selectedKey = null;
    this.messages = [];
    this.draft = '';
    this.replyingTo = null;
    this.previewLoading = false;
    this.previewError = false;
    this.composerAllowed = false;
    this.syncViewing();
  }

  selectConversation(conversation: InboxConversation): void {
    if (conversation.kind === 'private') {
      void this.profileRouter.navigate(['/menu/groups'], { queryParams: { id: conversation.id } });
      return;
    }
    this.groupCall = null;
    this.groupMembers = null;
    setTimeout(() => { this.refreshGroupCall(); this.loadGroupMembers(); }, 0);
    if (this.composeTarget) this.composeService.close();
    this.contactPreviewOpen = false;
    this.profilePeek?.close();
    if (conversation.key === this.selectedKey && !this.previewError) return;
    if (this.selectedKey) {
      this.drafts.set(this.selectedKey, this.draft);
      if (this.replyingTo?.key === this.selectedKey && this.replyingTo.id > 0)
        this.replyDrafts.set(this.selectedKey, this.replyingTo);
      else this.replyDrafts.delete(this.selectedKey);
    }
    ++this.mutationVersion;
    this.cancelMessageMutation();
    this.typing.stop();
    this.cancelVoiceRecording();
    this.closeEmojiPicker();
    this.closeSharePicker();
    this.closeAttachmentMenu();
    this.setSelectedAttachment(null);
    this.selectedGif = null;
    this.selectedShare = null;
    this.selectedCallUp = null;
    this.selectedPoll = null;
    this.clearAttachmentRetry();
    this.attachmentReady = false;
    ++this.attachmentViewVersion;
    this.clearAttachmentPreviews();
    this.selectedKey = conversation.key;
    this.scheduleSelectedSessionCutoff();
    // The session may have expired between clicking its row and selecting it.
    if (this.selectedKey !== conversation.key) return;
    ++this.peerReceiptVersion;
    this.peerReadCursor = null;
    this.peerReceiptCheckedAt = 0;
    this.newMessagesPending = 0;
    this.scrollRequested = false;
    ++this.historyLocateVersion;
    this.historicalPreview = false;
    this.historyLocateLoading = false;
    this.historyLocateError = false;
    this.pendingScrollToMessageId = null;
    this.resetMessageSearch();
    const savedReply = this.replyDrafts.get(conversation.key);
    this.replyingTo = savedReply?.key === conversation.key && savedReply.id > 0
      ? savedReply : null;
    this.draft = this.drafts.get(conversation.key) || '';
    this.deliveryUncertain = this.pendingByConversation.has(conversation.key);
    this.sending = this.sendingKeys.has(conversation.key);
    this.deliveryChecking = this.verifyingKeys.has(conversation.key);
    this.composerError = this.deliveryUncertain
      ? t('chat.sendUnconfirmed') : this.sendErrorsByConversation.get(conversation.key) || '';
    this.composerAllowed = false;
    this.composerAccessError = false;
    this.composerAccessLoading = true;
    const cached = this.recentThreadCache.get(conversation.key);
    this.messages = cached && cached.expiresAt > Date.now()
        && this.isAttachmentIdentityCurrent()
      ? cached.messages.map(message => ({...message})) : [];
    this.previewError = false;
    // Revalidate authorization on every visit; the cache is never the source of truth.
    // Opening a conversation is not proof the messages were displayed.
    this.loadComposerAccess(conversation);
    this.stickToBottomUntil = Date.now() + 5000;
    this.lastAutoScrollTop = -1;
    this.scrollRequested = true;
    this.syncViewing();
    this.loadAttachmentAvailability(conversation);
    this.loadHistory(conversation);
    this.refreshPeerReadReceipt(true);
  }

  toggleMessageSearch(): void {
    if (this.messageSearchOpen) {
      this.resetMessageSearch();
    } else {
      this.messageSearchOpen = true;
    }
  }

  private resetMessageSearch(): void {
    ++this.messageSearchVersion;
    this.messageSearchOpen = false;
    this.messageSearchTerm = '';
    this.messageSearchResults = [];
    this.selectedSearchResultId = null;
    this.searchResultNotInPreview = false;
    this.messageSearchLoading = false;
    this.messageSearchError = false;
    this.messageSearchSearched = false;
    this.messageSearchHasMore = false;
    this.messageSearchPage = 0;
  }

  viewMessageSearchResult(result: InboxMessage): void {
    const conversation = this.selected;
    if (!conversation || result.key !== conversation.key
        || !this.messageSearchResults.some(item => item.id === result.id)) return;
    this.selectedSearchResultId = result.id;
    this.historyLocateError = false;
    if (this.messages.some(item => item.id === result.id)) {
      this.searchResultNotInPreview = false;
      const target = this.previewLog?.nativeElement?.querySelector<HTMLElement>(
        '[data-message-id="' + result.id + '"]');
      if (target) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.focus({ preventScroll: true });
      } else {
        this.pendingScrollToMessageId = result.id;
      }
      return;
    }

    if (conversation.kind === 'team') {
      // Team history is loaded whole; a hit outside it cannot be located here.
      this.searchResultNotInPreview = true;
      return;
    }
    this.locateInHistory(conversation, result.id);
  }

  /** Loads a bounded window of history around an older message and scrolls to it (search hits, quoted replies). */
  private locateInHistory(conversation: InboxConversation, targetId: number): void {
    // Never append a detached old hit to the newest messages. Fetch an
    // authorized, bounded chronological window around it instead.
    const version = ++this.historyLocateVersion;
    this.searchResultNotInPreview = true;
    this.historyLocateLoading = true;
    const key = conversation.key;
    this.inboxApi.messageContext({ kind: conversation.kind as InboxApiKind, id: String(conversation.id) }, targetId)
      .pipe(timeout(10_000), finalize(() => {
        if (version === this.historyLocateVersion) this.historyLocateLoading = false;
      })).subscribe({
        next: hits => {
          if (version !== this.historyLocateVersion || this.selectedKey !== key
              || this.selectedSearchResultId !== targetId) return;
          if (!hits.some(hit => hit.id === targetId)) {
            this.historyLocateError = true;
            return;
          }
          // Discard any unfinished recent-history HTTP response without
          // affecting the search results or the user's current draft.
          ++this.selectionVersion;
          this.previewLoading = false;
          this.previewError = false;
          this.historicalPreview = true;
          this.newMessagesPending = 0;
          if (conversation.kind === 'community' || conversation.kind === 'team') {
            this.composerAllowed = true;
            this.composerAccessLoading = false;
          }
          this.messages = mergeInboxMessages(hits.map(hit => ({
            key, id: hit.id, sender: hit.sender, text: hit.text,
            createdAt: hit.createdAt || '',
            replyToMessageId: hit.replyToMessageId,
            replyToSender: hit.replyToSender, replyToText: hit.replyToText
          })));
          this.searchResultNotInPreview = false;
          this.scrollRequested = false;
          this.pendingScrollToMessageId = targetId;
        },
        error: () => {
          if (version === this.historyLocateVersion && this.selectedKey === key)
            this.historyLocateError = true;
        }
      });
  }

  /** Tap on the quoted message of a reply: go to the original, like WhatsApp, highlighting it for a moment. */
  jumpToQuoted(id: number | null | undefined): void {
    const conversation = this.selected;
    if (!conversation || !id || id <= 0) return;
    this.selectedSearchResultId = id;
    this.historyLocateError = false;
    if (this.messages.some(item => item.id === id && item.key === conversation.key)) {
      setTimeout(() => { if (this.selectedSearchResultId === id && !this.messageSearchOpen) this.selectedSearchResultId = null; }, 2500);
      const target = this.previewLog?.nativeElement?.querySelector<HTMLElement>('[data-message-id="' + id + '"]');
      if (target) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.focus({ preventScroll: true });
      } else {
        this.pendingScrollToMessageId = id;
      }
      return;
    }
    if (conversation.kind === 'team') return;
    this.locateInHistory(conversation, id);
  }

  returnToRecent(): void {
    this.newMessagesPending = 0;
    ++this.historyLocateVersion;
    this.historicalPreview = false;
    this.historyLocateLoading = false;
    this.historyLocateError = false;
    this.pendingScrollToMessageId = null;
    this.selectedSearchResultId = null;
    this.searchResultNotInPreview = false;
    if (this.selected) this.loadHistory(this.selected);
  }

  onMessageSearchTermChange(): void {
    // Invalidate any earlier HTTP result if the user types another query.
    ++this.messageSearchVersion;
    this.messageSearchResults = [];
    this.selectedSearchResultId = null;
    this.searchResultNotInPreview = false;
    ++this.historyLocateVersion;
    this.historyLocateLoading = false;
    this.historyLocateError = false;
    this.pendingScrollToMessageId = null;
    this.messageSearchLoading = false;
    this.messageSearchError = false;
    this.messageSearchSearched = false;
    this.messageSearchHasMore = false;
    this.messageSearchPage = 0;
  }

  submitMessageSearch(page = 0): void {
    const conversation = this.selected;
    const term = this.messageSearchTerm.trim();
    if (!conversation || !this.messageSearchOpen || this.messageSearchLoading
        || term.length < 2 || term.length > 80
        || page < 0 || page > 50 || page > 0 && !this.messageSearchHasMore) return;

    const version = ++this.messageSearchVersion;
    const key = conversation.key;
    this.messageSearchLoading = true;
    this.messageSearchError = false;
    this.messageSearchSearched = true;
    const search: Observable<ChatSearchResponse> = conversation.kind === 'team'
      ? (this.teams && page === 0
          ? this.teams.searchContent(Number(conversation.id), 'chat', term).pipe(map(entries => ({
              page: 0, hasMore: false,
              results: entries.map(entry => ({ id: entry.id, sender: entry.username, text: entry.body,
                createdAt: entry.createdAt, replyToMessageId: entry.replyToId })) })))
          : of({ page, hasMore: false, results: [] }))
      : this.inboxApi.searchMessages({ kind: conversation.kind, id: String(conversation.id) }, term, page);
    search
      .pipe(timeout(10_000), finalize(() => {
        if (version === this.messageSearchVersion) this.messageSearchLoading = false;
      }))
      .subscribe({
        next: response => {
          if (version !== this.messageSearchVersion || this.selectedKey !== key
              || !this.messageSearchOpen || this.messageSearchTerm.trim() !== term) return;
          const results = response.results.map(hit => ({
            key, id: hit.id, sender: hit.sender, text: hit.text,
            createdAt: hit.createdAt || '',
            replyToMessageId: hit.replyToMessageId,
            replyToSender: hit.replyToSender, replyToText: hit.replyToText
          }));
          if (page === 0) {
            this.messageSearchResults = results;
          } else {
            // Server sorts hits newest-first; keep that ordering across pages.
            const known = new Set(this.messageSearchResults.map(item => item.id));
            this.messageSearchResults = [...this.messageSearchResults,
              ...results.filter(item => !known.has(item.id))];
          }
          this.messageSearchPage = page;
          this.messageSearchHasMore = response.hasMore && page < 50;
        },
        error: () => {
          if (version !== this.messageSearchVersion || this.selectedKey !== key) return;
          this.messageSearchError = true;
        }
      });
  }

  reloadPreview(): void {
    this.returnToRecent();
  }

  private loadHistory(conversation: InboxConversation): void {
    const version = ++this.selectionVersion;
    this.previewLoading = this.messages.length === 0;
    this.previewError = false;
    this.realtimeDuringLoad.clear();

    let result: Observable<InboxMessage[]>;
    if (conversation.kind === 'direct') {
      result = this.direct.recentHistory(String(conversation.id)).pipe(
        map(page => page.content.map(message => this.fromDirect(message, String(conversation.id)))));
    } else if (conversation.kind === 'community') {
      result = this.timeline.list(Number(conversation.id), 'CHAT').pipe(
        map(entries => entries.map(entry => this.fromCommunity(entry))));
    } else if (conversation.kind === 'team') {
      result = this.teamHistory(Number(conversation.id));
    } else {
      result = this.sessions.messages(Number(conversation.id)).pipe(
        map(entries => entries.map(entry => this.fromSession(entry))));
    }

    result.pipe(timeout(10000), finalize(() => {
      if (version === this.selectionVersion) this.previewLoading = false;
    })).subscribe({
      next: entries => {
        if (version !== this.selectionVersion || conversation.key !== this.selectedKey) return;
        // Keep a user's scroll position when refreshing an already opened history.
        const follow = this.messages.length === 0 || this.isNearPreviewBottom();
        // Merge live events received after the HTTP request started; never
        // overwrite them with an older response or duplicate their IDs.
        const before = new Set(this.messages.map(item => item.id));
        const latestServerId = entries.reduce((max, item) => Math.max(max, item.id), 0);
        // When the user is reading above the bottom, never discard their
        // earlier loaded window. When following the tail, retain only local
        // messages newer than the HTTP snapshot to avoid losing socket events.
        const preserved = follow
          ? this.messages.filter(item => item.id > latestServerId)
          : this.messages;
        this.messages = mergeInboxMessages([
          ...preserved, ...entries, ...this.realtimeDuringLoad.values()
        ]);
        if (!this.historicalPreview) this.recentThreadCache.set(conversation.key, {
          messages: this.messages.map(message => ({...message})),
          expiresAt: Date.now() + 60_000
        });
        if (!follow && before.size > 0 && !this.historicalPreview) {
          this.newMessagesPending += this.messages.filter(item =>
            !before.has(item.id) && item.sender.toLowerCase() !== this.currentUsername.toLowerCase()).length;
        }
        if (follow) this.newMessagesPending = 0;
        this.realtimeDuringLoad.clear();
        if (conversation.kind === 'community' || conversation.kind === 'team') {
          this.composerAllowed = true;
          this.composerAccessLoading = false;
        }
        this.confirmFromHistoryIfPresent(conversation.key, this.messages);
        this.updatePreviewFromHistory(conversation.key, this.messages);
        // The HTTP callback runs before Angular renders the new bubbles.
        // Acknowledge only after the bottom bubble is in the live DOM.
        this.scrollRequested = follow;
      },
      error: () => {
        if (version !== this.selectionVersion || conversation.key !== this.selectedKey) return;
        this.previewError = true;
        this.recentThreadCache.delete(conversation.key);
        this.messages = [];
        this.composerAllowed = false;
        this.composerAccessLoading = false;
      }
    });
  }

  private fromDirect(message: DirectChatMessage, peer: string): InboxMessage {
    return {
      key: inboxKey('direct', peer),
      id: message.id || 0,
      sender: message.username1,
      text: message.text,
      createdAt: message.date || message.dataDisplay || '',
      editedAt: message.editedAt, deletedAt: message.deletedAt,
      replyToMessageId: message.replyToMessageId,
      replyToSender: message.replyToSender,
      replyToText: message.replyToText,
      attachments: message.attachments,
      attachmentName: message.attachmentName,
      attachmentMimeType: message.attachmentMimeType,
      attachmentSize: message.attachmentSize
    };
  }

  private fromCommunity(entry: CommunityTimelineEntry): InboxMessage {
    return { key: inboxKey('community', entry.communityId), id: entry.id,
      sender: entry.username, text: entry.body, createdAt: entry.createdAt,
      editedAt: entry.editedAt, deletedAt: entry.deletedAt,
      replyToMessageId: entry.replyToMessageId, replyToSender: entry.replyToSender,
      replyToText: entry.replyToText,
      attachments: entry.attachments,
      attachmentName: entry.attachmentName,
      attachmentMimeType: entry.attachmentMimeType,
      attachmentSize: entry.attachmentSize };
  }

  private fromSession(entry: SessionMessage): InboxMessage {
    return { key: inboxKey('session', entry.sessionId), id: entry.id,
      sender: entry.senderUsername, senderGuest: !!entry.senderGuest, text: entry.body, createdAt: entry.createdAt,
      editedAt: entry.editedAt, deletedAt: entry.deletedAt,
      replyToMessageId: entry.replyToMessageId, replyToSender: entry.replyToSender,
      replyToText: entry.replyToText,
      attachments: entry.attachments,
      attachmentName: entry.attachmentName,
      attachmentMimeType: entry.attachmentMimeType,
      attachmentSize: entry.attachmentSize };
  }

  private fromTeam(entry: TeamContentEntry): InboxMessage {
    const files = entry.attachments || [];
    const first = files[0];
    return { key: inboxKey('team', entry.teamId), id: entry.id,
      sender: entry.username, text: entry.deleted ? '' : entry.body, createdAt: entry.createdAt,
      editedAt: entry.editedAt, deletedAt: entry.deleted ? (entry.editedAt || entry.createdAt) : null,
      replyToMessageId: entry.replyToId,
      attachments: files.length > 1 ? files : undefined,
      attachmentName: first?.filename ?? null,
      attachmentMimeType: first?.mimeType ?? null,
      attachmentSize: first?.size ?? null };
  }

  private teamHistory(teamId: number): Observable<InboxMessage[]> {
    if (!this.teams) return of([]);
    return this.teams.content(teamId, 'chat').pipe(map(entries => {
      const byId = new Map(entries.map(entry => [entry.id, entry]));
      return entries.map(entry => {
        const message = this.fromTeam(entry);
        const parent = entry.replyToId != null ? byId.get(entry.replyToId) : undefined;
        if (parent) { message.replyToSender = parent.username; message.replyToText = parent.deleted ? '' : parent.body; }
        return message;
      });
    }));
  }

  /** Team chats have no socket here: poll the open team chat for new messages. */
  private pollSelectedTeam(): void {
    const conversation = this.selected;
    if (!conversation || conversation.kind !== 'team' || this.historicalPreview || this.previewLoading
        || this.sending || typeof document !== 'undefined' && document.hidden) return;
    const key = conversation.key;
    this.teamHistory(Number(conversation.id)).pipe(timeout(10000), catchError(() => of([] as InboxMessage[])))
      .subscribe(list => {
        if (key !== this.selectedKey) return;
        const known = new Set(this.messages.map(item => item.id));
        for (const message of list) if (!known.has(message.id)) this.acceptRealtime(key, message);
      });
  }

  private acceptRealtime(key: string, message: InboxMessage): void {
    // Messages received by an older authenticated inbox must not mutate the
    // visible history, unread counts, or pending sends after account change.
    if (this.receiptSessionToken && !this.isReceiptSessionCurrent()) return;
    if (!this.conversations.some(item => item.key === key) || message.id <= 0) return;
    // A message from someone not yet in the member list (just joined): refresh «N membros».
    const g = this.groupMembers;
    if (g && g.key === key && this.selected?.key === key && message.sender
        && !g.members.some(m => (m.username || '').toLowerCase() === message.sender.toLowerCase())) {
      this.refreshGroupMembers();
    }
    // Mutations reuse the original message ID. They must never count as new
    // arrivals or acknowledge unread messages, even if a socket sends them twice.
    if (message.editedAt || message.deletedAt) {
      this.applyMessageMutation(key, message);
      return;
    }
    const eventId = key + ':' + message.id;
    if (this.seenRealtimeIds.has(eventId)) return;
    this.seenRealtimeIds.add(eventId);
    if (this.seenRealtimeIds.size > 1000) this.seenRealtimeIds.clear();

    const sending = this.inFlightByConversation.get(key);
    if (sending && this.matchesPending(message, sending)) {
      // The server committed the POST, but its HTTP response could still
      // timeout. Remember this exact server message until the POST settles.
      this.confirmedWhileSending.set(key, message);
      this.persistPendingSends();
    }
    // A delivery already marked uncertain is confirmed even if the
    // recipient is NOT the conversation currently shown on this device.
    this.confirmFromHistoryIfPresent(key, [message]);

    const isSelected = key === this.selectedKey;
    const isMine = !!this.currentUsername
      && message.sender.toLowerCase() === this.currentUsername.toLowerCase();
    // An open conversation is not necessarily being read: the window may be
    // unfocused, its history still loading, or the reader scrolled up.
    // Preserve its unread badge until the server confirms a visible read.
    const unreadArrival = !isMine && (!isSelected || this.historicalPreview
      || !this.isPageActive() || this.previewLoading || !this.isNearPreviewBottom());
    this.conversations = orderInbox(this.conversations.map(conversation =>
      conversation.key === key
        ? { ...conversation, latestText: message.text, latestAt: message.createdAt,
            latestMessageId: message.id,
            unreadCount: conversation.unreadCount === undefined ? undefined :
              conversation.unreadCount + (unreadArrival ? 1 : 0),
            newThisVisit: conversation.newThisVisit + (unreadArrival ? 1 : 0) }
        : conversation));

    if (isSelected) {
      // The historical window is not the live end of the chat. Never mix
      // fresh socket events into it or acknowledge them as rendered/read.
      if (this.historicalPreview) return;
      const follow = isMine || this.isNearPreviewBottom();
      if (!follow) this.newMessagesPending++;
      else this.newMessagesPending = 0;
      this.messages = mergeInboxMessages([...this.messages, message]);
      if (this.previewLoading) this.realtimeDuringLoad.set(message.id, message);
      // A WebSocket event arrives before its bubble exists in the DOM.
      // The post-render scroll path handles any read acknowledgement.
      this.scrollRequested = follow;
    }
  }

  private applyMessageMutation(key: string, updated: InboxMessage): void {
    const mutate = (messages: InboxMessage[]): InboxMessage[] => messages.map(message => {
      if (message.id === updated.id) return updated;
      if (updated.deletedAt && message.replyToMessageId === updated.id) {
        return {...message, replyToText: '[message deleted]'};
      }
      return message;
    });
    if (key === this.selectedKey) {
      this.messages = mutate(this.messages);
      this.messageSearchResults = mutate(this.messageSearchResults);
      if (updated.deletedAt) {
        const previewUrl = this.attachmentPreviews.get(updated.id);
        if (previewUrl) {
          this.releaseVoicePlayer(updated.id);
          URL.revokeObjectURL(previewUrl);
          this.attachmentPreviews.delete(updated.id);
        }
        this.attachmentLoading.delete(updated.id);
      }
    }
    const cache = this.recentThreadCache.get(key);
    if (cache) this.recentThreadCache.set(key, {
      ...cache, messages: mutate(cache.messages)
    });
    this.conversations = this.conversations.map(conversation =>
      conversation.key === key && conversation.latestMessageId === updated.id
        ? {...conversation, latestText: updated.deletedAt ? t('chat.messageDeleted') : updated.text}
        : conversation);
  }

  canEditSentMessage(message: InboxMessage): boolean {
    const date = Date.parse(message.createdAt);
    return this.canDeleteSentMessage(message) && !message.attachmentName
      && !message.text.startsWith('[JYNLO:GIPHY:1]') && !readSharedMessage(message.text)
      && Number.isFinite(date) && Date.now() >= date
      && Date.now() - date <= 15 * 60_000;
  }

  canDeleteSentMessage(message: InboxMessage): boolean {
    return this.isMine(message) && message.id > 0 && !message.deletedAt
      && message.key === this.selectedKey && !!this.selected && this.composerAllowed
      && !this.composerAccessLoading && !this.previewLoading && !this.previewError
      && !this.historicalPreview && !this.sending && !this.deliveryUncertain
      && !this.deliveryChecking && !this.mutationPending && this.isSelectedSessionOpen();
  }

  beginEditMessage(message: InboxMessage): void {
    if (!this.canEditSentMessage(message)) return;
    this.confirmingDeleteMessageId = null;
    this.editingMessageId = message.id;
    this.editDraft = message.text;
    this.mutationError = '';
  }

  cancelMessageMutation(): void {
    this.editingMessageId = null;
    this.confirmingDeleteMessageId = null;
    this.editDraft = '';
    this.mutationError = '';
  }

  promptDeleteMessage(message: InboxMessage): void {
    if (!this.canDeleteSentMessage(message)) return;
    this.editingMessageId = null;
    this.confirmingDeleteMessageId = message.id;
    this.mutationError = '';
  }

  private mutationRequest(conversation: InboxConversation, id: number,
                          text: string | null): Observable<InboxMessage> {
    if (conversation.kind === 'direct') {
      const peer = String(conversation.id);
      return (text === null ? this.direct.deleteMessage(peer, id)
        : this.direct.editMessage(peer, id, text))
        .pipe(map(entry => this.fromDirect(entry, peer)));
    }
    if (conversation.kind === 'community') {
      const communityId = Number(conversation.id);
      return (text === null ? this.timeline.deleteChatForEveryone(communityId, id)
        : this.timeline.editChatMessage(communityId, id, text))
        .pipe(map(entry => this.fromCommunity(entry)));
    }
    if (conversation.kind === 'team' && this.teams) {
      const teamId = Number(conversation.id);
      if (text === null) {
        const original = this.messages.find(item => item.id === id);
        return this.teams.deleteContent(teamId, 'chat', id).pipe(map(() => ({
          ...(original as InboxMessage), text: '', deletedAt: new Date().toISOString(),
          attachments: undefined, attachmentName: null, attachmentMimeType: null, attachmentSize: null })));
      }
      return this.teams.editContent(teamId, 'chat', id, text).pipe(map(entry => this.fromTeam(entry)));
    }
    const sessionId = Number(conversation.id);
    return (text === null ? this.sessions.deleteMessage(sessionId, id)
      : this.sessions.editMessage(sessionId, id, text))
      .pipe(map(entry => this.fromSession(entry)));
  }

  private commitMessageMutation(message: InboxMessage, text: string | null): void {
    const conversation = this.selected;
    if (!conversation || message.key !== conversation.key || this.mutationPending) return;
    if (text === null ? !this.canDeleteSentMessage(message) : !this.canEditSentMessage(message)) return;
    const version = ++this.mutationVersion;
    const key = conversation.key;
    this.mutationPending = true;
    this.mutationError = '';
    this.mutationRequest(conversation, message.id, text).pipe(timeout(10_000),
      finalize(() => {
        if (version === this.mutationVersion) this.mutationPending = false;
      })).subscribe({
      next: updated => {
        if (version !== this.mutationVersion || key !== this.selectedKey) return;
        this.applyMessageMutation(key, updated);
        this.cancelMessageMutation();
      },
      error: () => {
        if (version === this.mutationVersion && key === this.selectedKey) {
          this.mutationError = t('chat.mutationFailed');
        }
      }
    });
  }

  saveEditedMessage(message: InboxMessage): void {
    const text = this.editDraft.trim();
    if (!text || text.length > 2000 || text === message.text) return;
    this.commitMessageMutation(message, text);
  }

  confirmDeleteMessage(message: InboxMessage): void {
    if (this.confirmingDeleteMessageId !== message.id) return;
    this.commitMessageMutation(message, null);
  }

  private updatePreviewFromHistory(key: string, messages: InboxMessage[]): void {
    const last = messages[messages.length - 1];
    if (!last) return;
    this.conversations = orderInbox(this.conversations.map(conversation =>
      conversation.key === key
        ? { ...conversation, latestText: last.text, latestAt: last.createdAt,
            latestMessageId: last.id }
        : conversation));
  }

  private loadComposerAccess(conversation: InboxConversation): void {
    const version = ++this.composerVersion;
    this.composerAccessError = false;
    if (conversation.kind === 'community' || conversation.kind === 'team') {
      // Community/team history independently confirms membership before enabling writes.
      return;
    }
    const access: Observable<boolean> = conversation.kind === 'direct'
      ? this.direct.info(String(conversation.id)).pipe(map(info => !info.chatBlocked))
      : this.sessions.detail(Number(conversation.id)).pipe(map(detail => this.sessionIsWritable(detail)));
    access.pipe(timeout(10000)).subscribe({
      next: allowed => {
        if (version !== this.composerVersion || conversation.key !== this.selectedKey) return;
        this.composerAllowed = allowed;
        this.composerAccessLoading = false;
      },
      error: () => {
        if (version !== this.composerVersion || conversation.key !== this.selectedKey) return;
        this.composerAllowed = false;
        this.composerAccessError = true;
        this.composerAccessLoading = false;
      }
    });
  }

  retryComposerAccess(): void {
    const conversation = this.selected;
    if (!conversation || !this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()) return;
    this.composerAllowed = false;
    this.composerAccessLoading = true;
    this.loadComposerAccess(conversation);
  }

  private sessionIsWritable(session: SessionDetail): boolean {
    const kickoff = Date.parse(session.gameDate || '');
    return (session.joined === true || Boolean(this.currentUsername
        && session.creatorUsername?.toLowerCase() === this.currentUsername.toLowerCase()))
      && session.status !== 'CANCELLED' && session.status !== 'COMPLETED'
      && session.problemType !== 'NOT_OCCURRED'
      && Number.isFinite(kickoff) && Date.now() < kickoff;
  }

  canSendMessage(): boolean {
    return Boolean(this.selected && this.isSelectedSessionOpen()
      && this.composerAllowed && !this.composerAccessLoading
      && !this.previewLoading && !this.previewError && !this.sending && !this.deliveryUncertain
      && !this.deliveryChecking && !this.voiceRecording && !this.voiceFinalizing
      && (this.draft.trim().length > 0 || !!this.selectedShare || !!this.selectedCallUp || !!this.selectedPoll
          || (this.attachmentControlsReady && (!!this.selectedAttachment || !!this.selectedGif)))
      && this.draft.trim().length <= 2000
      && (!this.selectedGif || !!encodeGiphyText(this.selectedGif, this.draft.trim()))
      && (!this.selectedShare || !!encodeShareMessage(this.selectedShare, this.draft.trim()))
      // A call-up is an exact envelope: it travels alone, without a caption.
      && (!this.selectedCallUp || (this.draft.trim().length === 0 && !!encodeCallUp(this.selectedCallUp.id)))
      && (!this.selectedPoll || (this.draft.trim().length === 0
          && !!encodePoll(this.selectedPoll.question, this.selectedPoll.options))));
  }

  replyToMessage(message: InboxMessage): void {
    if (message.id <= 0 || message.key !== this.selectedKey
        || !this.composerAllowed || this.sending || this.deliveryUncertain) return;
    this.replyingTo = message;
    this.replyDrafts.set(message.key, message);
    this.composerTextarea?.nativeElement.focus({ preventScroll: true });
  }

  cancelReply(): void {
    if (this.sending || this.deliveryUncertain) return;
    if (this.selectedKey) this.replyDrafts.delete(this.selectedKey);
    this.replyingTo = null;
  }

  readonly mentionTokenPattern=/(^|\s)(@[\p{L}\p{N}_.-]{2,32})/gu;
  readonly linkParts = linkParts;

  messageMentionParts(value:string):Array<{text:string;username:string|null}> {
    const result:Array<{text:string;username:string|null}>=[];
    const regex=/(^|\s)(@[\p{L}\p{N}_.-]{2,32})/gu;
    let index=0,match:RegExpExecArray|null;
    while((match=regex.exec(value))!==null){
      const start=match.index+match[1].length;
      if(start>index)result.push({text:value.slice(index,start),username:null});
      result.push({text:match[2],username:match[2].slice(1)});
      index=start+match[2].length;
    }
    if(index<value.length)result.push({text:value.slice(index),username:null});
    return result.length?result:[{text:value,username:null}];
  }
    mentionMatches:CommunityProfile[]=[];
  mentionLoading=false;
  mentionOpen=false;
  private mentionQueryVersion=0;
  private mentionTimer:ReturnType<typeof setTimeout>|null=null;
  private draftMention():string {
    return /(?:^|\s)@([\p{L}\p{N}_.-]{0,32})$/u.exec(this.draft)?.[1] || '';
  }
  dismissMention(event:Event):void {
    if(!this.mentionOpen)return;
    event.preventDefault();
    this.mentionQueryVersion++;
    if(this.mentionTimer)clearTimeout(this.mentionTimer);
    this.mentionMatches=[];this.mentionLoading=false;this.mentionOpen=false;
  }
  selectMention(username:string):void {
    if(!this.mentionMatches.some(profile=>profile.username===username))return;
    this.draft=this.draft.replace(/@([\p{L}\p{N}_.-]{0,32})$/u,'@'+username)+' ';
    this.mentionMatches=[];this.mentionLoading=false;this.mentionOpen=false;this.mentionQueryVersion++;
    this.onTypingInput();
  }
  onTypingInput(): void {
    if(this.mentionTimer)clearTimeout(this.mentionTimer);
    const match=/(?:^|\s)@([\p{L}\p{N}_.-]{0,32})$/u.exec(this.draft);
    const term=this.draftMention(),version=++this.mentionQueryVersion;
    this.mentionOpen=!!match && !!this.selected;
    this.mentionMatches=[];this.mentionLoading=this.mentionOpen;
    if(this.mentionOpen){
      this.mentionTimer=setTimeout(()=>{
        (term ? this.contacts.searchProfiles(term) : this.contacts.findProfiles({})).subscribe({
          next:profiles=>{if(version!==this.mentionQueryVersion)return;
            this.mentionMatches=profiles.filter(p=>p.username && (!term || [p.username,p.fullName,p.nickname].some(value=>value?.toLowerCase().includes(term.toLowerCase())))).slice(0,5);
            this.mentionLoading=false;},
          error:()=>{if(version===this.mentionQueryVersion){this.mentionMatches=[];this.mentionLoading=false;}}
        });
      },250);
    }
    const conversation = this.selected;
    if (!conversation) return;
    this.typing.input(conversation.kind as any, conversation.id, this.draft, this.canSendMessage());
  }

  private clearAttachmentRetry(): void {
    if (this.attachmentRetryTimer) clearTimeout(this.attachmentRetryTimer);
    this.attachmentRetryTimer = undefined;
  }

  private loadAttachmentAvailability(conversation: InboxConversation, attempt = 0): void {
    this.attachmentReady = false;
    if (!this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()) return;
    const available = conversation.kind === 'direct'
      ? (typeof this.direct.attachmentsAvailable === 'function'
          ? this.direct.attachmentsAvailable(String(conversation.id)) : of({available: false}))
      : conversation.kind === 'community'
      ? (typeof this.timeline.chatAttachmentsAvailable === 'function'
          ? this.timeline.chatAttachmentsAvailable(Number(conversation.id)) : of({available: false}))
      : conversation.kind === 'team'
      ? (this.teams ? this.teams.attachmentsAvailable(Number(conversation.id), 'chat') : of({available: false}))
      : (typeof this.sessions.attachmentsAvailable === 'function'
          ? this.sessions.attachmentsAvailable(Number(conversation.id)) : of({available: false}));
    const viewVersion = this.attachmentViewVersion;
    available.pipe(timeout(10000), catchError(() => of({available: false})))
      .subscribe(result => {
        if (viewVersion !== this.attachmentViewVersion || this.selectedKey !== conversation.key
            || !this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()) return;
        this.attachmentReady = result.available === true;
        // One read-only retry covers an initial R2 probe or access-token refresh.
        // Never repeat a file/message POST or retry across chat/account changes.
        if (!this.attachmentReady && attempt === 0 && this.receiptSessionToken) {
          this.clearAttachmentRetry();
          this.attachmentRetryTimer = setTimeout(() => {
            this.attachmentRetryTimer = undefined;
            if (viewVersion === this.attachmentViewVersion
                && this.selectedKey === conversation.key
                && this.isAttachmentIdentityCurrent() && this.isSelectedSessionOpen()) {
              this.loadAttachmentAvailability(conversation, 1);
            }
          }, 6000);
        }
      });
  }

  /**
   * Only a real copied image is intercepted; ordinary text and links retain
   * their browser paste behaviour. No message is sent until Send is pressed.
   */
  onComposerPaste(event: ClipboardEvent): void {
    const file = readPastedChatImage(event.clipboardData);
    if (!file) return;
    event.preventDefault();
    if (!this.attachmentControlsReady || !this.canEditDraft()) {
      this.composerError = t('chat.pasteUnavailable');
      return;
    }
    this.stageAttachment(file);
  }

  private setSelectedAttachment(file: File | null): void {
    for (const extra of this.extraSelectedAttachments) {
      if (extra.url) URL.revokeObjectURL(extra.url);
    }
    this.extraSelectedAttachments = [];
    if (this.selectedAttachmentPreviewUrl) {
      URL.revokeObjectURL(this.selectedAttachmentPreviewUrl);
      this.selectedAttachmentPreviewUrl = null;
    }
    this.selectedAttachment = file;
    if (file && (file.type.startsWith('image/') || file.type.startsWith('video/') || (file.type.startsWith('audio/') && !['audio/webm', 'audio/ogg'].includes(file.type)))) {
      try { this.selectedAttachmentPreviewUrl = URL.createObjectURL(file); }
      catch { /* The filename remains available when previews are unsupported. */ }
    }
  }

  private stageAttachment(file: File): void {
    this.stageAttachments([file]);
  }

  private stageAttachments(incoming: File[]): void {
    if (!incoming.length) return;
    const files = [...this.selectedChatFiles, ...incoming];
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'application/pdf', 'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4',
      'audio/ogg', 'audio/webm'];
    // Documents are recognised by extension (browsers label CSV/Office files inconsistently); the server checks them.
    const office = (file: File) => /\.(docx|xlsx|pptx)$/i.test(file.name);
    const text = (file: File) => /\.(txt|csv)$/i.test(file.name);
    if (files.length > this.maxChatFiles
        || files.reduce((total, file) => total + file.size, 0) > this.maxChatBytes
        || files.some(file => !(allowed.includes(file.type) || office(file) || text(file))
          || file.size === 0 || file.size > (file.type.startsWith('video/') ? 20
            : file.type.startsWith('audio/') ? 12 : office(file) ? 10 : 5) * 1024 * 1024)) {
      this.composerError = appTranslate('Até 4 ficheiros (40 MB no total): imagens, PDF e texto 5 MB, Word/Excel/PowerPoint 10 MB, áudio 12 MB, vídeo 20 MB.');
      return;
    }
    this.clearVoicePreview();
    const pending = [...incoming];
    if (!this.selectedAttachment) this.setSelectedAttachment(pending.shift()!);
    for (const file of pending) {
      let url: string | null = null;
      if (file.type.startsWith('image/') || file.type.startsWith('video/') || file.type.startsWith('audio/')) {
        try { url = URL.createObjectURL(file); } catch { /* filename remains visible */ }
      }
      this.extraSelectedAttachments.push({file, url});
    }
    this.selectedGif = null;
    this.selectedShare = null;
    this.selectedCallUp = null;
    this.selectedPoll = null;
    this.closeAttachmentMenu();
    this.composerError = '';
    this.closeEmojiPicker();
  }

  removeExtraSelectedAttachment(index: number): void {
    if (this.sending || this.deliveryUncertain || index < 0 || index >= this.extraSelectedAttachments.length) return;
    const [removed] = this.extraSelectedAttachments.splice(index, 1);
    if (removed.url) URL.revokeObjectURL(removed.url);
  }

  onAttachmentPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length || !this.attachmentControlsReady || !this.canEditDraft()) return;
    this.stageAttachments(files);
  }

  removeAttachment(): void {
    if (this.sending || this.deliveryUncertain) return;
    this.setSelectedAttachment(null);
    this.clearVoicePreview();
  }

  removeSelectedGif(): void {
    if (this.sending || this.deliveryUncertain) return;
    this.selectedGif = null;
  }

  readStickerMessage(text: string | null | undefined) {
    return readSticker(text);
  }

  /** Tapping a sticker sends it at once, like WhatsApp; a written draft is kept for later. */
  sendSticker(id: string): void {
    const text = encodeSticker(id);
    if (!text || this.selectedAttachment || this.selectedGif || this.selectedPoll || this.selectedCallUp || this.selectedShare) return;
    const keep = this.draft;
    this.draft = text;
    if (!this.canSendMessage()) { this.draft = keep; return; }
    this.sendMessage();
    if (keep.trim()) this.draft = keep;
  }

  readGiphyMessage(text: string) {
    return readGiphyText(text);
  }

  private resetVoiceClock(): void {
    if (this.voiceElapsedTimer) clearInterval(this.voiceElapsedTimer);
    this.voiceElapsedTimer = undefined;
    this.voiceElapsedSeconds = 0;
  }

  private clearVoicePreview(): void {
    if (this.voicePreviewPlayer) {
      this.voicePreviewPlayer.pause();
      this.voicePreviewPlayer.removeAttribute('src');
      this.voicePreviewPlayer.load();
    }
    this.voicePreviewPlayer = null;
    this.voicePreviewPlaying = false;
    this.voicePreviewMuted = false;
    this.voicePreviewDuration = 0;
    this.voicePreviewPosition = 0;
    if (this.voicePreviewUrl) URL.revokeObjectURL(this.voicePreviewUrl);
    this.voicePreviewUrl = null;
  }

  get voiceSupported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
      && typeof MediaRecorder !== 'undefined';
  }

  private voiceFormat(): { mime: string; extension: string } | null {
    if (!this.voiceSupported) return null;
    if (typeof MediaRecorder.isTypeSupported !== 'function') return null;
    if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
      return { mime: 'audio/webm;codecs=opus', extension: 'webm' };
    }
    if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
      return { mime: 'audio/ogg;codecs=opus', extension: 'ogg' };
    }
    return null;
  }

  async startVoiceRecording(): Promise<void> {
    if (!this.attachmentControlsReady
        || !this.canEditDraft() || this.selectedAttachment || this.voiceRecording) return;
    const format = this.voiceFormat();
    if (!format) {
      this.composerError = t('chat.voiceUnsupported');
      return;
    }
    const key = this.selectedKey;
    const generation = ++this.voiceGeneration;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (generation === this.voiceGeneration) this.composerError = t('chat.voicePermission');
      return;
    }
    if (generation !== this.voiceGeneration || this.selectedKey !== key
        || !this.isPageActive() || !this.attachmentControlsReady) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    try {
      // Target ~1.8 MB for five minutes of speech, within the 5 MB server cap.
      const recorder = new MediaRecorder(stream, {
        mimeType: format.mime, audioBitsPerSecond: VOICE_NOTE_AUDIO_BITRATE
      });
      const chunks: Blob[] = [];
      this.voiceRecorder = recorder;
      this.voiceStream = stream;
      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        if (generation === this.voiceGeneration) {
          this.composerError = t('chat.voiceRecordFailed');
          this.cancelVoiceRecording();
        }
      };
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (this.voiceTimer) clearTimeout(this.voiceTimer);
        this.voiceTimer = undefined;
        this.resetVoiceClock();
        this.voiceRecording = false;
        this.voiceFinalizing = false;
        if (this.voiceRecorder === recorder) this.voiceRecorder = null;
        if (this.voiceStream === stream) this.voiceStream = null;
        if (generation !== this.voiceGeneration || this.selectedKey !== key
            || !this.attachmentControlsReady) return;
        const type = format.extension === 'webm' ? 'audio/webm' : 'audio/ogg';
        const recorded = new Blob(chunks, { type });
        if (recorded.size === 0) {
          this.composerError = t('chat.voiceRecordFailed');
          return;
        }
        if (recorded.size > 5 * 1024 * 1024) {
          this.composerError = t('chat.voiceTooLarge');
          return;
        }
        this.clearVoicePreview();
        this.setSelectedAttachment(new File([recorded],
          'voz-' + Date.now() + '.' + format.extension, { type }));
        this.voicePreviewUrl = URL.createObjectURL(recorded);
        this.composerError = '';
      };
      recorder.start(1000);
      this.voiceRecording = true;
      this.voiceFinalizing = false;
      this.composerError = '';
      // Allow a five-minute voice message, stopping safely at the limit.
      this.voiceElapsedSeconds = 0;
      const startedAt = Date.now();
      this.voiceElapsedTimer = setInterval(() => {
        this.voiceElapsedSeconds = Math.min(this.voiceMaxSeconds,
          Math.floor((Date.now() - startedAt) / 1000));
      }, 1000);
      this.voiceTimer = setTimeout(() => this.stopVoiceRecording(),
        VOICE_NOTE_MAX_DURATION_MS);
    } catch {
      stream.getTracks().forEach(track => track.stop());
      this.voiceRecorder = null;
      this.voiceStream = null;
      this.resetVoiceClock();
      this.voiceRecording = false;
      this.voiceFinalizing = false;
      this.composerError = t('chat.voiceRecordFailed');
    }
  }

  stopVoiceRecording(): void {
    if (!this.voiceRecording || !this.voiceRecorder) return;
    this.voiceFinalizing = true;
    if (this.voiceTimer) clearTimeout(this.voiceTimer);
    this.voiceTimer = undefined;
    this.resetVoiceClock();
    if (this.voiceRecorder.state !== 'inactive') this.voiceRecorder.stop();
    this.voiceRecording = false;
  }

  cancelVoiceRecording(): void {
    ++this.voiceGeneration;
    if (this.voiceTimer) clearTimeout(this.voiceTimer);
    this.voiceTimer = undefined;
    this.resetVoiceClock();
    const recorder = this.voiceRecorder;
    this.voiceRecorder = null;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    this.voiceStream?.getTracks().forEach(track => track.stop());
    this.voiceStream = null;
    this.voiceRecording = false;
    this.voiceFinalizing = false;
    this.clearVoicePreview();
  }

  private clearAttachmentPreviews(): void {
    for (const player of this.voicePlayers.values()) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    this.voicePlayers.clear();
    this.voicePlaying.clear();
    this.voiceMuted.clear();
    this.voiceDurations.clear();
    this.voicePositions.clear();
    this.voiceAutoplayRequested.clear();
    for (const url of this.attachmentPreviews.values()) URL.revokeObjectURL(url);
    this.attachmentPreviews.clear();
    for (const url of this.extraAttachmentPreviews.values()) URL.revokeObjectURL(url);
    this.extraAttachmentPreviews.clear();
    this.extraAttachmentLoading.clear();
    this.attachmentLoading.clear();
    this.inlineImageFailures.clear();
    this.expandedImageId = null;
  }

  private releaseVoicePlayer(id: number): void {
    const player = this.voicePlayers.get(id);
    if (player) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    this.voicePlayers.delete(id);
    this.voicePlaying.delete(id);
    this.voiceMuted.delete(id);
    this.voiceAutoplayRequested.delete(id);
    this.voiceDurations.delete(id);
    this.voicePositions.delete(id);
  }

  openVoiceNote(message: InboxMessage): void {
    if (!this.isVoiceNote(message) || this.attachmentLoading.has(message.id)) return;
    if (!this.selected || this.selectedKey !== message.key
        || !this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()) return;
    // A click may start playback once its authorized download has completed.
    // Browsers that block deferred playback still show a normal play control.
    this.voiceAutoplayRequested.add(message.id);
    this.openAttachment(message);
  }

  onVoiceReady(message: InboxMessage, player: HTMLAudioElement): void {
    if (this.selectedKey !== message.key || !this.isAttachmentIdentityCurrent()
        || !this.isSelectedSessionOpen()) return;
    this.voicePlayers.set(message.id, player);
    if (Number.isFinite(player.duration) && player.duration > 0)
      this.voiceDurations.set(message.id, player.duration);
  }

  onVoiceCanPlay(message: InboxMessage, player: HTMLAudioElement): void {
    this.onVoiceReady(message, player);
    if (!this.voiceAutoplayRequested.delete(message.id)) return;
    if (this.selectedKey !== message.key || !this.isAttachmentIdentityCurrent()
        || !this.isSelectedSessionOpen()) return;
    // Do not claim playing until the actual media event fires.
    void player.play().catch(() => { /* User can press Play again. */ });
  }

  toggleVoicePlayback(message: InboxMessage, player: HTMLAudioElement): void {
    if (this.selectedKey !== message.key || !this.isAttachmentIdentityCurrent()
        || !this.isSelectedSessionOpen()) return;
    if (player.paused) {
      void player.play().catch(() => { /* Browser media permissions remain authoritative. */ });
    } else {
      player.pause();
    }
  }

  onVoicePlaybackEvent(id: number, player: HTMLAudioElement): void {
    // A media event can arrive after the user leaves the chat and its private
    // object URLs have already been revoked. Never restore a stale player.
    if (!this.attachmentPreviews.has(id) || !this.isAttachmentIdentityCurrent()
        || !this.isSelectedSessionOpen()) {
      if (!player.paused) player.pause();
      this.voicePlaying.delete(id);
      return;
    }
    this.voicePlayers.set(id, player);
    if (player.paused || player.ended) {
      this.voicePlaying.delete(id);
    } else {
      if (this.voicePreviewPlayer && !this.voicePreviewPlayer.paused) {
        this.voicePreviewPlayer.pause();
        this.voicePreviewPlaying = false;
      }
      // Only one voice note can be audible at a time. Pause on the actual
      // "playing" event, not on click: a browser may reject play() outright.
      for (const [otherId, otherPlayer] of this.voicePlayers) {
        if (otherId === id) continue;
        if (!otherPlayer.paused) otherPlayer.pause();
        this.voicePlaying.delete(otherId);
      }
      this.voicePlaying.add(id);
    }
    this.onVoiceTimeUpdate(id, player);
  }

  onVoiceTimeUpdate(id: number, player: HTMLAudioElement): void {
    if (Number.isFinite(player.duration) && player.duration > 0)
      this.voiceDurations.set(id, player.duration);
    if (Number.isFinite(player.currentTime) && player.currentTime >= 0)
      this.voicePositions.set(id, player.currentTime);
  }

  voiceProgress(id: number): number {
    const duration = this.voiceDurations.get(id) || 0;
    const position = this.voicePositions.get(id) || 0;
    return duration > 0 ? Math.min(100, Math.max(0, Math.round(position / duration * 100))) : 0;
  }

  seekVoice(id: number, player: HTMLAudioElement, event: Event): void {
    const duration = player.duration;
    if (!Number.isFinite(duration) || duration <= 0) return;
    const value = Number((event.target as HTMLInputElement).value);
    if (!Number.isFinite(value)) return;
    player.currentTime = Math.min(duration, Math.max(0, value / 100 * duration));
    this.onVoiceTimeUpdate(id, player);
  }

  voiceTimeLabel(id: number): string {
    const elapsed = this.voicePositions.get(id) || 0;
    const duration = this.voiceDurations.get(id) || 0;
    const format = (seconds: number) => {
      const rounded = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
      return Math.floor(rounded / 60) + ':' + String(rounded % 60).padStart(2, '0');
    };
    return format(elapsed) + ' / ' + format(duration);
  }

  toggleVoiceMute(id: number, player: HTMLAudioElement): void {
    player.muted = !player.muted;
    if (player.muted) this.voiceMuted.add(id);
    else this.voiceMuted.delete(id);
  }

  isVoiceNote(message: InboxMessage): boolean {
    return message.attachmentMimeType === 'audio/webm'
      || message.attachmentMimeType === 'audio/ogg'
      || message.attachmentMimeType === 'audio/mp4';
  }

  isAudioAttachment(message: InboxMessage): boolean {
    return (message.attachmentMimeType || '').startsWith('audio/');
  }

  isVideoAttachment(message: InboxMessage): boolean {
    return ['video/mp4', 'video/webm'].includes(message.attachmentMimeType || '');
  }

  showMessageBody(message: InboxMessage): boolean {
    const body = (message.text || '').trim();
    if (readGiphyText(body)) return false;
    if (!body) return false;
    // The server supplies an automatic filename caption for file-only sends.
    // Do not repeat raw .webm/.ogg names above their playable voice bubble.
    return !message.attachmentName || (body !== '📎 ' + message.attachmentName
      && (!this.isVoiceNote(message) || body !== message.attachmentName));
  }

  isInlineImage(message: InboxMessage): boolean {
    return !!message.attachmentName && message.id > 0
      && ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
        .includes((message.attachmentMimeType || '').toLowerCase());
  }

  loadInlineImage(message: InboxMessage): void {
    if (!this.isInlineImage(message) || this.inlineImageFailures.has(message.id)
        || this.attachmentLoading.has(message.id) || this.attachmentPreviews.has(message.id)) return;
    this.openAttachment(message, true);
  }

  retryInlineImage(message: InboxMessage): void {
    if (!this.isInlineImage(message)) return;
    this.inlineImageFailures.delete(message.id);
    this.loadInlineImage(message);
  }

  expandInlineImage(message: InboxMessage): void {
    if (this.isInlineImage(message) && this.selectedKey === message.key
        && this.isAttachmentIdentityCurrent() && this.isSelectedSessionOpen()
        && this.attachmentPreviews.has(message.id)) {
      this.expandedImageId = message.id;
    }
  }

  @HostListener('document:keydown.escape')
  closeImageViewer(): void {
    this.expandedImageId = null;
  }

  openAttachment(message: InboxMessage, inline = false): void {
    const conversation = this.selected;
    if (!conversation || message.key !== conversation.key
        || !this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()
        || !message.attachmentName || !message.attachmentMimeType || message.id <= 0
        || this.attachmentLoading.has(message.id)) return;
    const existing = this.attachmentPreviews.get(message.id);
    if (existing) {
      if (inline) return; // viewport never hides a loaded image
      this.releaseVoicePlayer(message.id);
      URL.revokeObjectURL(existing);
      this.attachmentPreviews.delete(message.id);
      if (this.expandedImageId === message.id) this.expandedImageId = null;
      return;
    }
    const viewVersion = this.attachmentViewVersion;
    this.attachmentLoading.add(message.id);
    const download = conversation.kind === 'direct'
      ? this.direct.downloadAttachment(String(conversation.id), message.id)
      : conversation.kind === 'community'
      ? this.timeline.downloadChatAttachment(Number(conversation.id), message.id)
      : conversation.kind === 'team' && this.teams
      ? this.teams.downloadContentFile(Number(conversation.id), 'chat', message.id, 0)
      : this.sessions.downloadAttachment(Number(conversation.id), message.id);
    download.pipe(timeout(30000), finalize(() => {
        if (viewVersion === this.attachmentViewVersion) this.attachmentLoading.delete(message.id);
      }))
      .subscribe({
        next: blob => {
          // Never expose a previous login's file, or a download from a chat
          // that was left and reopened while the GET was pending.
          if (viewVersion !== this.attachmentViewVersion || this.selectedKey !== conversation.key
              || !this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()) return;
          const url = URL.createObjectURL(blob);
          if (message.attachmentMimeType?.startsWith('image/')
              || message.attachmentMimeType?.startsWith('audio/')
              || message.attachmentMimeType?.startsWith('video/')) {
            this.inlineImageFailures.delete(message.id);
            this.attachmentPreviews.set(message.id, url);
            if (this.expandWhenLoaded === message.id) {
              this.expandWhenLoaded = null;
              this.detailsOpen = false;
              this.expandedImageId = message.id;
            }
          } else {
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = message.attachmentName || 'anexo.pdf';
            anchor.rel = 'noopener';
            anchor.click();
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
          }
        },
        error: () => {
          this.voiceAutoplayRequested.delete(message.id);
          if (viewVersion === this.attachmentViewVersion && this.selectedKey === conversation.key
              && this.isAttachmentIdentityCurrent()) {
            if (inline) this.inlineImageFailures.add(message.id);
            else this.composerError = t('chat.attachmentDownloadFailed');
          }
        }
      });
  }

  extraAttachmentKey(message: InboxMessage, index: number): string {
    return message.key + '/' + message.id + '/' + index;
  }

  openExtraAttachment(message: InboxMessage,
      attachment: {index: number; filename: string; mimeType: string}): void {
    const conversation = this.selected;
    if (!conversation || this.selectedKey !== message.key
        || !this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()
        || message.deletedAt || attachment.index <= 0 || attachment.index >= this.maxChatFiles) return;
    const key = this.extraAttachmentKey(message, attachment.index);
    const old = this.extraAttachmentPreviews.get(key);
    if (old) {
      URL.revokeObjectURL(old);
      this.extraAttachmentPreviews.delete(key);
      return;
    }
    if (this.extraAttachmentLoading.has(key)) return;
    const version = this.attachmentViewVersion;
    this.extraAttachmentLoading.add(key);
    const request = conversation.kind === 'direct'
      ? this.direct.downloadAttachmentAt(String(conversation.id), message.id, attachment.index)
      : conversation.kind === 'community'
        ? this.timeline.downloadChatAttachmentAt(Number(conversation.id), message.id, attachment.index)
        : conversation.kind === 'team' && this.teams
        ? this.teams.downloadContentFile(Number(conversation.id), 'chat', message.id, attachment.index)
        : this.sessions.downloadAttachmentAt(Number(conversation.id), message.id, attachment.index);
    request.pipe(timeout(30000), finalize(() => this.extraAttachmentLoading.delete(key))).subscribe({
      next: blob => {
        if (version !== this.attachmentViewVersion || this.selectedKey !== message.key
            || !this.isAttachmentIdentityCurrent() || !this.isSelectedSessionOpen()) return;
        if (blob.type.toLowerCase() !== attachment.mimeType.toLowerCase()) {
          this.composerError = appTranslate('O ficheiro recebido não corresponde ao formato esperado.');
          return;
        }
        const url = URL.createObjectURL(blob);
        if (blob.type.startsWith('image/') || blob.type.startsWith('video/') || blob.type.startsWith('audio/')) {
          this.extraAttachmentPreviews.set(key, url);
        } else {
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = attachment.filename;
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        }
      },
      error: () => { if (version === this.attachmentViewVersion) this.composerError = t('chat.attachmentDownloadFailed'); }
    });
  }

  toggleAttachmentMenu(): void {
    if (!this.canEditDraft() || !this.isAttachmentIdentityCurrent()) return;
    this.closeEmojiPicker();
    this.closeSharePicker();
    this.attachmentMenuOpen = !this.attachmentMenuOpen;
  }
  closeAttachmentMenu(): void { this.attachmentMenuOpen = false; }

  /** Location shared in chat: shown as a small map with "Abrir no mapa". */
  private readonly sanitizer = inject(DomSanitizer);
  private readonly locationMaps = new Map<string, SafeResourceUrl>();
  readLocationMessage(text: string): ChatLocation | null { return readChatLocation(text); }
  /** A shared Jynlo post shows as a card under the message, like on Instagram. */
  sharedPostId(text: string | null | undefined): number | null { return readSharedPostId(text); }
  locationMapUrl(loc: ChatLocation): SafeResourceUrl {
    const key = loc.lat.toFixed(6) + ',' + loc.lng.toFixed(6);
    let url = this.locationMaps.get(key);
    // Only validated numbers reach this trusted iframe URL.
    if (!url) { url = this.sanitizer.bypassSecurityTrustResourceUrl(osmEmbedUrl(loc.lat, loc.lng)); this.locationMaps.set(key, url); }
    return url;
  }
  locationBusy = false;
  locationNotice = '';
  /** Asks the browser for the exact position only on this tap; the person reviews the message before sending. */
  shareCurrentLocation(): void {
    this.closeAttachmentMenu();
    if (this.locationBusy) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.locationNotice = appTranslate('Este navegador não consegue obter a localização.');
      return;
    }
    this.locationBusy = true;
    this.locationNotice = appTranslate('A obter a tua localização…');
    const key = this.selected?.key;
    navigator.geolocation.getCurrentPosition(position => {
      this.locationBusy = false;
      if (this.selected?.key !== key) { this.locationNotice = ''; return; }
      const { latitude, longitude, accuracy } = position.coords;
      this.draft = [this.draft.trim(), chatLocationText(latitude, longitude, accuracy)].filter(Boolean).join('\n');
      this.locationNotice = appTranslate('A localização está na mensagem. Revê e carrega em Enviar.');
      setTimeout(() => this.composerTextarea?.nativeElement.focus(), 0);
    }, error => {
      this.locationBusy = false;
      this.locationNotice = error?.code === 1
        ? appTranslate('Não deste autorização para a localização. Podes ativá-la nas definições do navegador.')
        : appTranslate('Não foi possível obter a localização. Tenta novamente.');
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }
  closeSharePicker(): void {
    ++this.sharePickerVersion;
    this.sharePickerOpen = false;
    this.sharePickerLoading = false;
    this.sharePickerSearch = '';
    this.shareChoices = [];
  }
  openSharePicker(): void {
    if (!this.canEditDraft() || !this.isAttachmentIdentityCurrent()) return;
    this.closeAttachmentMenu();
    this.closeEmojiPicker();
    this.sharePickerOpen = true;
    this.sharePickerTab = 'profile';
    this.sharePickerSearch = '';
    this.sharePickerError = false;
    this.sharePickerLoading = true;
    const version = ++this.sharePickerVersion;
    const selectedKey = this.selectedKey;
    forkJoin({
      people: this.contacts.friends().pipe(timeout(10000), catchError(() => of([]))),
      communities: this.groups.mine().pipe(timeout(10000), catchError(() => of([]))),
      sessions: this.sessions.mine().pipe(timeout(10000), catchError(() =>
        of({created:[],joined:[],waitlisted:[]})))
    }).subscribe({
      next: ({people, communities, sessions}) => {
        if (!this.sharePickerOpen || version !== this.sharePickerVersion
            || selectedKey !== this.selectedKey || !this.isAttachmentIdentityCurrent()) return;
        const friends: ShareChoice[] = people
          .filter(person => !person.chatBlocked && !person.blockedByMe
            && person.username.toLowerCase() !== this.currentUsername.toLowerCase())
          .map(person => ({kind:'profile' as const,id:person.username,
            title:person.nickname || person.fullName || person.username, subtitle:'@'+person.username}));
        // Let members share their own public profile even with no friends yet.
        if (this.currentUsername) friends.unshift({
          kind:'profile', id:this.currentUsername, title:'@'+this.currentUsername,
          subtitle:t('chat.shareMyProfile')
        });
        const included = new Set<number>();
        const events: ShareChoice[] = [...sessions.created,...sessions.joined]
          .filter(session => {
            if (included.has(session.id) || session.privateGame || session.audience === 'COMMUNITY_ONLY'
                || !Number.isFinite(Date.parse(session.gameDate))
                || Date.parse(session.gameDate) <= Date.now()
                || ['CANCELLED','COMPLETED','NOT_OCCURRED'].includes(session.status)) return false;
            included.add(session.id);
            return true;
          }).map(session => ({kind:'session' as const,id:String(session.id),
            title:session.sport+' · '+session.city,
            subtitle:new Date(session.gameDate).toLocaleDateString(appLocale())}));
        const groups: ShareChoice[] = communities
          .filter(group => group.visibility === 'PUBLIC')
          .map(group => ({kind:'community' as const,id:String(group.id),
            title:group.name,subtitle:group.sport||''}));
        this.shareChoices = [...friends,...events,...groups];
        this.sharePickerLoading = false;
      },
      error: () => { if(version===this.sharePickerVersion){
        this.sharePickerLoading=false;this.sharePickerError=true;
      }}
    });
  }
  selectShareChoice(choice: ShareChoice): void {
    if (!this.sharePickerOpen || !this.isAttachmentIdentityCurrent() || !this.canEditDraft()
        || !this.shareChoices.some(item => item.kind === choice.kind && item.id === choice.id)
        || !encodeShareMessage(choice,this.draft.trim())) return;
    this.selectedShare = choice;
    this.selectedCallUp = null;
    this.selectedPoll = null;
    this.setSelectedAttachment(null);
    this.selectedGif = null;
    this.clearVoicePreview();
    this.composerError = '';
    this.closeSharePicker();
  }
  removeSelectedShare(): void {
    if (!this.sending && !this.deliveryUncertain) this.selectedShare = null;
  }
  readSharedMessage(text: string) { return readSharedMessage(text); }
  readCallUp(text: string | null | undefined) { return readCallUp(text); }
  readPoll(text: string | null | undefined) { return readPoll(text); }
  pollKind(): 'session' | 'community' | null {
    const kind = this.selected?.kind;
    return kind === 'session' || kind === 'community' ? kind : null;
  }
  pollConversationId(): string { return this.selected ? String(this.selected.id) : ''; }
  /** Polls belong to group chats: sessions and communities. */
  pollAvailable(): boolean { return this.pollKind() !== null; }
  openPollEditor(): void {
    if (!this.pollAvailable() || !this.canEditDraft() || !this.isAttachmentIdentityCurrent()) return;
    this.closeAttachmentMenu();
    this.closeSharePicker();
    this.closeCallUpPicker();
    this.pollQuestion = this.selectedPoll?.question ?? '';
    this.pollOptions = this.selectedPoll ? [...this.selectedPoll.options] : ['', ''];
    this.pollInvalid = false;
    this.pollEditorOpen = true;
  }
  closePollEditor(): void { this.pollEditorOpen = false; }
  addPollOption(): void { if (this.pollOptions.length < POLL_MAX_OPTIONS) this.pollOptions = [...this.pollOptions, '']; }
  removePollOption(index: number): void {
    if (this.pollOptions.length > 2) this.pollOptions = this.pollOptions.filter((_, i) => i !== index);
  }
  setPollOption(index: number, value: string): void {
    this.pollOptions = this.pollOptions.map((option, i) => i === index ? value : option);
  }
  trackPollOption(index: number): number { return index; }
  usePoll(): void {
    const encoded = encodePoll(this.pollQuestion, this.pollOptions);
    const poll = encoded ? readPoll(encoded) : null;
    if (!poll) { this.pollInvalid = true; return; }
    this.selectedPoll = poll;
    this.selectedCallUp = null;
    this.selectedShare = null;
    this.selectedGif = null;
    this.setSelectedAttachment(null);
    this.clearVoicePreview();
    this.composerError = '';
    this.pollEditorOpen = false;
  }
  get viewerUsername(): string { return this.currentUsername; }
  /** Call-ups make sense where a group answers: direct and community chats. */
  callUpAvailable(): boolean {
    return !!this.selected && (this.selected.kind === 'direct' || this.selected.kind === 'community');
  }
  openCallUpPicker(): void {
    if (!this.callUpAvailable() || !this.canEditDraft() || !this.isAttachmentIdentityCurrent()) return;
    this.closeAttachmentMenu();
    this.closeSharePicker();
    this.callUpPickerOpen = true;
    this.callUpLoading = true;
    this.callUpError = false;
    const version = ++this.callUpVersion;
    const selectedKey = this.selectedKey;
    this.sessions.mine().pipe(timeout(10000)).subscribe({
      next: mine => {
        if (!this.callUpPickerOpen || version !== this.callUpVersion || selectedKey !== this.selectedKey) return;
        this.callUpChoices = (mine.created || [])
          .filter(session => ['OPEN','FULL'].includes(session.status)
            && Number.isFinite(Date.parse(session.gameDate)) && Date.parse(session.gameDate) > Date.now())
          .sort((a, b) => Date.parse(a.gameDate) - Date.parse(b.gameDate))
          .map(session => ({ id: session.id, title: session.sport + ' · ' + session.city,
            subtitle: new Date(session.gameDate).toLocaleString(appLocale(),
              { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
              + ' · ' + session.participantCount + '/' + session.maxParticipants }));
        this.callUpLoading = false;
      },
      error: () => { if (version === this.callUpVersion) { this.callUpLoading = false; this.callUpError = true; } }
    });
  }
  closeCallUpPicker(): void { this.callUpPickerOpen = false; this.callUpVersion++; }
  selectCallUp(choice: CallUpChoice): void {
    if (!this.callUpPickerOpen || !this.callUpChoices.some(item => item.id === choice.id)) return;
    this.selectedCallUp = choice;
    this.selectedPoll = null;
    this.selectedShare = null;
    this.selectedGif = null;
    this.setSelectedAttachment(null);
    this.clearVoicePreview();
    this.composerError = '';
    this.closeCallUpPicker();
  }
  removeSelectedCallUp(): void {
    if (!this.sending && !this.deliveryUncertain) this.selectedCallUp = null;
  }
  removeSelectedPoll(): void {
    if (!this.sending && !this.deliveryUncertain) this.selectedPoll = null;
  }
  storyShareFromChatText(text: string | null | undefined) { return storyShareFromChatText(text); }
  displayMessagePreview(value: string | null | undefined): string {
    if (!value) return '';
    if (storyIdFromChatText(value)!==null) return 'Story partilhada';
    const shared = readSharedMessage(value);
    if (shared) return t('chat.shareType.' + shared.kind) + ': ' + shared.title;
    if (readCallUp(value) !== null) return '📣 ' + t('chat.callUp.title');
    const poll = readPoll(value);
    if (poll) return '📊 ' + poll.question;
    if (readSticker(value) || value.startsWith('[JYNLO:STICKER:1]')) return '🏷️ ' + t('Sticker');
    // Reserved GIPHY envelopes must never appear as raw JSON in previews,
    // including historic malformed envelopes that cannot be rendered as media.
    const media = chatMediaPreviewKind(value);
    if (media) return t('chat.mediaPreview.' + media);
    return value;
  }

  toggleEmojiPicker(): void {
    if (!this.canEditDraft()) return;
    this.closeSharePicker();
    this.closeAttachmentMenu();
    if (this.emojiPickerOpen && this.pickerTab === 'emoji') {
      this.closeEmojiPicker();
    } else {
      this.emojiPickerOpen = true;
      this.pickerTab = 'emoji';
      this.stopGifRequests();
    }
  }

  openGifPicker(): void {
    if (!this.canEditDraft() || !this.attachmentControlsReady) return;
    if (this.emojiPickerOpen && this.pickerTab === 'gif') {
      this.closeEmojiPicker();
      return;
    }
    this.emojiPickerOpen = true;
    this.pickerTab = 'gif';
    if (this.gifAvailable === null) void this.configureGifPicker();
    else if (this.gifAvailable && this.gifResults.length === 0) void this.searchGifResults(0);
    else if (this.gifAvailable === false) this.gifResults = findCuratedGifs(this.gifQuery);
  }

  selectPickerTab(tab: 'emoji' | 'gif' | 'sticker'): void {
    if (tab === 'sticker') { this.emojiPickerOpen = true; this.pickerTab = 'sticker'; this.stopGifRequests(); return; }
    if (tab === 'gif') {
      if (!this.attachmentControlsReady) return;
      this.emojiPickerOpen = true;
      this.pickerTab = 'gif';
      if (this.gifAvailable === null) void this.configureGifPicker();
      else if (this.gifAvailable === false) this.gifResults = findCuratedGifs(this.gifQuery);
      else if (!this.gifLoading && this.gifResults.length === 0)
        void this.searchGifResults(0);
    } else {
      this.emojiPickerOpen = true;
      this.pickerTab = 'emoji';
      this.stopGifRequests();
    }
  }

  private stopGifRequests(): void {
    if (this.gifTimer) clearTimeout(this.gifTimer);
    this.gifTimer = undefined;
    this.gifSearchAbort?.abort();
    this.gifSearchAbort = undefined;
    this.gifDownloadAbort?.abort();
    this.gifDownloadAbort = undefined;
    this.gifConfigAbort?.abort();
    this.gifConfigAbort = undefined;
    ++this.gifRequestVersion;
    this.gifLoading = false;
    this.gifSelectingId = null;
  }

  closeEmojiPicker(): void {
    this.emojiPickerOpen = false;
    this.stopGifRequests();
    this.pickerTab = 'emoji';
    this.gifQuery = '';
    this.gifResults = [];
    this.gifError = '';
    this.gifHasMore = false;
  }

  private async configureGifPicker(): Promise<void> {
    if (!this.emojiPickerOpen || this.pickerTab !== 'gif') return;
    const generation = ++this.gifRequestVersion;
    const controller = new AbortController();
    this.gifConfigAbort = controller;
    this.gifLoading = true;
    try {
      const key = await readGifProviderKey(controller.signal);
      if (generation !== this.gifRequestVersion || !this.emojiPickerOpen
          || this.pickerTab !== 'gif') return;
      this.gifApiKey = key;
      this.gifAvailable = !!key;
      if (key) await this.searchGifResults(0);
      else this.gifResults = findCuratedGifs(this.gifQuery);
    } catch {
      if (generation === this.gifRequestVersion && !controller.signal.aborted) {
        this.gifAvailable = false;
        this.gifResults = findCuratedGifs(this.gifQuery);
      }
    } finally {
      if (generation === this.gifRequestVersion) this.gifLoading = false;
      if (this.gifConfigAbort === controller) this.gifConfigAbort = undefined;
    }
  }

  onGifSearchInput(term: string): void {
    this.gifQuery = term.slice(0, 50);
    this.gifResults = [];
    this.gifHasMore = false;
    this.gifError = '';
    this.stopGifRequests();
    if (!this.emojiPickerOpen || this.pickerTab !== 'gif') return;
    if (this.gifAvailable === false) {
      // Show locally filtered public GIFs immediately. No network request.
      this.gifResults = findCuratedGifs(this.gifQuery);
      return;
    }
    if (!this.gifAvailable) return;
    this.gifLoading = true;
    this.gifTimer = setTimeout(() => {
      this.gifTimer = undefined;
      void this.searchGifResults(0);
    }, 350);
  }

  searchGifCategory(phrase: string): void {
    if (!this.gifCategories.some(category => category.phrase === phrase)
        || this.gifAvailable === null || !this.emojiPickerOpen || this.pickerTab !== 'gif') return;
    this.onGifSearchInput(phrase);
  }

  async searchGifResults(offset: number): Promise<void> {
    if (!this.gifApiKey || !this.emojiPickerOpen || this.pickerTab !== 'gif'
        || !this.attachmentControlsReady || !this.canEditDraft()) return;
    this.gifSearchAbort?.abort();
    const version = ++this.gifRequestVersion;
    const key = this.selectedKey;
    const controller = new AbortController();
    this.gifSearchAbort = controller;
    this.gifLoading = true;
    this.gifError = '';
    try {
      const language = currentAppLanguage();
      const found = await findGiphy(this.gifApiKey, this.gifQuery, offset,
        controller.signal, language);
      if (version !== this.gifRequestVersion || key !== this.selectedKey
          || !this.emojiPickerOpen || this.pickerTab !== 'gif'
          || !this.attachmentControlsReady) return;
      this.gifResults = offset ? [...this.gifResults, ...found.results] : found.results;
      this.gifHasMore = found.hasMore;
    } catch {
      if (version === this.gifRequestVersion && !controller.signal.aborted)
        this.gifError = t('chat.gifLoadFailed');
    } finally {
      if (version === this.gifRequestVersion) this.gifLoading = false;
      if (this.gifSearchAbort === controller) this.gifSearchAbort = undefined;
    }
  }

  chooseGif(choice: GifChoice): void {
    if (!this.canEditDraft() || !this.attachmentControlsReady
        || !this.emojiPickerOpen || this.pickerTab !== 'gif') return;
    // GIPHY forbids rehosting its API media by default. Never download and
    // reupload this file to Jynlo's R2: send metadata/link as text instead.
    if (!encodeGiphyText(choice, this.draft.trim())) {
      this.gifError = t('chat.gifCaptionTooLong');
      return;
    }
    this.selectedGif = choice;
    this.selectedShare = null;
    this.selectedCallUp = null;
    this.selectedPoll = null;
    this.setSelectedAttachment(null);
    this.clearVoicePreview();
    this.composerError = '';
    this.closeEmojiPicker();
  }

  /** Insert at the caret, preserving selected text, pending drafts and focus. */
  insertEmoji(emoji: string): void {
    if (!this.canEditDraft() || !isSingleEmoji(emoji)) return;
    const textarea = this.composerTextarea?.nativeElement;
    const start = textarea?.selectionStart ?? this.draft.length;
    const end = textarea?.selectionEnd ?? start;
    const next = this.draft.slice(0, start) + emoji + this.draft.slice(end);
    // HTML textarea.maxLength counts UTF-16 units, including surrogate pairs.
    if (next.length > 2000) return;
    this.draft = next;
    this.closeEmojiPicker();
    this.onTypingInput();
    textarea?.focus({ preventScroll: true });
    textarea?.setSelectionRange(start + emoji.length, start + emoji.length);
  }

  private canEditDraft(): boolean {
    return Boolean(this.selected && this.composerAllowed && !this.composerAccessLoading
      && this.isSelectedSessionOpen() && !this.previewLoading && !this.previewError
      && !this.sending && !this.deliveryUncertain && !this.deliveryChecking
      && !this.voiceRecording && !this.voiceFinalizing);
  }

  onComposerEnter(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (keyboard.shiftKey || keyboard.isComposing || keyboard.keyCode === 229) return;
    if(this.mentionOpen){
      keyboard.preventDefault();
      if(this.mentionMatches.length)this.selectMention(this.mentionMatches[0].username);
      return;
    }
    keyboard.preventDefault();
    this.sendMessage();
  }

  private recentHistory(conversation: InboxConversation): Observable<InboxMessage[]> {
    if (conversation.kind === 'direct') return this.direct.recentHistory(String(conversation.id))
      .pipe(map(page => page.content.map(item => this.fromDirect(item, String(conversation.id)))));
    if (conversation.kind === 'community') return this.timeline.list(Number(conversation.id), 'CHAT')
      .pipe(map(entries => entries.map(item => this.fromCommunity(item))));
    if (conversation.kind === 'team') return this.teamHistory(Number(conversation.id));
    return this.sessions.messages(Number(conversation.id))
      .pipe(map(entries => entries.map(item => this.fromSession(item))));
  }

  sendMessage(): void {
    this.closeEmojiPicker();
    this.closeSharePicker();
    this.closeAttachmentMenu();
    this.typing.stop();
    const conversation = this.selected;
    if (!conversation || !this.canSendMessage()) return;
    const key = conversation.key;
    // A file chosen under a prior login must never be submitted by this tab.
    if (this.selectedAttachment && !this.attachmentControlsReady) return;
    const file = this.selectedAttachment;
    const attachmentFiles = this.selectedChatFiles;
    const draftAtSend = this.draft;
    const caption = this.draft.trim();
    // Server sends the same synthesized text for an attachment without a caption.
    const name = file?.name.replace(/\\/g, '/').split('/').pop()?.replace(/[\\x00-\\x1f\\x7f]/g, '').trim().slice(-160);
    const text = this.selectedPoll ? encodePoll(this.selectedPoll.question, this.selectedPoll.options)
      : this.selectedCallUp ? encodeCallUp(this.selectedCallUp.id)
      : this.selectedShare ? encodeShareMessage(this.selectedShare, caption)
      : this.selectedGif ? encodeGiphyText(this.selectedGif, caption)
      : file && !caption ? '📎 ' + (name || 'anexo') : caption;
    const replyId = this.replyingTo?.key === key ? this.replyingTo.id : null;
    const pending: RecoverableSend = { key, text, replyToMessageId: replyId,
      knownIds: new Set(this.messages.map(item => item.id)),
      startedAt: Date.now(), draftAtSend };


    let send: Observable<InboxMessage>;
    if (conversation.kind === 'direct') {
      const request = attachmentFiles.length > 1
        ? this.direct.sendAttachments(String(conversation.id), attachmentFiles, caption, replyId || undefined)
        : file
        ? this.direct.sendAttachment(String(conversation.id), file, caption, replyId || undefined)
        : replyId
        ? this.direct.send(String(conversation.id), text, replyId)
        : this.direct.send(String(conversation.id), text);
      send = request.pipe(map(message => this.fromDirect(message, String(conversation.id))));
    } else if (conversation.kind === 'community') {
      const request = attachmentFiles.length > 1
        ? this.timeline.sendChatAttachments(Number(conversation.id), attachmentFiles, caption, replyId || undefined)
        : file
        ? this.timeline.sendChatAttachment(Number(conversation.id), file, caption, replyId || undefined)
        : replyId
        ? this.timeline.send(Number(conversation.id), 'CHAT', text, replyId)
        : this.timeline.send(Number(conversation.id), 'CHAT', text);
      send = request.pipe(map(message => this.fromCommunity(message)));
    } else if (conversation.kind === 'team' && this.teams) {
      const files = attachmentFiles.length ? attachmentFiles : file ? [file] : [];
      const request = files.length
        ? this.teams.uploadContentFiles(Number(conversation.id), 'chat', files, caption, replyId)
        : this.teams.sendContent(Number(conversation.id), 'chat', text, replyId);
      send = request.pipe(map(message => this.fromTeam(message)));
    } else {
      const request = attachmentFiles.length > 1
        ? this.sessions.sendAttachments(Number(conversation.id), attachmentFiles, caption, replyId || undefined)
        : file
        ? this.sessions.sendAttachment(Number(conversation.id), file, caption, replyId || undefined)
        : replyId
        ? this.sessions.postMessage(Number(conversation.id), text, replyId)
        : this.sessions.postMessage(Number(conversation.id), text);
      send = request.pipe(map(message => this.fromSession(message)));
    }

    this.sendingKeys.add(key);
    this.inFlightByConversation.set(key, pending);
    this.confirmedWhileSending.delete(key);
    // Save BEFORE subscribing to the POST. Reload/crash at any point after
    // clicking Send must remain uncertain, not silently lose that send.
    this.persistPendingSends();
    this.sending = true;
    this.sendErrorsByConversation.delete(key);
    this.composerError = '';
    // A disabled textarea loses focus while the POST is pending. Keep it
    // enabled/read-only and restore focus immediately after button submits.
    // Never steal focus later when the HTTP response arrives.
    this.composerTextarea?.nativeElement.focus({ preventScroll: true });
    // Unlike HTTP GETs, ambiguous POSTs are NEVER automatically retried.
    const sendStartedAt = performance.now();
    let sendOutcome: 'ok' | 'error' | 'timeout' = 'ok';
    send.pipe(timeout(attachmentFiles.length ? 120000 : 10000), tap({ error: (e: unknown) => {
      sendOutcome = (e as { name?: string })?.name === 'TimeoutError' ? 'timeout' : 'error';
    } }), finalize(() => {
      if (!attachmentFiles.length) reportSlowSend(conversation.kind, sendStartedAt, sendOutcome, '/api/');
      this.sendingKeys.delete(key);
      this.inFlightByConversation.delete(key);
      this.confirmedWhileSending.delete(key);
      if (this.selectedKey === key
          && (!this.receiptSessionToken || this.isReceiptSessionCurrent()))
        this.sending = false;
    })).subscribe({
      next: message => {
        // The HTTP POST belongs to the login that initiated it, even if
        // another account has since replaced the token in this browser.
        if (this.receiptSessionToken && !this.isReceiptSessionCurrent()) return;
        // The server's confirmed response belongs to the original thread,
        // even if the user navigated elsewhere while the POST was pending.
        this.acceptRealtime(key, message);
        // A late POST confirmation must not erase a newer draft in this thread.
        const currentDraft = key === this.selectedKey ? this.draft : this.drafts.get(key);
        const currentReply = key === this.selectedKey
          ? this.replyingTo?.id ?? null : this.replyDrafts.get(key)?.id ?? null;
        const unchangedComposition = currentDraft === draftAtSend
          && currentReply === replyId;
        if (unchangedComposition) {
          this.drafts.delete(key);
          this.replyDrafts.delete(key);
        }
        this.pendingByConversation.delete(key);
        this.inFlightByConversation.delete(key);
        this.persistPendingSends();
        this.sendErrorsByConversation.delete(key);
        if (key !== this.selectedKey) return;
        if (this.historicalPreview) this.returnToRecent();
        this.setSelectedAttachment(null);
        this.selectedGif = null;
        this.selectedShare = null;
        this.selectedCallUp = null;
        this.selectedPoll = null;
    this.selectedCallUp = null;
    this.selectedPoll = null;
        this.clearVoicePreview();
        if (unchangedComposition) {
          this.draft = '';
          this.replyingTo = null;
        }
        this.deliveryUncertain = false;
        this.composerError = '';
      },
      error: error => {
        if (this.receiptSessionToken && !this.isReceiptSessionCurrent()) return;
        if (this.isUncertainError(error)) {
          // WebSocket can prove AFTER_COMMIT delivery before HTTP times out.
          // Resolve that race before marking a send uncertain or issuing
          // another GET. Never retry the original POST automatically.
          this.inFlightByConversation.delete(key);
          this.pendingByConversation.set(key, pending);
          this.persistPendingSends();
          const confirmed = this.confirmedWhileSending.get(key)
            || (key === this.selectedKey
              ? this.messages.find(item => this.matchesPending(item, pending))
              : undefined);
          if (confirmed && this.matchesPending(confirmed, pending)) {
            this.confirmFromHistoryIfPresent(key, [confirmed]);
            return;
          }
          if (key === this.selectedKey) {
            this.deliveryUncertain = true;
            this.composerError = t('chat.sendUncertain');
            this.verifyDelivery();
          }
        } else {
          this.inFlightByConversation.delete(key);
          this.persistPendingSends();
          const errorText = t('feedback.chat.sendError');
          this.sendErrorsByConversation.set(key, errorText);
          if (key === this.selectedKey) {
            this.composerError = errorText;
            // Permissions may have changed while this POST was pending.
            if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
              this.composerAllowed = false;
            }
          }
        }
      }
    });
  }

  private isUncertainError(error: unknown): boolean {
    return error instanceof TimeoutError
      || !(error instanceof HttpErrorResponse)
      || error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500;
  }

  private matchesPending(message: InboxMessage, pending: {
    key: string; text: string; replyToMessageId: number | null; knownIds: Set<number>; startedAt: number;
  }): boolean {
    if (message.key !== pending.key || pending.knownIds.has(message.id) || message.text !== pending.text
      || !this.currentUsername || message.sender.toLowerCase() !== this.currentUsername.toLowerCase()) return false;
    const sentAt = Date.parse(message.createdAt);
    return Number.isFinite(sentAt) && sentAt >= pending.startedAt - 60_000
      && (message.replyToMessageId ?? null) === pending.replyToMessageId;
  }

  /** Persist in-flight and ambiguous sends, excluding proven server commits. */
  private persistPendingSends(): void {
    if (!this.currentUsername || !this.isReceiptSessionCurrent()
        || !this.receiptSessionToken) return;
    const pending = new Map<string, RecoverableSend>(this.pendingByConversation);
    for (const [key, value] of this.inFlightByConversation) {
      if (!this.confirmedWhileSending.has(key)) pending.set(key, value);
    }
    savePendingSends(this.currentUsername, this.receiptSessionToken, pending.values());
  }

  private confirmFromHistoryIfPresent(key: string, messages: InboxMessage[]): void {
    if (this.receiptSessionToken && !this.isReceiptSessionCurrent()) return;
    const pending = this.pendingByConversation.get(key);
    if (pending && messages.some(message => this.matchesPending(message, pending))) {
      this.pendingByConversation.delete(key);
      // A socket/history confirmation releases this exact verification early;
      // its old HTTP callback/finalizer must not affect any later send.
      if (this.verifyingPendingByConversation.get(key) === pending) {
        this.verifyingPendingByConversation.delete(key);
        this.verifyingKeys.delete(key);
      }
      this.persistPendingSends();
      // Read-only verification can complete after the user returned and
      // edited the same conversation. Never erase newer text or a new quote.
      const currentDraft = this.selectedKey === key ? this.draft : this.drafts.get(key);
      const currentReply = this.selectedKey === key
        ? this.replyingTo?.id ?? null : this.replyDrafts.get(key)?.id ?? null;
      const sameDraft = currentDraft !== undefined && (
        pending.draftAtSend !== undefined
          ? currentDraft === pending.draftAtSend
          : currentDraft.trim() === pending.text);
      const sameReply = currentReply === pending.replyToMessageId;
      // A newly chosen reply target makes this a different composition even
      // when the visible text happens to be identical.
      const unchangedComposition = sameDraft && sameReply;
      if (unchangedComposition) {
        this.drafts.delete(key);
        this.replyDrafts.delete(key);
      }
      this.sendErrorsByConversation.delete(key);
      if (this.selectedKey === key) {
        // The server has proved delivery. Do not keep the composer blocked by
        // an older read-only verification request still awaiting its response.
        this.deliveryUncertain = false;
        this.deliveryChecking = false;
        if (unchangedComposition) {
          this.setSelectedAttachment(null);
          this.selectedGif = null;
          this.clearVoicePreview();
          this.draft = '';
        }
        if (unchangedComposition) this.replyingTo = null;
        this.composerError = '';
      }
    }
  }

  /** Read-only reconciliation for uncertain sends on reconnect or foreground. */
  private reconcilePendingDeliveries(
    force: boolean,
    skipKey: string | null = null,
    failedKinds: ReadonlySet<InboxKind> = new Set<InboxKind>()
  ): void {
    if (!this.pendingByConversation.size || !this.isReceiptSessionCurrent()) return;
    const now = Date.now();
    // Focus/visibility events can fire in bursts. Reconnect itself bypasses
    // the interval; per-thread in-flight requests cannot overlap.
    if (!force && now - this.lastPendingRecheckAt < 15_000) return;
    this.lastPendingRecheckAt = now;
    for (const [key, pending] of this.pendingByConversation) {
      if (key === skipKey || this.verifyingKeys.has(key)) continue;
      const conversation = this.conversations.find(item => item.key === key);
      if (!conversation || failedKinds.has(conversation.kind)) continue;
      this.checkPendingDelivery(conversation, pending);
    }
  }

  private checkPendingDelivery(
    conversation: InboxConversation,
    pending: { key: string; text: string; replyToMessageId: number | null;
      knownIds: Set<number>; startedAt: number }
  ): void {
    const key = conversation.key;
    // A reconnect/foreground check can be queued just before the user
    // explicitly resolves the uncertainty, changes account, or loses chat
    // membership. Never start a stale history request or lock the composer.
    if (this.pendingByConversation.get(key) !== pending
        || !this.conversations.some(item => item.key === key)
        || (this.receiptSessionToken && !this.isReceiptSessionCurrent())
        || this.verifyingKeys.has(key)) return;
    if (this.selectedKey === key && this.messages.some(item => this.matchesPending(item, pending))) {
      this.confirmFromHistoryIfPresent(key, this.messages);
      return;
    }
    this.verifyingKeys.add(key);
    this.verifyingPendingByConversation.set(key, pending);
    if (this.selectedKey === key) this.deliveryChecking = true;
    this.recentHistory(conversation).pipe(timeout(10000), finalize(() => {
      if (this.verifyingPendingByConversation.get(key) !== pending) return;
      this.verifyingPendingByConversation.delete(key);
      this.verifyingKeys.delete(key);
      if (this.selectedKey === key
          && (!this.receiptSessionToken || this.isReceiptSessionCurrent()))
        this.deliveryChecking = false;
    })).subscribe({
      next: entries => {
        // An account change, revoked conversation, cancelled retry, or
        // newer confirmation makes this old GET irrelevant.
        if ((this.receiptSessionToken && !this.isReceiptSessionCurrent())
            || !this.conversations.some(item => item.key === key)
            || this.pendingByConversation.get(key) !== pending) return;
        const delivered = entries.find(item => this.matchesPending(item, pending));
        if (delivered) {
          this.acceptRealtime(key, delivered);
          if (key === this.selectedKey && !this.historicalPreview) {
            this.messages = mergeInboxMessages([...this.messages, delivered]);
            this.updatePreviewFromHistory(key, this.messages);
            this.scrollRequested = true;
          }
          this.confirmFromHistoryIfPresent(key, [delivered]);
        } else if (key === this.selectedKey) {
          // A limited history window is NOT proof the original POST failed.
          this.composerError = t('chat.sendUnconfirmed');
        }
      },
      error: () => {
        // A failed GET is never interpreted as evidence to send again.
        if (key === this.selectedKey && this.isReceiptSessionCurrent()
            && this.pendingByConversation.get(key) === pending) {
          this.composerError = t('chat.verifyUnavailable');
        }
      }
    });
  }

  verifyDelivery(): void {
    const conversation = this.selected;
    const pending = conversation && this.pendingByConversation.get(conversation.key);
    if (!conversation || !pending || !this.deliveryUncertain
        || this.verifyingKeys.has(conversation.key)) return;
    this.checkPendingDelivery(conversation, pending);
  }

  resumeAfterUncertainSend(): void {
    if (this.sendingKeys.has(this.selectedKey || '')
        || this.verifyingKeys.has(this.selectedKey || '')
        || !this.selectedKey || !this.deliveryUncertain) return;
    this.pendingByConversation.delete(this.selectedKey);
    this.persistPendingSends();
    this.deliveryUncertain = false;
    this.composerError = t('chat.sendRetryWarning');
    // The draft remains intact. Any further POST requires a deliberate action.
  }

  /** Read markers live on the server, not in localStorage or notification badges. */
  refreshSummaries(inboxVersion = this.inboxVersion): void {
    if (!this.serverSummariesAvailable || this.conversations.length === 0) return;
    const requestVersion = ++this.summaryVersion;
    const batches = [];
    for (let offset = 0; offset < this.conversations.length; offset += 150) {
      const chunk = this.conversations.slice(offset, offset + 150);
      batches.push(this.inboxApi.summaries(chunk.map(item => ({
        kind: item.kind as InboxApiKind, id: String(item.id)
      }))).pipe(timeout(15_000)));
    }
    forkJoin(batches).subscribe({
      next: batchesResult => {
        if (inboxVersion !== this.inboxVersion || requestVersion !== this.summaryVersion) return;
        const summaries = new Map<string, InboxSummary>();
        for (const batch of batchesResult) {
          for (const snapshot of batch) summaries.set(inboxKey(snapshot.kind, snapshot.id), snapshot);
        }
        this.conversations = orderInbox(this.conversations.map(item => {
          const snapshot = summaries.get(item.key);
          if (!snapshot) return item;
          // Do not regress after a newer WebSocket message reached this tab
          // while the HTTP snapshot was still in transit.
          const socketNewer = !!item.latestAt && (!snapshot.latestAt
            || Date.parse(item.latestAt) > Date.parse(snapshot.latestAt));
          if (socketNewer) {
            return { ...item, unreadCount: Math.max(item.unreadCount ?? 0, snapshot.unreadCount) };
          }
          return { ...item,
            latestText: snapshot.latestText ?? undefined,
            latestAt: snapshot.latestAt ?? undefined,
            latestMessageId: snapshot.latestMessageId,
            unreadCount: snapshot.unreadCount,
            newThisVisit: 0
          };
        }));
      },
      error: () => {
        if (requestVersion !== this.summaryVersion) return;
        // The earlier frontend still works with its local, visit-scoped
        // counters if this new endpoint is temporarily unavailable.
        this.serverSummariesAvailable = false;
      }
    });
  }

  private isLatestMessageVisible(messageId: number): boolean {
    const log = this.previewLog?.nativeElement;
    const lastBubble = log?.querySelector<HTMLElement>('[data-message-id="' + messageId + '"]');
    if (!log || !lastBubble) return false; // Data received but not yet rendered.
    const container = log.getBoundingClientRect();
    const bubble = lastBubble.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    // A scroll container below the page fold, or a bubble outside the
    // scrolled log, must not mark an unread conversation as viewed.
    return container.width > 0 && container.height > 0
      && bubble.width > 0 && bubble.height > 0
      && container.top < viewportHeight && container.bottom > 0
      && bubble.top < Math.min(container.bottom, viewportHeight)
      && bubble.bottom > Math.max(container.top, 0);
  }

  private markRenderedRead(key: string): void {
    // A background/unfocused browser must not make a message look read.
    if (!this.isPageActive() || key !== this.selectedKey || this.historicalPreview
        || this.previewLoading || this.previewError || this.messages.length === 0) return;
    if (!this.isNearPreviewBottom()) return;
    const lastSeen = Math.max(...this.messages.map(message => message.id));
    if (!Number.isSafeInteger(lastSeen) || lastSeen <= 0
        || !this.isLatestMessageVisible(lastSeen)) return;
    // Without server summaries there is no authoritative cursor, so do not
    // clear the unread badge on an unconfirmed read.
    if (!this.serverSummariesAvailable) return;
    const conversation = this.selected;
    if (!conversation) return;
    const readVersion = ++this.readVersion;
    this.inboxApi.markRead({ kind: conversation.kind, id: String(conversation.id) }, lastSeen)
      .pipe(timeout(10_000)).subscribe({
        next: snapshot => {
          this.activeChat?.read$.next();
          if (readVersion !== this.readVersion || this.selectedKey !== key) return;
          ++this.summaryVersion; // invalidate snapshots taken before this read acknowledgement
          this.conversations = this.conversations.map(item => item.key === key
            ? { ...item, unreadCount: snapshot.unreadCount, newThisVisit: 0 }
            : item);
        },
        error: () => {
          // Never pretend that a failed read receipt has synchronized.
          // A later refresh can reconcile it with the server.
        }
      });
  }

  /**
   * For private chats only, a read check is shown solely after the recipient's
   * authorized persisted cursor includes the message's positive server ID.
   */
  private isAttachmentIdentityCurrent(): boolean {
    // The mounted app decodes currentUsername at initialization. A removed or
    // replaced token cannot unlock media in the original authenticated inbox.
    if (!this.currentUsername) return false;
    if (this.receiptSessionToken === null || this.isReceiptSessionCurrent()) return true;
    try {
      const current = localStorage.getItem('t');
      if (!current || !this.receiptSessionToken) return false;
      const original = this.jwt.decodeToken(this.receiptSessionToken);
      const renewed = this.jwt.decodeToken(current);
      const username = this.currentUsername.toLowerCase();
      return original?.sub?.toLowerCase() === username
        && renewed?.sub?.toLowerCase() === username
        && typeof renewed.exp === 'number' && renewed.exp * 1000 > Date.now();
    } catch { return false; }
  }

  private isReceiptSessionCurrent(): boolean {
    // Different logins in tabs on the same origin share localStorage. Fail
    // closed until Angular creates a new inbox for the active account.
    try {
      return !!this.receiptSessionToken && localStorage.getItem('t') === this.receiptSessionToken;
    } catch { return false; }
  }

  isDirectMessageRead(message: InboxMessage): boolean {
    return this.isReceiptSessionCurrent() && this.selected?.kind === 'direct'
      && message.key === this.selectedKey && this.isMine(message)
      && Number.isSafeInteger(message.id) && message.id > 0
      && this.peerReadCursor !== null && this.peerReadCursor >= message.id;
  }

  /**
   * A different browser of THIS identity read a conversation. Never set
   * unread=0 from an event alone: a newer message might have arrived while
   * the read transaction committed. Fetch the authoritative count for just
   * that one conversation; ordinary 45-second summaries recover socket loss.
   */
  private refreshOwnPersistedRead(
    read: { kind: InboxKind; conversationId: string; lastReadMessageId: number } | null
  ): void {
    if (!this.isReceiptSessionCurrent() || !read
        || !['direct', 'community', 'session'].includes(read.kind)
        || typeof read.conversationId !== 'string'
        || read.conversationId.length === 0 || read.conversationId.length > 128
        || !Number.isSafeInteger(read.lastReadMessageId) || read.lastReadMessageId <= 0
        || !this.serverSummariesAvailable || this.loading) return;
    const key = inboxKey(read.kind, read.conversationId);
    const conversation = this.conversations.find(item => item.key === key);
    if (!conversation) return; // No forged or stale membership may be added.
    const version = (this.ownReadSyncVersions.get(key) ?? 0) + 1;
    this.ownReadSyncVersions.set(key, version);
    const inboxVersion = this.inboxVersion;
    ++this.summaryVersion; // Discard a global snapshot sampled before this commit.
    this.inboxApi.summaries([{ kind: conversation.kind, id: String(conversation.id) }])
      .pipe(timeout(10_000)).subscribe({
        next: values => {
          if (!this.isReceiptSessionCurrent() || inboxVersion !== this.inboxVersion
              || this.ownReadSyncVersions.get(key) !== version) return;
          const snapshot = values.find(item => inboxKey(item.kind, item.id) === key);
          if (!snapshot) return;
          this.conversations = orderInbox(this.conversations.map(item => {
            if (item.key !== key) return item;
            // A newer socket message arriving during the HTTP GET wins over
            // this snapshot; the periodic refresh will reconcile any gap.
            const newer = !!item.latestAt && (!snapshot.latestAt
              || Date.parse(item.latestAt) > Date.parse(snapshot.latestAt));
            if (newer || (item.latestMessageId !== undefined
              && item.latestMessageId !== null
              && (snapshot.latestMessageId === null
                || item.latestMessageId > snapshot.latestMessageId))) return item;
            return { ...item,
              latestText: snapshot.latestText ?? undefined,
              latestAt: snapshot.latestAt ?? undefined,
              latestMessageId: snapshot.latestMessageId,
              unreadCount: snapshot.unreadCount, newThisVisit: 0
            };
          }));
        },
        error: () => {
          // A transient GET failure must never clear unread badges locally.
        }
      });
  }

  private acceptPersistedPeerReadReceipt(
    receipt: { peerUsername: string; lastReadMessageId: number } | null
  ): void {
    const selected = this.selected;
    if (!this.isReceiptSessionCurrent() || !selected || selected.kind !== 'direct'
        || !receipt || typeof receipt.peerUsername !== 'string'
        || receipt.peerUsername.toLowerCase() !== String(selected.id).toLowerCase()
        || !Number.isSafeInteger(receipt.lastReadMessageId)
        || receipt.lastReadMessageId <= 0) return;
    // A server-sent receipt is not delivery, presence, or a local read guess:
    // it follows a committed durable cursor. Never decrease the known state.
    this.peerReadCursor = Math.max(this.peerReadCursor ?? 0, receipt.lastReadMessageId);
  }

  private refreshPeerReadReceipt(force = false): void {
    if (!this.isReceiptSessionCurrent()) {
      // A different account may have replaced the shared browser token.
      ++this.peerReceiptVersion;
      this.peerReadCursor = null;
      this.peerReceiptCheckedAt = 0;
      return;
    }
    const conversation = this.selected;
    if (!conversation || conversation.kind !== 'direct' || !this.isPageActive()) return;
    // One scoped lightweight GET at most every 15 seconds for the active peer.
    // Never request a receipt for every message or for community/session chats.
    if (!force && Date.now() - this.peerReceiptCheckedAt < 15_000) return;
    this.peerReceiptCheckedAt = Date.now();
    const version = ++this.peerReceiptVersion;
    const key = conversation.key;
    this.inboxApi.directReadReceipt(String(conversation.id)).pipe(timeout(10_000))
      .subscribe({
        next: receipt => {
          if (version !== this.peerReceiptVersion || this.selectedKey !== key
              || !this.isReceiptSessionCurrent()) return;
          if (receipt?.peerUsername?.toLowerCase() !== String(conversation.id).toLowerCase()
              || !Number.isSafeInteger(receipt.lastReadMessageId)
              || receipt.lastReadMessageId < 0) return;
          // Network responses can complete out of order. A read cursor is monotonic.
          this.peerReadCursor = Math.max(this.peerReadCursor ?? 0, receipt.lastReadMessageId);
        },
        error: () => {
          // Unknown remains unknown; no fake read/delivery receipt on HTTP error.
        }
      });
  }

  isMine(message: InboxMessage): boolean {
    return !!this.currentUsername
      && message.sender.toLowerCase() === this.currentUsername.toLowerCase();
  }

  kindLabel(kind: InboxKind): string {
    return kind === 'direct' ? 'inbox.private' : kind === 'community' ? 'inbox.community'
      : kind === 'team' ? 'inbox.team' : kind === 'private' ? 'Grupos' : 'inbox.session';
  }

  /** Compact inbox timestamp; keep full date/time in the title attribute. */
  formatInboxListTime(value: string): string {
    const millis = Date.parse(value || '');
    if (!Number.isFinite(millis)) return '';
    const date = new Date(millis);
    const now = new Date();
    const locale = appLocale();
    const day = (dateValue: Date): number =>
      new Date(dateValue.getFullYear(), dateValue.getMonth(), dateValue.getDate()).getTime();
    const difference = (day(now) - day(date)) / 86400000;
    if (difference === 0) {
      return new Intl.DateTimeFormat(locale, {hour:'2-digit',minute:'2-digit'}).format(date);
    }
    if (difference === 1) return locale === 'en-GB' ? 'Yesterday' : locale === 'es-ES' ? 'Ayer' : 'Ontem';
    if (difference > 1 && difference < 7) {
      return new Intl.DateTimeFormat(locale, {weekday:'short'}).format(date);
    }
    return new Intl.DateTimeFormat(locale, {day:'2-digit',month:'2-digit'}).format(date);
  }

  /** «sáb., 20/12 · 21:00» for a game chat, from the kickoff the sessions list supplied. */
  gameWhen(conversation: InboxConversation): string {
    const kickoff = this.sessionKickoffs.get(Number(conversation.id));
    if (!Number.isFinite(kickoff)) return '';
    const date = new Date(kickoff as number);
    const day = new Intl.DateTimeFormat(appLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' }).format(date);
    const time = new Intl.DateTimeFormat(appLocale(), { hour: '2-digit', minute: '2-digit' }).format(date);
    return day + ' · ' + time;
  }

  openGameDetails(sessionId: number): void {
    if (!Number.isFinite(sessionId) || sessionId <= 0) return;
    this.profileRouter.navigate(['/menu/events', sessionId]);
  }

  formatDate(value: string): string {
    const millis = Date.parse(value || '');
    return Number.isFinite(millis)
      ? new Intl.DateTimeFormat(appLocale(), { dateStyle: 'short', timeStyle: 'short' }).format(new Date(millis))
      : '';
  }
}
