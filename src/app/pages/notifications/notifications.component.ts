import { inject, Injector, ChangeDetectorRef } from '@angular/core';
import { MessageAlertService } from '../../services/message-alert.service';
import { HttpErrorResponse } from '@angular/common/http';
import { appTranslate as t, appLocale, currentAppLanguage } from '../../i18n/i18n.service';
import { localizeServerText, genericNotificationText } from '../../shared/server-text-i18n';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { auditTime, Subscription } from 'rxjs';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, map, Observable, retry, timeout } from 'rxjs';

import { AppNotification } from '../model/app-notification';
import { buildSections, notificationKind, shortTime, NotificationRow, NotificationKind } from '../../shared/notification-center';
import { chatMediaPreviewKey } from '../../shared/chat-media-preview';
import { JoinSessionResponse, PendingSessionInvite, SessionService } from '../../services/session.service';
import { NotificationApiService, NotificationPreferences } from '../../services/notification-api.service';
import { AuthenticationService } from '../../services/authethication.service';
import { ProfilePrivacyService } from '../../services/profile-privacy.service';
import { SocialGraphService } from '../../services/social-graph.service';


/** A new message in a chat (not a message request): shown in «Mensagens», not in Notificações. */
export function isPlainChatMessage(n: { type?: string | null; subject?: string | null }): boolean {
  return n?.type === 'CHAT_MESSAGE' && n.subject !== 'Pedido de mensagem';
}

@Component({
  selector: 'app-notifications',
  templateUrl: './notifications.component.html',
  styleUrls: ['./notifications.component.css', './notifications-v3-finish.css'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class NotificationsComponent implements OnInit, OnDestroy {
  private readonly dateTimeFormatter = new Intl.DateTimeFormat(appLocale(), {
    dateStyle: 'short',
    timeStyle: 'short'
  });

  notifications: AppNotification[] = [];
  pendingInvites: PendingSessionInvite[] = [];
  unreadCount = 0;
  selected?: AppNotification;

  // Optional alerts only. Security-critical profile changes are always sent,
  // while routine profile updates no longer generate inbox notifications.
  readonly preferenceTypes = [
    'COMMUNITY_INVITE', 'COMMUNITY_JOIN_REQUEST', 'COMMUNITY_JOIN_ACCEPTED',
    'COMMUNITY_JOIN_REJECTED', 'SESSION_INVITE', 'AVAILABILITY_REQUEST', 'AVAILABILITY_REMINDER', 'WAITLIST_PROMOTED', 'SESSION_PLAYER_LEFT',
    'SESSION_REMOVED', 'SESSION_CANCELLED', 'SESSION_MEETING_POINT_UPDATED',
    'SESSION_POST_GAME_REVIEW', 'SESSION_REMINDER',
    'TOURNAMENT_RESULT', 'TOURNAMENT_LEADER', 'PAYMENT_REMINDER', 'PAYMENTS_COMPLETE', 'NEARBY_SESSION', 'SESSION_SPOT_OPEN', 'SESSION_TEAMS_READY', 'COMMUNITY_SESSION_CREATED',
    'ATTENDANCE_DISPUTE_ACCEPTED', 'ATTENDANCE_DISPUTE_REJECTED',
    'TEAM_MEMBER_INVITE', 'TEAM_ADMIN_TRANSFER', 'TEAM_ADMIN_ASSIGNED',
    'CHAT_MESSAGE', 'CHAT_MENTION', 'VENUE_EDIT_DECISION', 'SOCIAL_POST_LIKED',
    'SOCIAL_POST_COMMENTED', 'SOCIAL_NEW_FOLLOWER', 'FRIEND_REQUEST', 'CALL_INCOMING', 'CALL_MISSED', 'LIVE_STARTED', 'VENUE_BOOKING', 'OTHER'
  ] as const;
  preferencesOpen = false;
  /** Browser notification permission; only asked for when the person taps "Ativar avisos". */
  browserAlertsState: 'unsupported' | 'default' | 'granted' | 'denied' =
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;

  enableBrowserAlerts(): void {
    if (typeof Notification === 'undefined') return;
    try {
      void Notification.requestPermission().then(state => {
        this.browserAlertsState = state;
        if (state === 'granted') void import('../../services/web-push.service').then(({WebPushService}) => this.injector?.get(WebPushService).sync(true)).catch(() => undefined);
      });
    } catch { /* old browsers: leave as is */ }
  }
  preferencesLoading = false;
  preferencesRefreshFailed = false;
  preferencesSaving = false;
  preferencesError = '';
  preferencesSuccess = '';
  preferences?: NotificationPreferences;

  loading = false;
  actionLoadingId: number | null = null;
  accountBlockConfirming = false;
  clearAllConfirming = false;
  clearAllLoading = false;

  errorMessage = '';
  actionError = '';
  actionSuccess = '';

  private readonly cdr: ChangeDetectorRef | null = (() => {
    try { return inject(ChangeDetectorRef); } catch { return null; }
  })();
  private readonly injector: Injector | null = (() => {
    try { return inject(Injector); } catch { return null; }
  })();
  readonly messageAlert: MessageAlertService | null = (() => {
    try { return inject(MessageAlertService); } catch { return null; }
  })();
  desktopState: string = this.messageAlert?.desktopPermission ?? 'unsupported';
  /** Alerts with the site closed (Web Push): working, blocked by the browser (Brave), or not set up. */
  pushStatus: 'active' | 'browser-blocked' | 'off' = 'off';

  private refreshPushStatus(force = false): void {
    if (!this.injector || this.desktopState !== 'granted') return;
    void import('../../services/web-push.service').then(async ({WebPushService}) => {
      const push = this.injector!.get(WebPushService);
      await push.sync(force);
      this.pushStatus = await push.status();
      this.cdr?.markForCheck();
    }).catch(() => undefined);
  }

  async enableDesktopAlerts(): Promise<void> {
    if (!this.messageAlert) return;
    this.desktopState = await this.messageAlert.enableDesktop();
    if (this.desktopState === 'granted') {
      this.messageAlert.playSound();
      this.refreshPushStatus(true);
    }
  }

  toggleMessageSound(): void {
    if (!this.messageAlert) return;
    this.messageAlert.soundEnabled = !this.messageAlert.soundEnabled;
    if (this.messageAlert.soundEnabled) this.messageAlert.playSound();
  }

  constructor(
    private notificationService: NotificationApiService,
    private sessionService: SessionService,
    private authenticationService: AuthenticationService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  /** New notifications appear on their own (no refresh needed). */
  private readonly realtime = (() => { try { return inject(DirectChatRealtimeService); } catch { return null; } })();
  private realtimeSub?: Subscription;

  ngOnInit(): void {
    this.refreshPushStatus();
    this.load();
    this.realtimeSub = this.realtime?.notificationsChanged$?.pipe(auditTime(400)).subscribe(() => this.load());
  }

  ngOnDestroy(): void {
    this.realtimeSub?.unsubscribe();
  }

  openPreferences(): void {
    this.preferencesOpen = !this.preferencesOpen;
    // Always re-fetch on open: settings may have changed on another device.
    if (this.preferencesOpen) this.loadPreferences();
  }

  loadPreferences(): void {
    // Never replace local settings with a stale GET while a PUT is in flight.
    if (this.preferencesLoading || this.preferencesSaving) return;
    this.preferencesLoading = true;
    this.preferencesRefreshFailed = false;
    this.preferencesError = '';
    this.notificationService.preferences().pipe(
      timeout(10_000), finalize(() => this.preferencesLoading = false)
    ).subscribe({
      next: settings => this.preferences = settings,
      error: () => {
        this.preferencesRefreshFailed = true;
        this.preferencesError = t('notifications.preferences.loadError');
      }
    });
  }

  preferenceEnabled(type: string, channel: 'inApp' | 'email'): boolean {
    const list = channel === 'inApp' ? this.preferences?.disabledInAppTypes
      : this.preferences?.disabledEmailTypes;
    return !list?.includes(type);
  }

  changeGlobal(channel: 'inApp' | 'email', enabled: boolean): void {
    if (!this.preferences || this.preferencesLoading || this.preferencesSaving || this.preferencesRefreshFailed) return;
    const next = { ...this.preferences,
      [channel === 'inApp' ? 'inAppEnabled' : 'emailEnabled']: enabled };
    this.savePreferences(next);
  }

  changeType(type: string, channel: 'inApp' | 'email', enabled: boolean): void {
    if (!this.preferences || this.preferencesLoading || this.preferencesSaving || this.preferencesRefreshFailed) return;
    const key = channel === 'inApp' ? 'disabledInAppTypes' : 'disabledEmailTypes';
    const disabled = new Set(this.preferences[key]);
    if (enabled) disabled.delete(type); else disabled.add(type);
    this.savePreferences({ ...this.preferences, [key]: [...disabled] });
  }

  private savePreferences(next: NotificationPreferences): void {
    if (!this.preferences || this.preferencesSaving) return;
    this.preferencesSaving = true;
    this.preferencesError = '';
    this.preferencesSuccess = '';
    this.notificationService.updatePreferences(next).pipe(
      timeout(10_000), finalize(() => this.preferencesSaving = false)
    ).subscribe({
      next: settings => {
        this.preferences = settings;
        this.preferencesSuccess = t('notifications.preferences.saved');
        // Backend decides visibility and unread counts, including old alerts.
        this.notificationService.mine().pipe(timeout(10_000)).subscribe({
          next: items => {
            this.notifications = items.filter(item => !isPlainChatMessage(item)).sort(
              (a, b) => this.timestamp(b.createdAt) - this.timestamp(a.createdAt)
            );
            if (this.selected && !this.notifications.some(item => item.id === this.selected?.id)) {
              this.selected = undefined;
            }
            this.updateUnreadCount();
          },
          error: () => this.load()
        });
      },
      error: () => this.preferencesError = t('notifications.preferences.saveError')
    });
  }

  load(): void {
    this.loading = true;
    this.errorMessage = '';

    this.sessionService.pendingInvites().pipe(timeout(10_000)).subscribe({
      next: invites => this.pendingInvites = invites,
      error: () => this.pendingInvites = []
    });

    this.notificationService.mine()
      .pipe(
        timeout(10_000),
        retry({ count: 1 }),
        finalize(() => this.loading = false)
      )
      .subscribe({
        next: notifications => {
          // New chat messages live in «Mensagens» (with their own badge); requests to message you stay here.
          this.notifications = notifications.filter(item => !isPlainChatMessage(item)).sort(
            (a, b) => this.timestamp(b.createdAt) - this.timestamp(a.createdAt)
          );
          this.updateUnreadCount();

          const routeId = Number(this.route.snapshot.paramMap.get('id'));
          if (Number.isFinite(routeId) && routeId > 0) {
            const notification = this.notifications.find(item => item.id === routeId);
            if (notification) {
              this.openNotification(notification, false);
            }
          }
        },
        error: () => {
          this.notifications = [];
          // A failure to load optional alert history must not hide a valid,
          // authenticated session invitation already returned by its own API.
          this.updateUnreadCount();
          this.errorMessage = t('feedback.notifications.loadError');
        }
      });
  }

  unreadOnly = false;
  menuOpen = false;
  markingAll = false;
  private readonly iconPaths: Record<NotificationKind, string> = {
    chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    invite: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
    session: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4l3 3-1 4h-4l-1-4z',
    payment: 'M2 6h20v12H2zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    social: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z',
    tournament: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3',
    community: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.9',
    venue: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    other: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  };

  /** Today / Yesterday / Earlier, newest first, related alerts in one row. */
  sections(): { id: string; rows: NotificationRow<AppNotification>[] }[] {
    return buildSections(this.unreadOnly ? this.notifications.filter(n => !n.read) : this.notifications);
  }
  kindOf(n: AppNotification): NotificationKind { return notificationKind(n.type); }
  iconPath(n: AppNotification): string { return this.iconPaths[notificationKind(n.type)]; }
  rowUnread(row: NotificationRow<AppNotification>): boolean { return row.items.some(n => !n.read); }
  rowTime(n: AppNotification): string {
    return shortTime(n.createdAt, (k, p) => t(k, p as Record<string, string | number>), appLocale());
  }
  rowTitle(row: NotificationRow<AppNotification>): string {
    const subject = this.notificationSubject(row.lead);
    if (row.items.length < 2) return subject;
    return notificationKind(row.lead.type) === 'chat'
      ? t('{{n}} mensagens · {{who}}', { n: row.items.length, who: subject })
      : t('{{who}} e mais {{n}}', { who: subject, n: row.items.length - 1 });
  }
  openRow(row: NotificationRow<AppNotification>): void {
    this.openNotification(row.lead);
    for (const n of row.items) if (n !== row.lead && !n.read) this.markOneRead(n);
  }
  deleteRow(row: NotificationRow<AppNotification>): void {
    for (const n of row.items) this.notificationService.delete(n.id).pipe(timeout(10_000)).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(item => item.id !== n.id);
        if (this.selected?.id === n.id) this.selected = undefined;
        this.updateUnreadCount();
      },
      error: () => { this.actionError = t('Não foi possível confirmar a eliminação. Atualiza antes de repetir.'); }
    });
  }
  markAllRead(): void {
    if (this.markingAll) return;
    const unread = this.notifications.filter(n => !n.read);
    if (!unread.length) return;
    this.markingAll = true;
    let left = unread.length;
    for (const n of unread) this.markOneRead(n, () => { if (--left === 0) this.markingAll = false; });
  }
  private markOneRead(n: AppNotification, done?: () => void): void {
    n.read = true;
    this.updateUnreadCount();
    this.notificationService.markRead(n.id).pipe(timeout(10_000)).subscribe({
      next: () => done?.(),
      error: () => { n.read = false; this.updateUnreadCount(); done?.(); }
    });
  }

  openNotification(notification: AppNotification, navigate = true): void {
    this.selected = notification;
    this.loadFollowBack(notification);
    this.actionError = '';
    this.actionSuccess = '';
    this.accountBlockConfirming = false;

    if (navigate) {
      this.router.navigate(['/menu/notifications', notification.id]);
    }

    if (!notification.read) {
      notification.read = true;
      this.updateUnreadCount();
      this.notificationService.markRead(notification.id)
        .pipe(timeout(10_000))
        .subscribe({
          error: () => {
            notification.read = false;
            this.updateUnreadCount();
          }
        });
    }
  }

  closeNotification(): void {
    this.selected = undefined;
    this.accountBlockConfirming = false;
    this.router.navigate(['/menu/notifications']);
  }

  requestClearAll(): void {
    this.clearAllConfirming = true;
    this.actionError = '';
    this.actionSuccess = '';
  }

  cancelClearAll(): void {
    this.clearAllConfirming = false;
  }

  clearAllNotifications(): void {
    if (this.clearAllLoading || this.notifications.length === 0) {
      return;
    }

    this.clearAllLoading = true;
    this.actionError = '';
    this.actionSuccess = '';

    this.notificationService.deleteAll()
      .pipe(
        timeout(10_000),
        finalize(() => this.clearAllLoading = false)
      )
      .subscribe({
        next: () => {
          this.notifications = [];
          this.updateUnreadCount();
          this.selected = undefined;
          this.clearAllConfirming = false;
          this.accountBlockConfirming = false;
          this.actionSuccess = t('feedback.notifications.cleared');
          this.router.navigate(['/menu/notifications']);
        },
        error: error => {
          this.actionError = this.errorFrom(
            error,
            t('feedback.notifications.clearAllError')
          );
        }
      });
  }


  pendingInviteFor(notification: AppNotification): PendingSessionInvite | undefined {
    if (notification.type !== 'SESSION_INVITE' || notification.sessionId === null) {
      return undefined;
    }
    return this.pendingInvites.find(invite =>
      invite.sessionId === notification.sessionId &&
      invite.inviterUsername.toLowerCase() === notification.relatedUsername?.toLowerCase() &&
      // Don't present a newer pending invitation as an action on an old notification.
      Math.abs(Date.parse(invite.createdAt) - Date.parse(notification.createdAt)) < 60_000
    );
  }

  /** Work both from a notification detail and from the independent invite inbox.
   *  An invitation remains accessible when optional notification alerts are off. */
  respondToInvite(notification: AppNotification, accept: boolean): void {
    const invite = this.pendingInviteFor(notification);
    if (invite) this.decideInvite(invite, accept, notification.id);
  }

  respondToPendingInvite(invite: PendingSessionInvite, accept: boolean): void {
    if (!this.pendingInvites.some(item => item.id === invite.id)) return;
    this.decideInvite(invite, accept, -invite.id);
  }

  pendingInviteRemaining(invite: PendingSessionInvite): number | null {
    if (typeof invite.maxParticipants !== 'number' || invite.maxParticipants <= 0 ||
        typeof invite.participantCount !== 'number' || invite.participantCount < 0) {
      return null;
    }
    return Math.max(0, invite.maxParticipants - invite.participantCount);
  }

  private decideInvite(invite: PendingSessionInvite, accept: boolean, loadingId: number): void {
    if (this.actionLoadingId !== null) return;
    this.actionLoadingId = loadingId;
    this.actionError = '';
    this.actionSuccess = '';
    const operation: Observable<JoinSessionResponse | null> = accept
      ? this.sessionService.acceptInvite(invite.sessionId, invite.id)
      : this.sessionService.declineInvite(invite.sessionId, invite.id).pipe(map(() => null));
    operation.pipe(timeout(10_000), finalize(() => this.actionLoadingId = null)).subscribe({
      next: result => {
        this.pendingInvites = this.pendingInvites.filter(item => item.id !== invite.id);
        this.actionSuccess = accept
          ? ((result && 'state' in result && result.state === 'WAITLISTED')
              ? t('inviteCenter.waitlisted') : t('inviteCenter.joined'))
          : t('inviteCenter.declined');
      },
      error: (error: HttpErrorResponse) => {
        this.actionError = this.errorFrom(error, t('inviteCenter.error'));
        if (error.status === 404 || error.status === 409) {
          this.sessionService.pendingInvites().pipe(timeout(10_000))
            .subscribe({ next: invites => this.pendingInvites = invites });
        }
      }
    });
  }

  private readonly privacy = (() => { try { return inject(ProfilePrivacyService); } catch { return null; } })();
  private readonly graph = (() => { try { return inject(SocialGraphService); } catch { return null; } })();
  followDecisionBusy = false;
  /** Whether I already follow each new follower (undefined while unknown): drives «Seguir de volta». */
  followBack: Record<string, boolean | undefined> = {};

  /** Accept or decline right on the notice; accepted, it turns into "começou a seguir-te" like the server does. */
  decideFollowRequest(notification: AppNotification, accept: boolean): void {
    const username = notification.relatedUsername?.trim();
    if (!username || !this.privacy || this.followDecisionBusy) return;
    this.followDecisionBusy = true;
    this.actionError = '';
    this.privacy.decideFrom(username, accept).pipe(timeout(15_000), finalize(() => this.followDecisionBusy = false))
      .subscribe({
        next: () => this.followRequestDecided(notification, username, accept),
        error: (error: HttpErrorResponse) => {
          if (error?.status === 404) {
            // Already decided elsewhere (the app or «Convites e pedidos»): show what is true now.
            this.load();
            return;
          }
          this.actionError = t('Não foi possível responder ao pedido. Tenta novamente.');
        }
      });
  }

  private followRequestDecided(notification: AppNotification, username: string, accept: boolean): void {
    if (!accept) {
      this.notifications = this.notifications.filter(item => item.id !== notification.id);
      if (this.selected?.id === notification.id) this.selected = undefined;
      return;
    }
    notification.type = 'SOCIAL_NEW_FOLLOWER';
    notification.subject = t('Novo seguidor');
    notification.message = t('@{{username}} começou a seguir-te.', { username });
    this.loadFollowBack(notification);
  }

  loadFollowBack(notification: AppNotification): void {
    const username = notification.relatedUsername?.trim();
    if (!username || !this.graph || notification.type !== 'SOCIAL_NEW_FOLLOWER') return;
    const key = username.toLowerCase();
    if (key in this.followBack) return;
    this.followBack[key] = undefined;
    this.graph.status(username).pipe(timeout(10_000)).subscribe({
      next: status => this.followBack[key] = Boolean(status.followedByMe || status.requestPending),
      error: () => delete this.followBack[key]
    });
  }

  needsFollowBack(notification: AppNotification): boolean {
    const username = notification.relatedUsername?.trim().toLowerCase();
    return !!username && this.followBack[username] === false;
  }

  followBackNow(notification: AppNotification): void {
    const username = notification.relatedUsername?.trim();
    if (!username || !this.graph || this.followDecisionBusy) return;
    this.followDecisionBusy = true;
    this.graph.follow(username).pipe(timeout(15_000), finalize(() => this.followDecisionBusy = false)).subscribe({
      next: () => this.followBack[username.toLowerCase()] = true,
      error: () => this.actionError = t('Não foi possível seguir de volta. Tenta novamente.')
    });
  }

  openSocialProfile(notification: AppNotification): void {
    const username = notification.relatedUsername?.trim();
    if (!username || !['SOCIAL_POST_LIKED', 'SOCIAL_POST_COMMENTED', 'SOCIAL_NEW_FOLLOWER', 'SOCIAL_FOLLOW_REQUEST']
          .includes(notification.type || '')) return;
    void this.router.navigate(['/menu/profiles', username], { queryParams: { from: 'feed' } });
  }

  /** Someone asked to follow a private profile: the requests are on your own profile. */
  openFollowRequests(): void {
    // One place for invites and follow requests, same as the app.
    void this.router.navigate(['/menu/convites']);
  }

  openSocialFeed(): void {
    void this.router.navigate(['/menu/feed']);
  }

  openSession(notification: AppNotification): void {
    // Old or malformed alerts must not send users to invalid session routes.
    if (!Number.isSafeInteger(notification.sessionId) || (notification.sessionId ?? 0) <= 0) {
      return;
    }

    if (notification.type === 'SESSION_TEAMS_READY') {
      // Straight to the confirmed teams (the page scrolls to them).
      this.router.navigate(['/menu/events', notification.sessionId], { fragment: 'session-confirmed-teams' });
      return;
    }

    if (notification.type === 'PAYMENT_REMINDER') {
      // Straight to the payment section (the page scrolls to it).
      this.router.navigate(['/menu/events', notification.sessionId], { fragment: 'session-payments' });
      return;
    }

    if (notification.type === 'WAITLIST_PROMOTED') {
      // Promotion is already handled by the backend. Show the current membership
      // state rather than inviting the user to join a second time.
      this.router.navigate(['/menu/events', notification.sessionId], {
        queryParams: { membership: '1' }
      });
      return;
    }

    if (notification.type === 'SESSION_MEETING_POINT_UPDATED') {
      // A scoped navigation hint, never a private location in the URL.
      // The session API checks current membership again after navigation.
      this.router.navigate(['/menu/events', notification.sessionId], {
        queryParams: { meetingPoint: '1' }
      });
      return;
    }

    this.router.navigate(['/menu/events', notification.sessionId]);
  }

  openCommunityInvite(notification: AppNotification): void {
    if (notification.type !== 'COMMUNITY_INVITE') {
      return;
    }

    this.router.navigate(['/menu/communities']);
  }

  /** Existing notifications can contain the retired brand; keep the source
   * record unchanged while consistently showing Jynlo in the interface. */
  legacyBrand(text: string | null | undefined): string {
    return (text ?? '').replace(/DESPORTO24/gi, 'Jynlo');
  }

  private teamNotificationName(notification: AppNotification): string | null {
    const prefixes: Record<string, string> = {
      TEAM_MEMBER_INVITE: 'Convite para equipa: ',
      TEAM_ADMIN_TRANSFER: 'Transferência da equipa: ',
      TEAM_ADMIN_ASSIGNED: 'Agora administras a equipa '
    };
    const prefix = prefixes[notification.type || ''];
    return prefix && notification.subject.startsWith(prefix)
      ? notification.subject.slice(prefix.length).trim() || null : null;
  }

  notificationSubject(notification: AppNotification): string {
    const teamName = this.teamNotificationName(notification);
    if (teamName) {
      const subjects: Record<string, string> = {
        TEAM_MEMBER_INVITE: 'notification.team.inviteSubject',
        TEAM_ADMIN_TRANSFER: 'notification.team.transferSubject',
        TEAM_ADMIN_ASSIGNED: 'notification.team.assignedSubject'
      };
      return t(subjects[notification.type!] || '', { team: teamName });
    }
    if (notification.type === 'CHAT_MESSAGE' && notification.relatedUsername?.trim()) {
      return t('notification.chatSubject', { username: notification.relatedUsername.trim() });
    }
    if (notification.type === 'CALL_INCOMING' && notification.relatedUsername?.trim()) {
      return t('Chamada de {{username}}', { username: notification.relatedUsername.trim() });
    }
    if (notification.type === 'CALL_MISSED') return t('Chamada perdida');
    if (notification.type === 'CHAT_MESSAGE' && notification.sessionId && !notification.relatedUsername) {
      return t('Nova mensagem no chat do jogo');
    }
    if (notification.type === 'CHAT_MESSAGE' && notification.communityId && !notification.relatedUsername) {
      const name = (notification.subject || '').replace(/^Novas mensagens em /, '').trim();
      return name ? t('Novas mensagens em {{community}}', { community: name }) : t('Novas mensagens na comunidade');
    }
    if (notification.type === 'SESSION_MEETING_POINT_UPDATED') {
      return t('notification.meetingPointChangedSubject');
    }
    if (notification.type === 'VENUE_EDIT_DECISION') {
      return t(notification.subject.includes('aprovada')
        ? 'notification.venueEditApprovedSubject' : 'notification.venueEditRejectedSubject');
    }
    const joinCommunity = this.joinNotificationCommunityName(notification);
    if (joinCommunity) {
      const subjectKeys: Record<string, string> = {
        COMMUNITY_JOIN_REQUEST: 'notification.communityJoinRequestSubject',
        COMMUNITY_JOIN_ACCEPTED: 'notification.communityJoinAcceptedSubject',
        COMMUNITY_JOIN_REJECTED: 'notification.communityJoinRejectedSubject'
      };
      return t(subjectKeys[notification.type!] || '', { community: joinCommunity });
    }
    const community = this.invitedCommunityName(notification);
    return community
      ? t('notification.communityInviteSubject', { community })
      : this.serverText(notification, 'subject');
  }

  notificationMessage(notification: AppNotification): string {
    const teamName = this.teamNotificationName(notification);
    if (teamName) {
      const messages: Record<string, string> = {
        TEAM_MEMBER_INVITE: 'notification.team.inviteMessage',
        TEAM_ADMIN_TRANSFER: 'notification.team.transferMessage',
        TEAM_ADMIN_ASSIGNED: 'notification.team.assignedMessage'
      };
      return t(messages[notification.type!] || '', { team: teamName });
    }
    // Direct chat stores GIPHY as a typed message; notification cards should
    // show a human-readable summary, including for existing saved alerts.
    // Never render the payload JSON or a third-party URL in the notification.
    const chatMediaKey = chatMediaPreviewKey(notification.message,
      notification.type === 'CHAT_MESSAGE' ? notification.relatedUsername : null);
    if (chatMediaKey) {
      return t(chatMediaKey, { username: notification.relatedUsername?.trim() ?? '' });
    }
    if (notification.type === 'CALL_INCOMING' && notification.relatedUsername?.trim()) {
      return t('{{username}} está a ligar-te.', { username: notification.relatedUsername.trim() });
    }
    if (notification.type === 'CALL_MISSED' && notification.relatedUsername?.trim()) {
      return t('Chamada perdida de {{username}}.', { username: notification.relatedUsername.trim() });
    }
    if (notification.type === 'SESSION_MEETING_POINT_UPDATED') {
      // Never render meeting instructions from the alert itself. Always send
      // players to session details where the API re-checks membership.
      return t('notification.meetingPointChangedMessage');
    }
    if (notification.type === 'VENUE_EDIT_DECISION') {
      const parts = notification.message.match(/^A tua proposta para "(.+)" foi (aprovada|rejeitada)\.(?: Justificação: ([\s\S]*))?$/);
      if (parts) {
        const base = t(parts[2] === 'aprovada'
          ? 'notification.venueEditApprovedMessage' : 'notification.venueEditRejectedMessage',
          { venue: parts[1] });
        return parts[3] ? base + ' ' + t('notification.venueEditReason', { reason: parts[3] }) : base;
      }
    }
    const joinCommunity = this.joinNotificationCommunityName(notification);
    if (joinCommunity) {
      if (notification.type === 'COMMUNITY_JOIN_REQUEST' && notification.relatedUsername) {
        return t('notification.communityJoinRequestMessage', {
          community: joinCommunity, username: notification.relatedUsername
        });
      }
      if (notification.type === 'COMMUNITY_JOIN_ACCEPTED') {
        return t('notification.communityJoinAcceptedMessage', { community: joinCommunity });
      }
      if (notification.type === 'COMMUNITY_JOIN_REJECTED') {
        return t('notification.communityJoinRejectedMessage', { community: joinCommunity });
      }
    }
    const community = this.invitedCommunityName(notification);
    return community && notification.relatedUsername
      ? t('notification.communityInviteMessage', {
          username: notification.relatedUsername,
          community
        })
      : this.serverText(notification, 'message');
  }

  /**
   * The server stores notices in Portuguese. In English or Spanish: our own translation when the text is one we
   * know (names kept), otherwise the same plain text the phone shows for that kind of notice. Chat previews are
   * people's own words and stay as written.
   */
  private serverText(notification: AppNotification, part: 'subject' | 'message'): string {
    const text = (part === 'subject' ? notification.subject : notification.message) || '';
    const translated = t(text);
    const lang = currentAppLanguage();
    if (lang === 'pt' || translated !== text) return this.legacyBrand(translated);
    return localizeServerText(text, lang)
      ?? genericNotificationText(notification.type, part, lang)
      ?? this.legacyBrand(text);
  }

  private joinNotificationCommunityName(notification: AppNotification): string | null {
    const prefixes: Record<string, string> = {
      COMMUNITY_JOIN_REQUEST: 'Novo pedido para a comunidade ',
      COMMUNITY_JOIN_ACCEPTED: 'Pedido aceite na comunidade ',
      COMMUNITY_JOIN_REJECTED: 'Pedido recusado na comunidade '
    };
    const prefix = prefixes[notification.type || ''];
    return prefix && notification.subject.startsWith(prefix)
      ? notification.subject.slice(prefix.length).trim() || null
      : null;
  }

  private invitedCommunityName(notification: AppNotification): string | null {
    // The current API includes the community name in the invitation subject.
    const prefix = 'Convite para a comunidade ';
    return notification.type === 'COMMUNITY_INVITE' && notification.subject.startsWith(prefix)
      ? notification.subject.slice(prefix.length).trim() || null
      : null;
  }

  openTeamCompetition(notification: AppNotification): void {
    if (!['TEAM_MEMBER_INVITE', 'TEAM_ADMIN_TRANSFER', 'TEAM_ADMIN_ASSIGNED',
          'TOURNAMENT_RESULT', 'TOURNAMENT_LEADER', 'PAYMENTS_COMPLETE']
            .includes(notification.type || '')
        || !this.validCompetitionLinkId(notification.communityId)) return;
    const params: Record<string, number | string> = { tab: 'tournaments' };
    const teamId = notification.competitionTeamId;
    if (this.validCompetitionLinkId(notification.competitionTournamentId)) {
      params['tournament'] = notification.competitionTournamentId!;
      if (this.validCompetitionLinkId(teamId)) {
        params[notification.type === 'TEAM_MEMBER_INVITE' ? 'team' : 'teamPage'] = teamId!;
      }
    } else if (this.validCompetitionLinkId(notification.competitionChampionshipId)) {
      params['championship'] = notification.competitionChampionshipId!;
      if (this.validCompetitionLinkId(teamId)) params['championshipTeam'] = teamId!;
    }
    void this.router.navigate(['/menu/communities', notification.communityId], { queryParams: params });
  }

  private validCompetitionLinkId(value: number | null | undefined): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
  }

  openJoinCommunity(notification: AppNotification): void {
    if (!['COMMUNITY_JOIN_REQUEST', 'COMMUNITY_JOIN_ACCEPTED', 'COMMUNITY_JOIN_REJECTED']
            .includes(notification.type || '')
        || typeof notification.communityId !== 'number'
        || !Number.isSafeInteger(notification.communityId)
        || notification.communityId <= 0) {
      return;
    }

    if (notification.type === 'COMMUNITY_JOIN_REQUEST') {
      void this.router.navigate(['/menu/communities', notification.communityId], {
        queryParams: { tab: 'members' }
      });
    } else {
      void this.router.navigate(['/menu/communities', notification.communityId]);
    }
  }

  openVenueDecision(notification: AppNotification): void {
    if (notification.type !== 'VENUE_EDIT_DECISION'
        || typeof notification.venueId !== 'number'
        || !Number.isSafeInteger(notification.venueId)
        || notification.venueId <= 0) return;
    void this.router.navigate(['/menu/venues', notification.venueId]);
  }

  openGroup(notification: AppNotification): void {
    const id = Number(notification.privateGroupId);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    void this.router.navigate(['/menu/groups'], { queryParams: { id } });
  }

  openTeamChat(notification: AppNotification): void {
    const id = Number(notification.sportsTeamId);
    if (!Number.isSafeInteger(id) || id <= 0) return;
    void this.router.navigate(['/menu/teams', id], { queryParams: { tab: 'chat' } });
  }

  /** "Quem pode?" lives on the group or the community page. */
  openAvailability(notification: AppNotification): void {
    if (notification.type !== 'AVAILABILITY_REQUEST' && notification.type !== 'AVAILABILITY_REMINDER') return;
    if (notification.privateGroupId) {
      this.openGroup(notification);
      return;
    }
    if (this.validCompetitionLinkId(notification.communityId)) {
      void this.router.navigate(['/menu/communities', notification.communityId]);
    }
  }

  /** Game and community chat alerts open that conversation in Messages. */
  openGroupChat(notification: AppNotification): void {
    const kind = notification.sessionId ? 'session' : notification.communityId ? 'community' : null;
    const id = Number(notification.sessionId ?? notification.communityId);
    if (!kind || !Number.isSafeInteger(id) || id <= 0) return;
    void this.router.navigate(['/menu/messages'], { queryParams: { kind, id } });
  }

  /** «X mencionou-te em …»: opens the chat where it happened. */
  openMention(notification: AppNotification): void {
    if (notification.type !== 'CHAT_MENTION') return;
    if (notification.privateGroupId) { this.openGroup(notification); return; }
    if (notification.sportsTeamId) { this.openTeamChat(notification); return; }
    this.openGroupChat(notification);
  }

  openChat(notification: AppNotification): void {
    if (!notification.relatedUsername) {
      return;
    }
    // A first message from someone who is not a friend waits in "Pedidos de mensagem" (top of Messages).
    if (notification.subject === 'Pedido de mensagem') {
      void this.router.navigate(['/menu/messages']);
      return;
    }

    void this.router.navigate(['/menu/messages'], {
      queryParams: { kind: 'direct', id: notification.relatedUsername }
    });
  }

  canProtectAccount(notification: AppNotification): boolean {
    // Legacy profile-update notices set updateProfile=true even for sports,
    // photos and biographies. Never offer a destructive account lock based on
    // that flag, or on free-text message contents.
    const subject = (notification.subject || '').trim().toLocaleLowerCase();
    return /^(palavra-passe alterada|password changed|alteração de email|email changed|email address changed|autenticação multifator (?:ativada|desativada)|multi-factor authentication (?:enabled|disabled))\b/i.test(subject);
  }

  requestAccountBlock(): void {
    if (!this.selected || !this.canProtectAccount(this.selected)) return;
    this.accountBlockConfirming = true;
    this.actionError = '';
  }

  cancelAccountBlock(): void {
    this.accountBlockConfirming = false;
  }

  blockAccountAccess(): void {
    if (!this.selected || !this.canProtectAccount(this.selected)
        || this.actionLoadingId !== null) {
      return;
    }

    this.actionLoadingId = this.selected.id;
    this.actionError = '';

    this.notificationService.blockOwnAccount()
      .pipe(
        timeout(10_000),
        finalize(() => this.actionLoadingId = null)
      )
      .subscribe({
        next: () => {
          this.authenticationService.logOut();
        },
        error: error => {
          this.actionError = this.errorFrom(
            error,
            t('feedback.notifications.blockAccountError')
          );
        }
      });
  }

  deleteNotification(notification: AppNotification): void {
    if (this.actionLoadingId !== null) {
      return;
    }

    this.actionLoadingId = notification.id;
    this.actionError = '';
    this.actionSuccess = '';

    this.notificationService.delete(notification.id)
      .pipe(
        timeout(10_000),
        finalize(() => this.actionLoadingId = null)
      )
      .subscribe({
        next: () => {
          this.notifications = this.notifications.filter(item => item.id !== notification.id);
          this.updateUnreadCount();
          if (this.selected?.id === notification.id) {
            this.selected = undefined;
            this.router.navigate(['/menu/notifications']);
          }
          this.actionSuccess = t('feedback.notifications.deleted');
        },
        error: error => {
          this.actionError = this.errorFrom(error, t('feedback.notifications.deleteError'));
        }
      });
  }

  acceptFriendRequest(notification: AppNotification): void {
    if (!notification.friendRequest || this.actionLoadingId !== null) {
      return;
    }

    this.actionLoadingId = notification.id;
    this.actionError = '';
    this.actionSuccess = '';

    this.notificationService.acceptFriendRequest(notification.id)
      .pipe(
        timeout(10_000),
        finalize(() => this.actionLoadingId = null)
      )
      .subscribe({
        next: () => {
          this.notifications = this.notifications.filter(item => item.id !== notification.id);
          this.updateUnreadCount();
          this.selected = undefined;
          this.actionSuccess = t('feedback.notifications.friendAccepted');
          this.router.navigate(['/menu/notifications']);
        },
        error: error => {
          this.actionError = this.errorFrom(error, t('feedback.notifications.friendAcceptError'));
        }
      });
  }

  rejectFriendRequest(notification: AppNotification): void {
    if (!notification.friendRequest || this.actionLoadingId !== null) {
      return;
    }

    this.actionLoadingId = notification.id;
    this.actionError = '';
    this.actionSuccess = '';

    this.notificationService.rejectFriendRequest(notification.id)
      .pipe(
        timeout(10_000),
        finalize(() => this.actionLoadingId = null)
      )
      .subscribe({
        next: () => {
          this.notifications = this.notifications.filter(item => item.id !== notification.id);
          this.updateUnreadCount();
          this.selected = undefined;
          this.actionSuccess = t('feedback.notifications.friendRejected');
          this.router.navigate(['/menu/notifications']);
        },
        error: error => {
          this.actionError = this.errorFrom(
            error,
            t('feedback.notifications.friendRejectError')
          );
        }
      });
  }

  formatCreatedAt(value: string): string {
    const timestamp = Date.parse(value);
    if (Number.isNaN(timestamp)) {
      return value;
    }

    return this.dateTimeFormatter.format(new Date(timestamp));
  }

  typeLabel(notification: AppNotification): string {
    switch (notification.type) {
      case 'WAITLIST_PROMOTED':
        return t('notification.waitlist');
      case 'SESSION_REMOVED':
        return t('notification.session');
      case 'SESSION_CANCELLED':
        return t('notification.sessionCancelled');
      case 'SESSION_MEETING_POINT_UPDATED':
        return t('notification.meetingPointChangedType');
      case 'SESSION_POST_GAME_REVIEW':
        return t('notification.postGameReview');
      case 'SESSION_INVITE':
        return 'Convite para sessão';
      case 'TEAM_MEMBER_INVITE':
      case 'TEAM_ADMIN_TRANSFER':
      case 'TEAM_ADMIN_ASSIGNED':
      case 'SESSION_REMINDER':
      case 'TOURNAMENT_RESULT':
      case 'TOURNAMENT_LEADER':
      case 'PAYMENT_REMINDER':
      case 'PAYMENTS_COMPLETE':
      case 'NEARBY_SESSION':
      case 'COMMUNITY_SESSION_CREATED':
      case 'AVAILABILITY_REQUEST':
      case 'AVAILABILITY_REMINDER':
        return t('notifications.preferences.type.' + notification.type);
      case 'COMMUNITY_INVITE':
        return t('notification.communityInvite');
      case 'COMMUNITY_JOIN_REQUEST':
        return t('notification.communityJoinRequest');
      case 'COMMUNITY_JOIN_ACCEPTED':
        return t('notification.communityJoinAccepted');
      case 'COMMUNITY_JOIN_REJECTED':
        return t('notification.communityJoinRejected');
      case 'CHAT_MESSAGE':
        return t('notification.chatMessage');
      case 'SOCIAL_POST_LIKED':
        return t('notifications.preferences.type.SOCIAL_POST_LIKED');
      case 'SOCIAL_POST_COMMENTED':
        return t('notifications.preferences.type.SOCIAL_POST_COMMENTED');
      case 'SOCIAL_NEW_FOLLOWER':
        return t('notifications.preferences.type.SOCIAL_NEW_FOLLOWER');
      case 'VENUE_EDIT_DECISION':
        return t('notification.venueEditType');
      case 'VENUE_BOOKING':
        return t('notifications.preferences.type.VENUE_BOOKING');
      default:
        return notification.friendRequest ? t('notification.friendRequest') : t('notification.generic');
    }
  }

  private updateUnreadCount(): void {
    this.unreadCount = this.notifications.filter(notification => !notification.read).length;
  }

  private timestamp(value: string): number {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  private errorFrom(error: HttpErrorResponse, fallback: string): string {
    const apiMessage = error.error?.message;
    return typeof apiMessage === 'string' && apiMessage.trim()
      ? apiMessage
      : fallback;
  }
}
