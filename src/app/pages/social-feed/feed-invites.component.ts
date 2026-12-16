import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { finalize, map, timeout } from 'rxjs/operators';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { SessionService } from '../../services/session.service';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { ProfilePrivacyService } from '../../services/profile-privacy.service';
import { InboxRow, InvitesInboxService } from '../../services/invites-inbox.service';

type Row = InboxRow;

const HIDDEN_KEY = 'jynlo.hiddenFeedInvites';

/**
 * "Convites para ti" at the top of the feed (same as the app): game and community
 * invites stay here, with Aceitar / Recusar, until they are answered or the game has passed.
 */
@Component({
  selector: 'app-feed-invites',
  standalone: true,
  imports: [TranslatePipe, RouterLink, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (page || visible.length || notice) {
      <section class="feed-invites" [class.feed-invites--page]="page" data-test="feed-invites" [attr.aria-label]="(page ? 'Convites e pedidos' : 'Convites para ti') | t">
        @if (!page && visible.length) { <h2>{{ 'Convites para ti' | t }}</h2> }
        @if (notice) { <p class="feed-invites-notice" role="status">{{ notice }}</p> }
        @if (error) { <p class="feed-invites-error" role="alert">{{ error }}</p> }
        @if (page && loaded && !visible.length) {
          <div class="feed-invites-empty" data-test="invites-empty">
            <span aria-hidden="true">✉️</span>
            <strong>{{ 'Sem convites nem pedidos' | t }}</strong>
            <p>{{ 'Quando alguém te convidar para um jogo ou comunidade, ou pedir para te seguir, aparece aqui.' | t }}</p>
          </div>
        }
        @for (row of shown; track row.key) {
          <article class="feed-invite" data-test="feed-invite">
            @if (row.kind === 'game') {
              <a class="feed-invite-who" [routerLink]="['/menu/events', row.invite.sessionId]">
                <span class="feed-invite-icon" aria-hidden="true">📅</span>
                <span><strong>{{ row.invite.sport || ('Jogo' | t) }} · {{ row.invite.city || ('Local a confirmar' | t) }}</strong>
                  <small>{{ invitedBy(row.invite.inviterUsername) }}@if (row.invite.gameDate) { · {{ row.invite.gameDate | date: 'EEE d MMM, HH:mm' }} }</small></span>
              </a>
            } @else if (row.kind === 'community') {
              <a class="feed-invite-who" routerLink="/menu/communities">
                <span class="feed-invite-icon" aria-hidden="true">👥</span>
                <span><strong>{{ row.invite.communityName }}</strong>
                  <small>{{ communityInviteBy(row.invite.invitedByUsername) }}</small></span>
              </a>
            } @else {
              <a class="feed-invite-who" [routerLink]="['/menu/profiles', row.request.username]">
                <span class="feed-invite-icon" aria-hidden="true">👤</span>
                <span><strong>{{ row.request.name || ('@' + row.request.username) }}</strong>
                  <small>{{ followRequestBy(row.request.username) }}</small></span>
              </a>
            }
            <div class="feed-invite-actions">
              <button type="button" class="feed-invite-accept" data-test="feed-invite-accept" [disabled]="busy !== null"
                (click)="answer(row, true)">{{ busy === row.key ? '…' : ('Aceitar' | t) }}</button>
              <button type="button" class="feed-invite-decline" data-test="feed-invite-decline" [disabled]="busy !== null"
                (click)="answer(row, false)">{{ 'Recusar' | t }}</button>
              @if (!page) {
                <button type="button" class="feed-invite-hide" [attr.aria-label]="'Esconder este convite' | t"
                  (click)="hide(row)">×</button>
              }
            </div>
          </article>
        }
        @if (!page && visible.length > 5) {
          <a class="feed-invites-more" routerLink="/menu/convites">{{ seeAll(visible.length) }}</a>
        }
      </section>
    }
  `,
  styles: [`
    :host{display:block}
    .feed-invites{display:grid;gap:10px;padding:16px;border-radius:20px;border:1px solid rgba(56,224,192,.45);background:rgba(56,224,192,.07);color:#f1fffc}
    h2{margin:0;font-size:1rem;font-weight:900}
    .feed-invites-notice{margin:0;color:#61edce;font-weight:700}
    .feed-invites-error{margin:0;color:#ffb8b8}
    .feed-invite{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;justify-content:space-between}
    .feed-invite-who{display:flex;align-items:center;gap:12px;min-width:0;flex:1 1 260px;color:inherit;text-decoration:none}
    .feed-invite-who span:last-child{display:grid;min-width:0}
    .feed-invite-who strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .feed-invite-who small{color:#bcdad4}
    .feed-invite-icon{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:rgba(56,224,192,.16);flex:none}
    .feed-invite-actions{display:flex;align-items:center;gap:8px}
    .feed-invite-actions button{min-height:34px;padding:0 14px;border-radius:17px;border:1px solid #3f7d76;background:transparent;color:#f1fffc;font:inherit;font-weight:800;cursor:pointer}
    .feed-invite-actions .feed-invite-accept{background:#61edce;border-color:#61edce;color:#07211c}
    .feed-invite-actions .feed-invite-hide{border:0;padding:0 6px;font-size:1.3rem;color:#bcdad4}
    .feed-invite-actions button:disabled{opacity:.6;cursor:default}
    .feed-invites-more{color:#61edce;font-weight:800}
    .feed-invites--page{padding:18px;border-color:rgba(56,224,192,.3);background:rgba(10,32,38,.6)}
    .feed-invites-empty{display:grid;justify-items:center;gap:6px;padding:28px 12px;text-align:center}
    .feed-invites-empty span{font-size:2rem}
    .feed-invites-empty p{margin:0;color:#bcdad4;max-width:420px}
    button:focus-visible,a:focus-visible{outline:2px solid #61edce;outline-offset:2px}
  `]
})
export class FeedInvitesComponent implements OnInit, OnDestroy {
  /** On the «Convites e pedidos» page: every row, an empty state, nothing to hide. */
  @Input() page = false;
  rows: Row[] = [];
  loaded = false;
  busy: string | null = null;
  notice = '';
  error = '';
  private hidden = new Set<string>();
  private sub?: Subscription;
  private readonly inbox = inject(InvitesInboxService);
  private readonly privacy = inject(ProfilePrivacyService, { optional: true });

  constructor(private readonly sessions: SessionService,
              private readonly communities: CommunityGroupsService,
              private readonly cdr: ChangeDetectorRef) {}

  invitedBy(user: string): string { return t('Convidado por @{{a}}', { a: user }); }
  communityInviteBy(user: string): string { return t('Convite para a comunidade · @{{a}}', { a: user }); }
  followRequestBy(user: string): string { return t('@{{a}} pediu para te seguir', { a: user }); }
  seeAll(n: number): string { return t('Ver todos os convites ({{n}})', { n }); }

  get visible(): Row[] { return this.page ? this.rows : this.rows.filter(r => !this.hidden.has(r.key)); }
  get shown(): Row[] { return this.page ? this.visible : this.visible.slice(0, 5); }

  ngOnInit(): void {
    try { this.hidden = new Set(JSON.parse(sessionStorage.getItem(HIDDEN_KEY) || '[]')); } catch { this.hidden = new Set(); }
    this.sub = this.inbox.load().subscribe(rows => {
      this.rows = rows;
      this.loaded = true;
      this.cdr.markForCheck();
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  answer(row: Row, accept: boolean): void {
    if (this.busy !== null) return;
    this.busy = row.key;
    this.error = '';
    this.notice = '';
    let call: Observable<string>;
    if (row.kind === 'game') {
      call = accept
        ? this.sessions.acceptInvite(row.invite.sessionId, row.invite.id).pipe(map(r =>
            r && 'state' in r && r.state === 'WAITLISTED' ? t('Convite aceite. Ficaste na lista de espera.') : t('Convite aceite. Estás no jogo!')))
        : this.sessions.declineInvite(row.invite.sessionId, row.invite.id).pipe(map(() => t('Convite recusado.')));
    } else if (row.kind === 'follow') {
      if (!this.privacy) { this.busy = null; return; }
      const who = row.request.username;
      call = this.privacy.decide(row.request.id, accept).pipe(map(() =>
        accept ? t('@{{a}} já te pode seguir.', { a: who }) : t('Pedido recusado.')));
    } else {
      const name = row.invite.communityName;
      call = accept
        ? this.communities.acceptInvite(row.invite.id).pipe(map(() => t('Entraste na comunidade {{c}}.', { c: name })))
        : this.communities.rejectInvite(row.invite.id).pipe(map(() => t('Convite recusado.')));
    }
    call.pipe(timeout(10_000), finalize(() => { this.busy = null; this.cdr.markForCheck(); })).subscribe({
      next: message => {
        this.rows = this.rows.filter(r => r.key !== row.key);
        this.notice = message;
        this.inbox.notifyChanged();
      },
      error: () => { this.error = t('Não foi possível responder. Tenta novamente.'); }
    });
  }

  hide(row: Row): void {
    this.hidden.add(row.key);
    try { sessionStorage.setItem(HIDDEN_KEY, JSON.stringify([...this.hidden])); } catch { /* storage unavailable */ }
    this.rows = [...this.rows];
  }
}
