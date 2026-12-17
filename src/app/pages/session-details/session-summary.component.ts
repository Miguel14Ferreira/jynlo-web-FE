import { CommunityOpenGamesService } from '../../services/community-open-games.service';
import { SessionLiveService } from '../../services/session-live.service';
import { WhosGoingComponent } from '../../shared/whos-going/whos-going.component';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { gameResultFormat } from './session-result-entry.component';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Observable, Subscription, catchError, finalize, forkJoin, of, timeout } from 'rxjs';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { SessionService, SessionContext, SessionWeather } from '../../services/session.service';
import { SessionDetail } from '../model/session-detail';
import { SessionParticipant } from '../model/session-participant';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { I18nService, appLocale } from '../../i18n/i18n.service';
import { SessionTeamBuilderComponent } from './session-team-builder.component';
import { SessionResultEntryComponent } from './session-result-entry.component';
import { SessionPaymentService, SessionPayments } from '../../services/session-payment.service';
import { MessagesCenterComponent } from '../messages-center/messages-center.component';
import { phoneLabel } from '../../shared/tournament-payments-panel/tournament-payments-panel.component';
import { PublicSessionChatComponent } from '../public-session-preview/public-session-chat.component';
import { SessionPaymentsPanelComponent } from './session-payments-panel.component';
import { environment } from 'src/environment/environment';
import { HttpClient } from '@angular/common/http';
import { AuthenticationService } from '../../services/authethication.service';
import { playerAvatarUrl } from '../../shared/player-avatar';
import { shareCardUrl } from '../../shared/share-card-url';
import { compactSessionShareMessage } from '../../shared/session-share-message';
import { gameRecapMessage } from '../../shared/session-result-share';
import { CommunityService } from '../../services/community.service';
import { appTranslate as t } from '../../i18n/i18n.service';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';

interface RosterPlayer { key: string; name: string; username: string | null; team: 'A' | 'B' | null; guest: boolean; photo: string | null; }
interface WaitEntry { position: number; name: string; username: string | null; guest: boolean; requestId?: number | null; }

/** Query params / fragments that belong to an action on the full game page. */
const ACTION_PARAMS = ['join', 'promote', 'invite', 'attend', 'chat', 'membership', 'meetingPoint', 'rate', 'edit', 'payments', 'teams', 'result'];

export function decodeJwtSubject(token: string | null): string | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    const sub = JSON.parse(json)?.sub;
    return typeof sub === 'string' ? sub : null;
  } catch {
    return null;
  }
}

/** "Segunda, 30/11", "21:00" and "Amanhã"/"Hoje" when it is close. */
export function gameWhen(iso: string, language: boolean | 'pt' | 'en' | 'es', now = new Date()): { date: string; time: string; relative: string } | null {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return null;
  const en = language === true || language === 'en';
  const es = language === 'es';
  const days = en ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    : es ? ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
    : ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const day = new Date(start); day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  const relative = diff === 0 ? (en ? 'Today' : es ? 'Hoy' : 'Hoje') : diff === 1 ? (en ? 'Tomorrow' : es ? 'Mañana' : 'Amanhã')
    : diff > 1 && diff < 7 ? (en ? 'In ' + diff + ' days' : es ? 'Dentro de ' + diff + ' días' : 'Daqui a ' + diff + ' dias') : '';
  return { date: days[start.getDay()] + ', ' + pad(start.getDate()) + '/' + pad(start.getMonth() + 1),
    time: pad(start.getHours()) + ':' + pad(start.getMinutes()), relative };
}

/**
 * The game at a glance (what, where, when, price, who plays, teams, waiting list and chat).
 * Everything that changes the game lives on the full page, opened with "Gerir jogo".
 */
import { DirectCallClientService } from '../../services/direct-call-client.service';
import { PublicSessionPreviewComponent } from '../public-session-preview/public-session-preview.component';
@Component({
  selector: 'app-session-summary',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe, SportNamePipe, PublicSessionChatComponent, SessionTeamBuilderComponent, SessionResultEntryComponent, SessionPaymentsPanelComponent, MessagesCenterComponent, JyIconComponent, PublicSessionPreviewComponent, WhosGoingComponent],
  templateUrl: './session-summary.component.html',
  styleUrls: ['./session-summary.component.css', './session-summary-hybrid.css'],
  // The embedded Messages chat updates outside this component's inputs, so it needs the eager strategy.
  changeDetection: ChangeDetectionStrategy.Eager
})
export class SessionSummaryComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  private readonly i18n = inject(I18nService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly http = inject(HttpClient);
  private readonly sessionLive = inject(SessionLiveService);
  private liveSubscription: { unsubscribe(): void } | null = null;
  private liveTimer: ReturnType<typeof setTimeout> | null = null;

  /** Invite people already on Jynlo, like the app: community members, people you chat with, or any @username. */
  invitePeople: { username: string; name: string; photo: string | null; from: 'community' | 'chat' }[] = [];
  invitePeopleLoading = false;
  inviteQuery = '';
  inviteSent: Record<string, 'busy' | 'ok'> = {};
  invitePeopleError = '';
  get inviteShown() {
    const q = this.inviteQuery.trim().toLowerCase().replace(/^@/, '');
    return q ? this.invitePeople.filter(p => p.username.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)) : this.invitePeople;
  }
  get inviteTyped(): string {
    const typed = this.inviteQuery.trim().replace(/^@/, '');
    return /^[A-Za-z0-9._-]{2,40}$/.test(typed) && !this.invitePeople.some(p => p.username.toLowerCase() === typed.toLowerCase()) ? typed : '';
  }
  private loadInvitePeople(): void {
    const s = this.session;
    if (!s || !this.isOrganizer()) return;
    const members = (kind: string, id: string) => this.http.get<{ members: { username?: string; fullName?: string; profilePicUrl?: string; guest?: boolean }[] }>(
      environment.apiUrl + '/api/conversations/' + kind + '/' + encodeURIComponent(id) + '/members').pipe(timeout(10000), catchError(() => of({ members: [] })));
    const communityId = (s as any).communityId ?? this.context?.communities?.[0]?.id ?? null;
    this.invitePeopleLoading = true; this.invitePeopleError = '';
    forkJoin({
      going: members('session', String(s.id)),
      community: communityId ? members('community', String(communityId)) : of({ members: [] }),
      peers: this.http.get<string[]>(environment.apiUrl + '/api/chat/me/peers').pipe(timeout(10000), catchError(() => of([] as string[]))),
    }).pipe(finalize(() => { this.invitePeopleLoading = false; this.cdr.markForCheck(); })).subscribe(({ going, community, peers }) => {
      const skip = new Set([...(going.members || []).map(m => (m.username || '').toLowerCase()), (this.me || '').toLowerCase()]);
      const out = new Map<string, { username: string; name: string; photo: string | null; from: 'community' | 'chat' }>();
      for (const m of community.members || []) {
        const u = m.username; if (!u || m.guest || skip.has(u.toLowerCase())) continue;
        out.set(u.toLowerCase(), { username: u, name: m.fullName || u, photo: playerAvatarUrl(m.profilePicUrl ?? null, environment.apiUrl), from: 'community' });
      }
      for (const u of peers || []) {
        if (!u || skip.has(u.toLowerCase()) || out.has(u.toLowerCase())) continue;
        out.set(u.toLowerCase(), { username: u, name: u, photo: null, from: 'chat' });
      }
      this.invitePeople = [...out.values()];
    });
  }
  invitePerson(username: string): void {
    const s = this.session;
    if (!s || this.inviteSent[username]) return;
    this.inviteSent = { ...this.inviteSent, [username]: 'busy' }; this.invitePeopleError = '';
    this.sessions.invitePlayer(s.id, username).pipe(timeout(10000)).subscribe({
      next: () => { this.inviteSent = { ...this.inviteSent, [username]: 'ok' }; this.cdr.markForCheck(); },
      error: (e) => {
        const next = { ...this.inviteSent }; delete next[username]; this.inviteSent = next;
        this.invitePeopleError = e?.error?.message || this.i18n.translate('Não foi possível enviar o convite.');
        this.cdr.markForCheck();
      }
    });
  }
  private readonly groups = inject(CommunityGroupsService);
  /** A community game can be opened to outside players to fill spots (owner/admin; the server checks). */
  audienceAsk: 'public' | 'members' | null = null;
  audienceBusy = false;
  audienceError = '';
  changeAudience(toPublic: boolean): void {
    const s = this.session;
    if (!s?.communityId || this.audienceBusy) return;
    this.audienceBusy = true; this.audienceError = '';
    (toPublic ? this.groups.openSessionToPublic(s.communityId, s.id) : this.groups.restrictSessionToMembers(s.communityId, s.id))
      .pipe(timeout(10_000)).subscribe({
        next: () => { (s as { audience?: string }).audience = toPublic ? 'PUBLIC' : 'COMMUNITY_ONLY'; this.audienceAsk = null; this.audienceBusy = false; this.cdr.markForCheck(); },
        error: e => { this.audienceError = e?.error?.message || t('Não foi possível mudar a visibilidade do jogo.'); this.audienceBusy = false; this.cdr.markForCheck(); }
      });
  }
  private subscription?: Subscription;
  private readonly community = inject(CommunityService);
  private readonly payments = inject(SessionPaymentService);

  /** Organiser actions opened in place: teams and payments. */
  panel: 'teams' | 'payments' | 'result' | null = null;
  resultSaved = false;
  score: { a: number; b: number } | null = null;
  /** Who won when the round was recorded without a score. */
  outcome: 'A' | 'B' | 'DRAW' | null = null;
  /** Goals recorded by the players (sum of their contributions), for the recap. */
  goals: number | null = null;
  recapFeedback = '';
  weather: SessionWeather | null = null;
  paid: { confirmed: number; total: number } | null = null;
  /** Payment details for players and organiser: MB WAY number to pay and "already paid" state. */
  pay: SessionPayments | null = null;
  /** Players pay after the game. */
  payNotYet(opensAt?: string | null): boolean {
    const at = opensAt ? Date.parse(opensAt) : NaN;
    return Number.isFinite(at) && Date.now() < at;
  }
  payCopied = false;
  payBusy = false;
  /** Organiser cancels the game from the summary, with an inline confirmation (no browser dialog). */
  cancelAsk = false;
  cancelling = false;
  cancelError = '';

  // "Convidar jogadores" right here: link, WhatsApp and friends on Jynlo.
  inviteOpen = false;
  inviteFeedback = '';
  inviteError = '';
  guestLink = '';
  guestLinkConfirm = false;
  guestLinkWorking = false;
  friends: { username: string; fullName?: string | null; nickname?: string | null; profilePicUrl?: string | null }[] = [];
  friendsLoading = false;
  invited = new Set<string>();
  invitingTo: string | null = null;

  loading = true;
  error = '';
  /** Invitation link token (?guest=…): lets a signed-in player who is not a member confirm. */
  inviteToken: string | null = null;
  gameId = 0;
  inviteJoining = false;
  inviteJoinError = '';

  /** The embedded invitation page booked the seat: load the full game. */
  onInviteJoined(): void {
    this.error = ''; this.loading = true; this.cdr.markForCheck(); this.load(this.gameId);
  }

  joinWithInvite(): void {
    if (!this.inviteToken || this.inviteJoining || !this.gameId) return;
    this.inviteJoining = true;
    this.inviteJoinError = '';
    this.sessions.joinWithInvite(this.gameId, this.inviteToken).pipe(timeout(10000)).subscribe({
      next: () => { this.inviteJoining = false; this.error = ''; this.loading = true; this.cdr.markForCheck(); this.load(this.gameId); },
      error: (e: any) => {
        this.inviteJoining = false;
        this.inviteJoinError = typeof e?.error?.message === 'string' && e.error.message.length < 160
          ? e.error.message : t('Não foi possível confirmar a presença. Tenta de novo.');
        this.cdr.markForCheck();
      }
    });
  }
  /** «Participar» on the summary joins right away (one tap, as in the app); the full page stays for private games. */
  joining = false;
  private readonly communityOpenGames = (() => { try { return inject(CommunityOpenGamesService, { optional: true }); } catch { return null; } })();
  joinError = '';
  joinHere(): void {
    if (this.joining || !this.gameId || !this.session || this.session.privateGame) return;
    this.joining = true;
    this.joinError = '';
    this.sessions.join(this.gameId, '').pipe(timeout(10000)).subscribe({
      next: () => { this.joining = false; this.error = ''; this.loading = true; this.communityOpenGames?.refresh(true); this.cdr.markForCheck(); this.load(this.gameId); },
      error: (e: any) => {
        this.joining = false;
        this.joinError = typeof e?.error?.message === 'string' && e.error.message.length < 160
          ? e.error.message : t('Não foi possível confirmar a presença. Tenta de novo.');
        this.cdr.markForCheck();
      }
    });
  }
  session: SessionDetail | null = null;
  context: SessionContext | null = null;
  roster: RosterPlayer[] = [];
  waitlist: WaitEntry[] = [];
  me: string | null = null;
  showChat = false;
  /** Just created: invite people straight away. */
  justCreated = false;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id') ?? this.route.parent?.snapshot.paramMap.get('id'));
    const query = this.route.snapshot.queryParamMap;
    // Links to an action (join, share, chat, teams…) keep opening the full page.
    if (this.route.snapshot.fragment || ACTION_PARAMS.some(key => query.has(key))) {
      void this.router.navigate(['gerir'], { relativeTo: this.route, queryParamsHandling: 'preserve',
        fragment: this.route.snapshot.fragment ?? undefined, replaceUrl: true });
      return;
    }
    if (!Number.isSafeInteger(id) || id <= 0) { this.loading = false; this.error = 'feedback.session.invalid'; return; }
    this.justCreated = query.get('created') === '1';
    // The invitation stays in the address bar, so the organiser can copy and send it as is.
    this.inviteToken = /^[A-Za-z0-9_-]{20,64}$/.test(query.get('guest') || '') ? query.get('guest') : null;
    this.gameId = id;
    try { this.me = decodeJwtSubject(localStorage.getItem('t')); } catch { this.me = null; }
    this.load(id);
    // Real time: someone joins, leaves or the game changes → the page updates by itself (same as the app).
    this.liveSubscription = this.sessionLive.watch(id, this.inviteToken).subscribe(() => {
      if (this.liveTimer) clearTimeout(this.liveTimer);
      this.liveTimer = setTimeout(() => { this.liveTimer = null; if (this.gameId === id) this.load(id); }, 400);
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.liveSubscription?.unsubscribe();
    if (this.liveTimer) clearTimeout(this.liveTimer);
  }

  private load(id: number): void {
    this.subscription?.unsubscribe();
    this.subscription = this.sessions.detail(id).pipe(timeout(12000)).subscribe({
      next: session => {
        this.session = session;
        this.loading = false;
        this.cdr.markForCheck();
        this.loadExtras(id, session);
      },
      error: (e: { status?: number }) => {
        this.loading = false;
        // 403/404: a members-only or private game opened without the invitation in the link.
        this.error = e?.status === 403 || e?.status === 404
          ? 'Este jogo é só para quem foi convidado ou é da comunidade. Pede ao organizador o link do convite.'
          : 'Não foi possível carregar o jogo. Tenta novamente.';
        this.cdr.markForCheck();
        if (this.inviteToken) this.loadInvitePreview(id, this.inviteToken);
      }
    });
  }

  /** Invited but not in the game yet: show what the invitation itself may show (same as the browser invite page). */
  invitePreview: { sport?: string; city?: string | null; gameDate?: string | null; maxParticipants?: number | null;
    participantCount?: number | null; priceAmount?: number | null; venueName?: string | null; address?: string | null;
    communityName?: string | null } | null = null;
  invitePlayers: { name: string; username?: string | null }[] = [];
  private loadInvitePreview(id: number, token: string): void {
    this.http.post<NonNullable<typeof this.invitePreview> & { id?: number }>(
      environment.apiUrl + '/api/sessions/' + id + '/guest-preview', { token }).pipe(timeout(10000), catchError(() => of(null)))
      .subscribe(preview => {
        if (!preview || preview.id !== id) return;
        this.invitePreview = preview; this.cdr.markForCheck();
      });
    this.http.post<{ name?: unknown; username?: unknown }[]>(
      environment.apiUrl + '/api/sessions/' + id + '/guest-confirmed-players', { token }).pipe(timeout(10000), catchError(() => of([])))
      .subscribe(rows => {
        this.invitePlayers = (Array.isArray(rows) ? rows : []).filter(r => typeof r?.name === 'string')
          .map(r => ({ name: r.name as string, username: typeof r.username === 'string' ? r.username : null }));
        this.cdr.markForCheck();
      });
  }
  inviteWhen(): string {
    const raw = this.invitePreview?.gameDate; if (!raw) return '';
    const d = new Date(raw); if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString(appLocale(), { weekday: 'long', day: '2-digit', month: '2-digit' }) + ' · '
      + d.toLocaleTimeString(appLocale(), { hour: '2-digit', minute: '2-digit' });
  }
  invitePrice(): string {
    const p = this.invitePreview?.priceAmount;
    return typeof p === 'number' && p > 0 ? p.toFixed(2).replace('.', ',') + ' €' : '';
  }

  /** Communities of this game the player (not the organiser) may join after playing; never automatic. */
  postGame: { id: number; name: string; requiresApproval: boolean }[] = [];
  postGameBusy: number | null = null;
  postGameNotice = '';
  private postGameKey(communityId: number): string { return 'jynlo-postgame-skip:' + (this.me || '') + ':' + communityId; }
  private loadPostGame(id: number, session: SessionDetail): void {
    const kickOff = Date.parse(session.gameDate ?? '');
    if (!session.joined || this.isOrganizer() || session.status === 'CANCELLED' || !Number.isFinite(kickOff) || kickOff > Date.now()) return;
    this.sessions.postGameCommunities(id).pipe(timeout(10000), catchError(() => of([]))).subscribe(list => {
      this.postGame = (list || []).filter(g => { try { return !localStorage.getItem(this.postGameKey(g.id)); } catch { return true; } });
      this.cdr.markForCheck();
    });
  }
  dismissPostGame(communityId: number): void {
    try { localStorage.setItem(this.postGameKey(communityId), '1'); } catch { /* private mode */ }
    this.postGame = this.postGame.filter(g => g.id !== communityId);
  }
  joinAfterGame(group: { id: number; name: string }): void {
    if (!this.gameId || this.postGameBusy !== null) return;
    this.postGameBusy = group.id;
    this.sessions.joinCommunityAfterGame(this.gameId, group.id).pipe(timeout(10000),
      finalize(() => { this.postGameBusy = null; this.cdr.markForCheck(); })).subscribe({
      next: r => {
        this.postGame = this.postGame.filter(g => g.id !== group.id);
        this.postGameNotice = r?.state === 'JOINED' ? t('Já fazes parte de {{name}}.', { name: group.name })
          : t('Pedido enviado. Um administrador vai responder.');
      },
      error: (e: { error?: { message?: string } }) => { this.postGameNotice = e?.error?.message || t('Não foi possível enviar o pedido.'); }
    });
  }

  /** «Procurar substitutos automaticamente» (on by default, per game, organiser only). */
  autoFill = true;
  autoFillBusy = false;

  private loadAutoFill(id: number): void {
    this.http.get<{ enabled: boolean }>(environment.apiUrl + '/api/sessions/' + id + '/auto-fill').pipe(timeout(10000), catchError(() => of({ enabled: true })))
      .subscribe(r => { this.autoFill = r?.enabled !== false; this.cdr.markForCheck(); });
  }

  setAutoFill(enabled: boolean): void {
    const id = this.session?.id;
    if (!id || this.autoFillBusy) return;
    this.autoFillBusy = true;
    const before = this.autoFill;
    this.autoFill = enabled;
    this.http.put<{ enabled: boolean }>(environment.apiUrl + '/api/sessions/' + id + '/auto-fill', { enabled }).pipe(timeout(10000))
      .subscribe({
        next: r => { this.autoFill = r?.enabled ?? enabled; this.autoFillBusy = false; this.cdr.markForCheck(); },
        error: () => { this.autoFill = before; this.autoFillBusy = false; this.cdr.markForCheck(); }
      });
  }

  private loadExtras(id: number, session: SessionDetail): void {
    if (this.isOrganizer()) this.loadAutoFill(id);
    this.loadPostGame(id, session);
    const insider = session.joined || this.isOrganizer();
    // The organiser's address bar carries the invitation, so the page link itself can be sent.
    if (this.isOrganizer() && !this.inviteToken && session.status !== 'CANCELLED') {
      this.sessions.currentGuestLink(id).pipe(timeout(10000), catchError(() => of(null))).subscribe(link => {
        if (!link?.token || this.inviteToken) return;
        this.inviteToken = link.token;
        void this.router.navigate([], { relativeTo: this.route, queryParams: { guest: link.token },
          queryParamsHandling: 'merge', replaceUrl: true });
      });
    }
    // IPMA forecast (outdoor games, next 5 days); the server decides, 204 = nothing to show.
    if (session.status !== 'CANCELLED' && Date.parse(session.gameDate) > Date.now() - 3 * 3600_000) {
      this.sessions.weather(id).pipe(timeout(10000), catchError(() => of(null))).subscribe(w => {
        this.weather = w && typeof w === 'object' && w.weatherType > 0 ? w : null;
        this.cdr.markForCheck();
      });
    }
    // After the game, the teams board shows the official score instead of "5 vs 5".
    if (Date.parse(session.gameDate) <= Date.now() && session.status !== 'CANCELLED') {
      this.sessions.officialResult(id).pipe(timeout(10000), catchError(() => of(null))).subscribe(r => {
        const a = (r as any)?.scoreA, b = (r as any)?.scoreB;
        this.score = Number.isFinite(a) && Number.isFinite(b) ? { a, b } : null;
        const o = (r as any)?.outcome;
        this.outcome = o === 'A' || o === 'B' || o === 'DRAW' ? o : null;
        const list = Array.isArray((r as any)?.contributions) ? (r as any).contributions : [];
        const total = list.reduce((n: number, c: any) => n + (Number.isSafeInteger(c?.goals) && c.goals > 0 ? c.goals : 0), 0);
        this.goals = total > 0 ? total : null;
        this.cdr.markForCheck();
      });
    }
    const context$: Observable<SessionContext | null> = this.sessions.context(id).pipe(timeout(10000), catchError(() => of(null)));
    const participants$: Observable<SessionParticipant[]> = insider
      ? this.sessions.participants(id).pipe(timeout(10000), catchError(() => of([] as SessionParticipant[])))
      : of([] as SessionParticipant[]);
    const guests$: Observable<any[]> = !insider ? of([])
      : (this.isOrganizer() ? this.sessions.guestRequests(id) as Observable<any[]> : this.sessions.confirmedGuests(id) as Observable<any[]>)
          .pipe(timeout(10000), catchError(() => of([] as any[])));
    const waitlist$: Observable<WaitEntry[]> = insider || session.waitlisted
      ? this.sessions.waitlist(id).pipe(timeout(10000), catchError(() => of([] as WaitEntry[])))
      : of([] as WaitEntry[]);
    forkJoin({ context: context$, participants: participants$, guests: guests$, waitlist: waitlist$ }).subscribe(result => {
      this.context = result.context;
      const members: RosterPlayer[] = (result.participants || []).filter(p => !p.username?.startsWith('guest:')).map(p => ({
        key: 'm' + p.id, name: p.displayName || p.username, username: p.username,
        team: p.teamCode === 'A' || p.teamCode === 'B' ? p.teamCode : null, guest: false,
        photo: playerAvatarUrl(p.profilePicUrl, environment.apiUrl) }));
      const guests: RosterPlayer[] = (result.guests || [])
        .filter((g: any) => g && (g.status === undefined || g.status === 'APPROVED'))
        .map((g: any) => ({ key: 'g' + g.id, name: g.name ?? g.displayName ?? '', username: null,
          team: g.teamCode === 'A' || g.teamCode === 'B' ? g.teamCode : null, guest: true, photo: null }));
      this.roster = [...members, ...guests];
      const pending = (result.guests || []).filter((g: any) => g?.status === 'PENDING');
      if ((this.isOrganizer() || this.session?.joined) && (this.session?.priceAmount ?? 0) > 0) this.loadPaid(id);
      this.waitlist = (Array.isArray(result.waitlist) ? result.waitlist : []).map(w => ({ ...w,
        requestId: w.guest ? pending.find((g: any) => g.name === w.name)?.id ?? null : null }));
      this.cdr.markForCheck();
    });
  }

  onPayments(p: SessionPayments): void {
    this.pay = p;
    this.paid = { confirmed: p.confirmedCount, total: p.playerCount };
    if (this.session) this.session = { ...this.session, paymentMethod: p.method ?? null } as SessionDetail;
  }
  phone(value: string): string { return phoneLabel(value); }
  copyPhone(value: string): void {
    void navigator.clipboard?.writeText(value.replace(/\s/g, '')).then(() => { this.payCopied = true; this.cdr.markForCheck();
      setTimeout(() => { this.payCopied = false; this.cdr.markForCheck(); }, 2500); });
  }
  markPaid(paid: boolean): void {
    if (!this.session || this.payBusy) return;
    this.payBusy = true;
    this.payments.claim(this.session.id, paid).subscribe({
      next: p => { this.pay = p; this.payBusy = false; this.cdr.markForCheck(); },
      error: () => { this.payBusy = false; this.cdr.markForCheck(); }
    });
  }
  /** Administrators withdraw games that should not be public (test games, abuse). */
  readonly isAdmin = (() => { try { return inject(AuthenticationService).hasAnyRole('ROLE_ADMIN', 'ROLE_SUPER_ADMIN'); } catch { return false; } })();
  withdrawAsk = false;
  withdrawReason = t('Jogo de teste');
  withdrawing = false;
  withdrawError = '';
  withdraw(): void {
    if (!this.session || this.withdrawing || this.withdrawReason.trim().length < 3) return;
    this.withdrawing = true; this.withdrawError = '';
    this.http.post(environment.apiUrl + '/api/admin/sessions/' + this.session.id + '/withdraw', { reason: this.withdrawReason.trim() })
      .pipe(timeout(15000)).subscribe({
        next: () => { this.withdrawing = false; this.withdrawAsk = false; this.load(this.session!.id); },
        error: () => { this.withdrawing = false; this.withdrawError = t('Não foi possível retirar o jogo. Tenta outra vez.'); this.cdr.markForCheck(); }
      });
  }

  confirmCancel(): void {
    if (!this.session || this.cancelling) return;
    this.cancelling = true; this.cancelError = '';
    this.sessions.cancel(this.session.id).subscribe({
      next: () => { this.cancelling = false; this.cancelAsk = false;
        // «Cancelado» shows as soon as the server confirms, even before the page reloads.
        if (this.session) this.session = { ...this.session, status: 'CANCELLED' };
        this.cdr.markForCheck(); this.load(this.session!.id); },
      error: () => { this.cancelling = false; this.cancelError = t('Não foi possível cancelar o jogo. Tenta outra vez.'); this.cdr.markForCheck(); }
    });
  }

  private loadPaid(id: number): void {
    this.payments.get(id).pipe(timeout(10000)).subscribe({
      next: p => { this.pay = p; this.paid = { confirmed: p.confirmedCount, total: p.playerCount }; this.cdr.markForCheck(); },
      error: () => { this.paid = null; }
    });
  }

  toggle(panel: 'teams' | 'payments' | 'result'): void {
    this.panel = this.panel === panel ? null : panel;
    if (this.panel) this.inviteOpen = false;
    setTimeout(() => document.getElementById('summary-action-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }

  /** The community whose season this game counts for. */
  get resultCommunityId(): number | null {
    const s = this.session as any;
    return s?.communityId ?? s?.seasonCommunityId ?? this.context?.communities?.[0]?.id ?? null;
  }

  /** From kick-off on, the organiser records who won and who missed it (season ranking). */
  get canRecordResult(): boolean {
    const s = this.session;
    // Activities (caminhada, yoga, ginásio…) have nobody winning, so there is no result to record.
    return !!s && this.isOrganizer() && this.started && s.status !== 'CANCELLED' && this.resultCommunityId != null
      && gameResultFormat(s.sport) !== 'none';
  }

  get memberNames(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const p of this.roster) if (p.username && p.name && p.name !== p.username) map[p.username] = p.name;
    return map;
  }

  resultRecorded(): void {
    this.resultSaved = true;
    if (this.session) this.loadExtras(this.session.id, this.session);
  }

  teamsConfirmed(): void {
    this.panel = null;
    if (this.session) this.loadExtras(this.session.id, this.session);
  }

  paymentsClosed(): void {
    if (this.session) this.loadPaid(this.session.id);
  }

  /** Same rules as the app: an even team game, once it is full (e.g. 10 of 10), that has not started. */
  get canMakeTeams(): boolean {
    const s = this.session;
    if (!s || !this.isOrganizer() || this.started || s.status === 'CANCELLED' || s.status === 'COMPLETED') return false;
    const teamSports = ['Andebol', 'Basebol', 'Basquetebol', 'Basquetebol 3x3', 'Corfebol', 'Cricket', 'Curling', 'Flag Football',
      'Futebol', 'Futebol Americano', 'Futsal', 'Hóquei', 'Hóquei em Campo', 'Hóquei em Patins', 'Hóquei no Gelo', 'Lacrosse',
      'Polo Aquático', 'Rugby', 'Rugby Sevens', 'Softbol', 'Voleibol', 'Voleibol de Praia'];
    const cap = s.maxParticipants ?? 0;
    const format = cap >= 4 && cap % 2 === 0 && (s.sport !== 'Basquetebol 3x3' || cap === 6)
      && (s.sport !== 'Rugby Sevens' || cap === 14) && (s.sport !== 'Voleibol de Praia' || cap === 4);
    return teamSports.includes(s.sport) && format && ((s.participantCount ?? 0) >= cap || this.hasTeams);
  }

  /** Teams are made once the game is full; until then, how many are missing (0 = nothing to show). */
  get teamsCountdown(): number {
    const s = this.session;
    if (!s || this.canMakeTeams || !this.isOrganizer() || this.started || s.status === 'CANCELLED' || s.status === 'COMPLETED') return 0;
    const cap = s.maxParticipants ?? 0;
    return cap >= 4 && cap % 2 === 0 ? Math.max(0, cap - (s.participantCount ?? 0)) : 0;
  }

  isOrganizer(): boolean {
    const creator = this.session?.creatorUsername;
    return !!creator && !!this.me && creator.toLowerCase() === this.me.toLowerCase();
  }

  /** Organiser: take someone out of the game (they left the WhatsApp poll, for example). Never themselves. */
  removeAsk: string | null = null;
  /** The ✕ buttons only show after «Gerir», so the list stays clean (same as the app). */
  managingRoster = false;
  get canManageRoster(): boolean { return this.roster.some(p => this.canRemove(p)); }
  removeBusy = false;
  removeError = '';

  /**
   * Game-day call through Jynlo (no phone numbers): the organiser can call any player with an account,
   * a player can call the organiser; only from 2 hours before kick-off to 1 hour after.
   * The server applies its own session-contact and block rules to every call.
   */
  canCall(p: RosterPlayer): boolean {
    const s = this.session;
    if (!s || !p.username || !this.me || p.username.toLowerCase() === this.me.toLowerCase() || s.status === 'CANCELLED') return false;
    const kickOff = Date.parse(s.gameDate ?? '');
    if (!Number.isFinite(kickOff)) return false;
    const now = Date.now();
    if (now < kickOff - 2 * 3600_000 || now > kickOff + 3600_000) return false;
    if (this.isOrganizer()) return true;
    return !!s.joined && !!s.creatorUsername && p.username.toLowerCase() === s.creatorUsername.toLowerCase();
  }
  private readonly callClient = inject(DirectCallClientService, { optional: true });
  callPlayer(p: RosterPlayer): void {
    if (!this.canCall(p) || !p.username || !this.callClient) return;
    // Voice first (camera off), like the app; either side can turn the camera on.
    void this.callClient.start(p.username, 'video', false);
  }

  canRemove(p: RosterPlayer): boolean {
    const s = this.session;
    if (!s || !this.isOrganizer() || this.started || s.status === 'CANCELLED' || s.status === 'COMPLETED') return false;
    return p.guest || (!!p.username && p.username.toLowerCase() !== (this.me || '').toLowerCase());
  }

  removeFromGame(p: RosterPlayer): void {
    const s = this.session;
    const id = Number(p.key.slice(1));
    if (!s || this.removeBusy || !Number.isSafeInteger(id)) return;
    this.removeBusy = true;
    this.removeError = '';
    const request: Observable<unknown> = p.guest ? this.sessions.cancelGuestRequest(s.id, id) : this.sessions.removeParticipant(s.id, id);
    request.pipe(timeout(10000)).subscribe({
      next: () => {
        this.removeBusy = false;
        this.removeAsk = null;
        this.roster = this.roster.filter(r => r.key !== p.key);
        this.load(s.id);
      },
      error: failure => {
        this.removeBusy = false;
        const message = failure?.error?.message;
        this.removeError = typeof message === 'string' && message.length < 200 ? message : t('Não foi possível remover. Tenta outra vez.');
        this.cdr.markForCheck();
      }
    });
  }

  get insider(): boolean { return !!this.session && (this.session.joined || this.isOrganizer()); }

  get when() {
    return this.session ? gameWhen(this.session.gameDate, this.i18n.currentLanguage) : null;
  }

  get started(): boolean {
    return !!this.session && Date.parse(this.session.gameDate) <= Date.now();
  }

  get open(): boolean {
    return !!this.session && (this.session.status === 'OPEN' || this.session.status === 'FULL') && !this.started;
  }

  get missingForTeams(): number {
    const s = this.session;
    return s ? Math.max(0, (s.maxParticipants ?? 0) - (s.participantCount ?? 0)) : 0;
  }

  get full(): boolean {
    return !!this.session && (this.session.status === 'FULL' || this.session.participantCount >= this.session.maxParticipants);
  }

  get eyebrow(): string {
    const s = this.session;
    if (!s) return '';
    const kind = s.privateGame ? 'Jogo privado' : s.audience === 'COMMUNITY_ONLY' ? 'Jogo da comunidade' : 'Jogo público';
    return kind;
  }

  /** A community game shows the community's picture in the band (same as the app). */
  get communityPhoto(): string | null {
    return (this.context?.communities || []).find(c => !!c.photoUrl)?.photoUrl || null;
  }

  get communityNames(): string {
    return (this.context?.communities || []).map(c => c.name).join(', ');
  }

  get place(): string {
    const s = this.session;
    if (!s) return '';
    return s.venue?.name || (s.canSeeExactAddress && s.address) || s.city || '';
  }

  get mapsUrl(): string | null {
    const s = this.session;
    if (!s) return null;
    if (s.googleMapsUrl && /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(s.googleMapsUrl)) {
      return s.googleMapsUrl;
    }
    if (s.canSeeExactAddress && s.pinLatitude != null && s.pinLongitude != null) {
      return 'https://www.google.com/maps/search/?api=1&query=' + s.pinLatitude + ',' + s.pinLongitude;
    }
    const text = [s.canSeeExactAddress ? s.address : null, s.venue?.name, s.city].filter(Boolean).join(', ');
    return text ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(text) : null;
  }

  get hasTeams(): boolean {
    return this.roster.some(p => p.team === 'A') && this.roster.some(p => p.team === 'B');
  }

  team(code: 'A' | 'B'): RosterPlayer[] { return this.roster.filter(p => p.team === code); }

  /** «Conta para a classificação» explains itself in place, without leaving the game. */
  rankingInfoOpen = false;
  rankingExplanation(): string {
    const season = this.context?.seasonName ? ' (' + this.context.seasonName + ')' : '';
    return t('O resultado deste jogo entra na classificação da comunidade{{season}}: vitórias, empates e derrotas somam pontos a cada jogador. Vês a tabela na comunidade, em «Classificação».', { season });
  }

  get rosterCount(): number {
    return this.session ? Math.max(this.session.participantCount, this.roster.length) : 0;
  }

  get cancelled(): boolean { return this.session?.status === 'CANCELLED'; }
  get statusKey(): string {
    const s = this.session;
    if (!s) return '';
    if (s.status === 'CANCELLED') return 'Jogo cancelado';
    if (s.status === 'COMPLETED') return 'Jogo terminado';
    if (this.started) return 'Jogo a decorrer ou terminado';
    return this.full ? 'Jogo completo' : 'Inscrições abertas';
  }

  photoFailed(player: RosterPlayer): void { player.photo = null; }

  /** Free places in the game (players already in, guests included). */
  get spotsLeft(): number {
    const s = this.session;
    return s ? Math.max(0, (s.maxParticipants ?? 0) - this.rosterCount) : 0;
  }

  bringFriendDismissed = false;

  /** A player (not the organiser) of an open public game with free places: ask them to bring someone. */
  get bringFriendVisible(): boolean {
    const s = this.session;
    if (!s || !s.joined || this.isOrganizer() || !this.open || this.spotsLeft <= 0 || !this.publicLink) return false;
    if (this.bringFriendDismissed) return false;
    try { return localStorage.getItem('jynlo.bringFriend.' + s.id) !== 'no'; } catch { return true; }
  }

  dismissBringFriend(): void {
    this.bringFriendDismissed = true;
    try { if (this.session) localStorage.setItem('jynlo.bringFriend.' + this.session.id, 'no'); } catch {}
    this.cdr.markForCheck();
  }

  get canSharePublicly(): boolean { return this.session?.canSharePublicly === true; }

  get publicLink(): string | null {
    return this.session && this.canSharePublicly ? shareCardUrl('sessions', this.session.id, window.location.origin) : null;
  }

  /** One link for everyone (organiser): the share card with the guest token. With the app it opens the game;
   *  without an account they confirm with just a name. Falls back to the normal link. */
  get oneLink(): string | null {
    const s = this.session;
    if (!s) return null;
    const token = (() => { try { return new URL(this.guestLink).searchParams.get('guest'); } catch { return null; } })();
    if (token && /^[A-Za-z0-9_-]{20,64}$/.test(token)) {
      return shareCardUrl('sessions', s.id, window.location.origin) + '?guest=' + encodeURIComponent(token);
    }
    return this.publicLink;
  }

  private shareText(): string {
    const s = this.session;
    return compactSessionShareMessage({ sport: s?.sport, city: s?.city, gameDate: s?.gameDate,
      remainingPlaces: s ? Math.max(0, s.maxParticipants - s.participantCount) : null },
      appLocale());
  }

  /** Only the link: the date, place and places come from the always-current link preview, never from text that goes stale. */
  whatsapp(url: string): string { return 'https://wa.me/?text=' + encodeURIComponent(url); }

  teamsShareBusy = false;
  teamsShareError = '';

  /** Opens WhatsApp with the teams page (game and both teams, no account needed), like in Gerir jogo. */
  shareTeams(): void {
    const s = this.session;
    if (!s || this.teamsShareBusy) return;
    // Open the window inside the click so pop-up blockers allow it; fill the address when the link arrives.
    const win = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    this.teamsShareBusy = true;
    this.teamsShareError = '';
    this.sessions.shareTeams(s.id)
      .pipe(timeout(10_000), finalize(() => { this.teamsShareBusy = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: link => {
          const when = s.gameDate ? new Date(s.gameDate).toLocaleString(appLocale(),
            { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
          const text = t('Equipas para o jogo de {{sport}} · {{when}}', { sport: s.sport || '', when })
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

  /** «+N · Convidar» on the roster (same as the app's +N): open the invitations and bring them into view. */
  inviteFromRoster(): void {
    if (!this.inviteOpen) this.toggleInvite();
    setTimeout(() => { try { document.getElementById('summary-invite')?.scrollIntoView({behavior: 'smooth', block: 'start'}); } catch { /* ignore */ } }, 60);
  }

  toggleInvite(): void {
    this.inviteOpen = !this.inviteOpen;
    if (this.inviteOpen) this.panel = null;
    this.inviteFeedback = ''; this.inviteError = '';
    if (!this.inviteOpen || !this.session) return;
    if (!this.invitePeople.length) this.loadInvitePeople();
    try { this.guestLink = localStorage.getItem('jynlo:guest-link:' + this.session.id) || ''; } catch { this.guestLink = ''; }
    const id = this.session.id;
    // Show the link straight away: the one already shared, or a first one.
    this.guestLinkWorking = true;
    this.sessions.currentGuestLink(id).pipe(timeout(10000)).subscribe({
      next: ({ token }) => {
        this.guestLinkWorking = false;
        if (token) {
          this.guestLink = new URL('/sessions/' + id + '?guest=' + encodeURIComponent(token), window.location.origin).href;
          try { localStorage.setItem('jynlo:guest-link:' + id, this.guestLink); } catch {}
        }
        this.cdr.markForCheck();
      },
      error: () => { this.guestLinkWorking = false; this.cdr.markForCheck(); }
    });
    if (this.canSharePublicly && !this.friends.length) {
      this.friendsLoading = true;
      this.community.friends().pipe(timeout(10000)).subscribe({
        next: list => { this.friendsLoading = false; this.friends = (list || []).filter((f: any) => !f.chatBlocked && !f.blockedByMe
          && f.username?.toLowerCase() !== this.me?.toLowerCase()); this.cdr.markForCheck(); },
        error: () => { this.friendsLoading = false; this.cdr.markForCheck(); }
      });
    }
  }

  async copy(url: string): Promise<void> {
    try { await navigator.clipboard.writeText(url); this.inviteFeedback = t('Link copiado.'); }
    catch { this.inviteError = t('Não foi possível copiar. Copia o link à mão:') + ' ' + url; }
    this.cdr.markForCheck();
  }

  /** «8°–15° · Períodos de chuva · 81% de chuva» from the IPMA forecast. */
  get weatherLine(): string {
    const w = this.weather;
    if (!w) return '';
    const parts: string[] = [];
    if (w.minC != null && w.maxC != null) parts.push(w.minC + '°–' + w.maxC + '°');
    const english = appLocale().startsWith('en');
    const desc = english ? (w.descriptionEn || w.descriptionPt) : w.descriptionPt;
    if (desc) parts.push(desc);
    if (w.rainChance != null && w.rainChance >= 20) parts.push(t('{{n}}% de chuva', { n: w.rainChance }));
    return parts.join(' · ');
  }

  /** Recap the players send to the group after the game (no player names; the link opens the game). */
  get recap(): string | null {
    const s = this.session;
    if (!s || !(s.joined || this.isOrganizer())) return null;
    return gameRecapMessage({ id: s.id, sport: s.sport, gameDate: s.gameDate, place: s.venue?.name || s.city,
      status: s.status, participantCount: s.participantCount, score: this.score, outcome: this.outcome, goals: this.goals }, appLocale());
  }

  async shareRecap(): Promise<void> {
    const text = this.recap;
    if (!text) return;
    this.recapFeedback = '';
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ text }); }
      else { await navigator.clipboard.writeText(text); this.recapFeedback = t('Resumo copiado.'); }
    } catch { /* cancelled */ }
    this.cdr.markForCheck();
  }

  async nativeShare(url: string): Promise<void> {
    try {
      if (typeof navigator.share === 'function') await navigator.share({ url }); // only the link: the chat app builds the preview
      else await this.copy(url);
    } catch { /* cancelled */ }
  }

  createGuestLink(): void {
    if (!this.session || this.guestLinkWorking) return;
    this.guestLinkWorking = true; this.inviteError = '';
    this.sessions.issueGuestLink(this.session.id).pipe(timeout(10000)).subscribe({
      next: ({ token }) => {
        this.guestLinkWorking = false; this.guestLinkConfirm = false;
        this.guestLink = new URL('/sessions/' + this.session!.id + '?guest=' + encodeURIComponent(token), window.location.origin).href;
        try { localStorage.setItem('jynlo:guest-link:' + this.session!.id, this.guestLink); } catch {}
        this.inviteFeedback = t('Link de convite pronto.');
        this.cdr.markForCheck();
      },
      error: () => { this.guestLinkWorking = false; this.inviteError = t('Não foi possível criar o link de convite.'); this.cdr.markForCheck(); }
    });
  }

  /** Organiser: take a guest off the waiting list. */
  removingWait: number | null = null;
  removeFromWaitlist(entry: WaitEntry): void {
    if (!this.session || !entry.guest || entry.requestId == null || this.removingWait != null) return;
    this.removingWait = entry.requestId;
    this.sessions.reviewGuestRequest(this.session.id, entry.requestId, false).pipe(timeout(10000)).subscribe({
      next: () => { this.removingWait = null; this.waitlist = this.waitlist.filter(w => w !== entry)
        .map((w, i) => ({ ...w, position: i + 1 })); this.cdr.markForCheck(); },
      error: () => { this.removingWait = null; this.cdr.markForCheck(); }
    });
  }

  inviteFriend(username: string): void {
    if (!this.session || this.invitingTo || this.invited.has(username)) return;
    this.invitingTo = username; this.inviteError = '';
    this.sessions.invitePlayer(this.session.id, username).pipe(timeout(10000)).subscribe({
      next: () => { this.invitingTo = null; this.invited.add(username); this.inviteFeedback = t('Convite enviado a @{{username}}.', { username }); this.cdr.markForCheck(); },
      error: (e: any) => { this.invitingTo = null; this.inviteError = e?.status === 409
        ? t('@{{username}} já está inscrito, em espera ou tem um convite pendente.', { username })
        : t('Não foi possível convidar @{{username}}.', { username }); this.cdr.markForCheck(); }
    });
  }

  initial(name: string): string { return (name || '?').trim().charAt(0).toUpperCase(); }
}
