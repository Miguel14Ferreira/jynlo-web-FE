import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { CommunityService } from '../../services/community.service';
import { PrivateGroupService } from '../../services/private-group.service';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';

export interface DetailsMember { username: string | null; fullName: string | null; photo: string | null; }
export interface DetailsFile { key: string; name: string; mime: string; ref: unknown; /** Loaded object URL (images and voice notes). */ preview?: string | null; }

/**
 * «Detalhes» of a conversation, like Instagram / WhatsApp (and the same as the app): click the name at the top.
 * Photo and name, quick actions (profile, search, mute, call), members, shared files, and at the bottom
 * the rarely used options: block and report (private chats) or leave (private groups).
 */
@Component({
  selector: 'app-conversation-details-panel',
  standalone: true,
  imports: [FormsModule, TranslatePipe, JyIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cdp-backdrop" (click)="closed.emit()"></div>
    <aside class="cdp" role="dialog" aria-modal="true" [attr.aria-label]="'Detalhes' | t">
      <header class="cdp__top">
        <button type="button" class="cdp__close" (click)="closed.emit()" [attr.aria-label]="'Voltar à conversa' | t">←</button>
        <strong>{{ 'Detalhes' | t }}</strong>
      </header>
      <div class="cdp__body">
        <div class="cdp__hero">
          @if (avatarUrl && !avatarFailed) {
            <button type="button" class="cdp__avatar cdp__avatar--zoom" (click)="avatarZoom = true" [attr.aria-label]="'Ver foto' | t">
              <img [src]="avatarUrl" alt="" referrerpolicy="no-referrer" (error)="avatarFailed = true">
            </button>
          } @else {
            <span class="cdp__avatar" aria-hidden="true">
              @if (group) { <jy-icon name="ion:people-outline" [size]="44"></jy-icon> }
              @else { {{ (title || '?').charAt(0).toUpperCase() }} }
            </span>
          }
          @if (avatarZoom && avatarUrl) {
            <div class="cdp__zoom" role="dialog" aria-modal="true" [attr.aria-label]="title" (click)="avatarZoom = false" (keydown.escape)="avatarZoom = false" tabindex="-1">
              <img [src]="avatarUrl" [alt]="title" referrerpolicy="no-referrer">
              <button type="button" class="cdp__zoom-close" [attr.aria-label]="'Fechar' | t" (click)="avatarZoom = false">✕</button>
            </div>
          }
          <h2>{{ title }}</h2>
          @if (subtitle && gameId) {
            <button type="button" class="cdp__sub-link" (click)="openGame.emit(gameId)">
              <jy-icon name="ion:calendar-outline"></jy-icon> {{ subtitle }}</button>
          } @else if (subtitle) { <p>{{ subtitle }}</p> }
        </div>
        <div class="cdp__actions">
          @if (directUsername) {
            <button type="button" (click)="profile.emit(directUsername)"><span><jy-icon name="ion:person-outline"></jy-icon></span>{{ 'Perfil' | t }}</button>
          }
          @if (gameId) {
            <button type="button" class="cdp__game" (click)="openGame.emit(gameId)"><span><jy-icon name="ion:calendar-outline"></jy-icon></span>{{ 'Jogo' | t }}</button>
          }
          @if (canSearch) {
            <button type="button" (click)="search.emit()"><span><jy-icon name="ion:search-outline"></jy-icon></span>{{ 'Pesquisar' | t }}</button>
          }
          <button type="button" [disabled]="muteBusy" (click)="mute.emit()">
            <span><jy-icon [name]="muted ? 'ion:notifications-outline' : 'ion:notifications-off-outline'"></jy-icon></span>{{ (muted ? 'Ativar avisos' : 'Silenciar') | t }}</button>
          @if (canCall) {
            <button type="button" (click)="call.emit()"><span><jy-icon name="ion:call-outline"></jy-icon></span>{{ 'Ligar' | t }}</button>
          }
        </div>
        @if (muteError) { <p class="cdp__error" role="alert">{{ muteError }}</p> }
        <ng-content></ng-content>
        @if (members.length) {
          <section class="cdp__section">
            <h3>{{ 'Membros · {{n}}' | t:{ n: membersTotal || members.length } }}</h3>
            @for (m of members; track $index) {
              @if (m.username) {
                <div class="cdp__mrow">
                <button type="button" class="cdp__member" (click)="profile.emit(m.username)">
                  <span class="cdp__mavatar" aria-hidden="true">{{ (m.fullName || m.username).charAt(0).toUpperCase() }}
                    @if (m.photo) { <img [src]="m.photo" alt="" loading="lazy" (error)="$any($event.target).remove()"> }</span>
                  <span class="cdp__mtext"><strong>{{ m.fullName || m.username }}</strong><small>&#64;{{ m.username }}</small></span>
                </button>
                @if (removable.includes(m.username.toLowerCase())) {
                  <button type="button" class="cdp__mremove" (click)="removeMember.emit(m.username)"
                    [attr.aria-label]="('Remover membro: {{v}}' | t:{ v: m.fullName || m.username })">{{ 'Remover' | t }}</button>
                }
                </div>
              } @else {
                <div class="cdp__member">
                  <span class="cdp__mavatar" aria-hidden="true">{{ (m.fullName || '?').charAt(0).toUpperCase() }}</span>
                  <span class="cdp__mtext"><strong>{{ m.fullName }}</strong><small>{{ 'Sem conta' | t }}</small></span>
                </div>
              }
            }
          </section>
        }
        @if (files.length) {
          <section class="cdp__section">
            <h3>{{ 'Fotos e ficheiros' | t }}</h3>
            <!-- Like the app: photos as a grid (tap = full screen), voice notes play here, other files download. -->
            @if (images.length) {
              <div class="cdp__grid">
                @for (f of images; track f.key) {
                  <button type="button" class="cdp__thumb" (click)="openFile.emit(f.ref)" [attr.aria-label]="'Ver fotografia' | t">
                    @if (f.preview) { <img [src]="f.preview" alt="" loading="lazy"> }
                    @else { <jy-icon name="ion:image-outline" [size]="26"></jy-icon> }
                  </button>
                }
              </div>
            }
            @for (f of voices; track f.key) {
              @if (f.preview) {
                <div class="cdp__voice"><jy-icon name="ion:mic-outline"></jy-icon><audio controls preload="metadata" [src]="f.preview"></audio></div>
              } @else {
                <button type="button" class="cdp__file" (click)="openFile.emit(f.ref)">
                  <jy-icon name="ion:mic-outline"></jy-icon><span>{{ 'Mensagem de voz' | t }}</span><small>▶</small>
                </button>
              }
            }
            @for (f of documents; track f.key) {
              <button type="button" class="cdp__file" (click)="openFile.emit(f.ref)" [attr.title]="'Descarregar' | t">
                <jy-icon [name]="f.mime.startsWith('video/') ? 'ion:videocam-outline' : 'ion:document-outline'"></jy-icon>
                <span>{{ f.name }}</span><small>↓</small>
              </button>
            }
          </section>
        }
        @if (directUsername || privateGroupId) {
          <section class="cdp__section cdp__danger">
            @if (directUsername) {
              @if (blocked) { <p class="cdp__note">{{ 'Bloqueaste este utilizador. As mensagens estão desativadas.' | t }}</p> }
              @if (!askBlock) {
                <button type="button" [disabled]="busy || blocked === null" (click)="askBlock = true">
                  {{ (blocked ? 'Desbloquear {{v}}' : 'Bloquear {{v}}') | t:{ v: directUsername } }}</button>
              } @else {
                <div class="cdp__confirm">
                  <p>{{ (blocked ? 'Voltarás a permitir a comunicação com este utilizador.' : 'Esta pessoa deixará de poder trocar mensagens contigo.') | t }}</p>
                  <button type="button" class="cdp__confirm-yes" [disabled]="busy" (click)="toggleBlock()">{{ 'Confirmar' | t }}</button>
                  <button type="button" class="cdp__confirm-no" [disabled]="busy" (click)="askBlock = false">{{ 'Cancelar' | t }}</button>
                </div>
              }
              <button type="button" [disabled]="busy" (click)="reportOpen = !reportOpen; reportText = ''">
                {{ (reportOpen ? 'Cancelar denúncia' : 'Denunciar {{v}}') | t:{ v: directUsername } }}</button>
              @if (reportOpen) {
                <div class="cdp__report">
                  <label for="cdp-report">{{ 'Descreve o problema para a equipa Jynlo (até 1000 caracteres). Não incluas palavras-passe.' | t }}</label>
                  <textarea id="cdp-report" rows="4" maxlength="1000" [(ngModel)]="reportText"></textarea>
                  <button type="button" class="cdp__confirm-yes" [disabled]="busy || !reportText.trim()" (click)="sendReport()">
                    {{ (busy ? 'A enviar denúncia…' : 'Enviar denúncia') | t }}</button>
                </div>
              }
            }
            @if (privateGroupId) {
              @if (!askLeave) {
                <button type="button" [disabled]="busy" (click)="askLeave = true">{{ 'Sair do grupo' | t }}</button>
              } @else {
                <div class="cdp__confirm">
                  <p>{{ 'Deixas de ver as mensagens deste grupo.' | t }}</p>
                  <button type="button" class="cdp__confirm-yes" [disabled]="busy" (click)="leave()">{{ 'Sair' | t }}</button>
                  <button type="button" class="cdp__confirm-no" [disabled]="busy" (click)="askLeave = false">{{ 'Cancelar' | t }}</button>
                </div>
              }
            }
            @if (note) { <p class="cdp__note" role="status">{{ note }}</p> }
          </section>
        }
      </div>
    </aside>
  `,
  styles: [`
    .cdp__avatar--zoom { border:0; padding:0; cursor:zoom-in; }
    .cdp__zoom { position:fixed; inset:0; z-index:2000; background:rgba(0,0,0,.92); display:grid; place-items:center; cursor:zoom-out; }
    .cdp__zoom img { max-width:min(92vw, 720px); max-height:86vh; object-fit:contain; border-radius:12px; }
    .cdp__zoom-close { position:absolute; top:16px; right:16px; width:40px; height:40px; border-radius:50%; border:0; background:rgba(255,255,255,.12); color:#fff; font-size:18px; cursor:pointer; }
    :host { position:fixed; inset:0; z-index:1200; display:block; }
    .cdp-backdrop { position:absolute; inset:0; background:rgba(2,8,16,.55); }
    .cdp { position:absolute; top:0; right:0; bottom:0; width:min(460px,100vw); max-width:100vw; box-sizing:border-box; overflow-x:hidden; background:#07111f; color:#eef6f8;
      border-left:1px solid rgba(148,163,184,.16); display:flex; flex-direction:column; box-shadow:-18px 0 40px rgba(0,0,0,.35); }
    .cdp__top { display:flex; align-items:center; gap:.6rem; padding:.8rem 1rem; border-bottom:1px solid rgba(148,163,184,.12); }
    .cdp__top strong { font-size:1.05rem; }
    .cdp__close { width:40px; height:40px; border:0; border-radius:50%; background:transparent; color:inherit; font-size:1.3rem; cursor:pointer; }
    .cdp__close:hover { background:rgba(255,255,255,.06); }
    .cdp__body { overflow-y:auto; overflow-x:hidden; min-width:0; padding:1.2rem 1rem 2rem; display:grid; gap:1.1rem; align-content:start; }
    .cdp__hero { display:grid; justify-items:center; gap:.3rem; text-align:center; }
    .cdp__avatar { position:relative; width:112px; height:112px; border-radius:50%; overflow:hidden; display:grid; place-items:center;
      background:#0f2a36; color:#5ee6d4; font-size:2.6rem; font-weight:800; }
    .cdp__avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .cdp__hero h2 { margin:.5rem 0 0; font-size:1.4rem; overflow-wrap:anywhere; }
    .cdp__hero p { margin:0; color:#9fb3c2; }
    .cdp__sub-link { display:inline-flex; align-items:center; gap:.35rem; margin:0; padding:.2rem .55rem; border:0; border-radius:999px;
      background:transparent; color:#5ee6d4; font:inherit; font-weight:600; cursor:pointer; }
    .cdp__sub-link:hover { background:#12283c; text-decoration:underline; }
    .cdp__actions { display:flex; justify-content:center; flex-wrap:wrap; gap:.6rem; }
    .cdp__actions button { display:grid; justify-items:center; gap:.35rem; width:78px; border:0; background:transparent; color:inherit;
      font:inherit; font-size:.8rem; font-weight:700; cursor:pointer; }
    .cdp__actions button span { width:50px; height:50px; border-radius:50%; display:grid; place-items:center; color:#5ee6d4;
      background:#0d1c2d; border:1px solid rgba(148,163,184,.18); font-size:1.25rem; }
    .cdp__actions button:hover span { background:#12283c; }
    .cdp__actions button:disabled { opacity:.5; cursor:default; }
    .cdp__section { display:grid; gap:.35rem; padding:.85rem; border-radius:16px; background:#0d1c2d; }
    .cdp__section h3 { margin:0 0 .3rem; font-size:.95rem; }
    .cdp__member, .cdp__file { display:flex; align-items:center; gap:.7rem; min-height:48px; padding:.3rem .35rem; border:0; border-radius:12px;
      background:transparent; color:inherit; font:inherit; text-align:left; cursor:pointer; }
    .cdp__member:hover, .cdp__file:hover { background:rgba(94,230,212,.08); }
    .cdp__mavatar { position:relative; flex:0 0 40px; width:40px; height:40px; border-radius:50%; overflow:hidden; display:grid; place-items:center;
      background:#0f2a36; color:#5ee6d4; font-weight:800; }
    .cdp__mavatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .cdp__mtext { display:grid; min-width:0; }
    .cdp__mrow { display:flex; align-items:center; gap:.4rem; }
    .cdp__mrow .cdp__member { flex:1; min-width:0; }
    .cdp__mremove { border:1px solid rgba(148,163,184,.28); border-radius:10px; background:transparent; color:#fda4a4; font:inherit;
      font-size:.78rem; font-weight:700; padding:.35rem .6rem; cursor:pointer; }
    .cdp__mtext > * { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .cdp__mtext small { color:#9fb3c2; }
    .cdp__file span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cdp__file small { color:#5ee6d4; font-weight:800; }
    .cdp__grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px; margin-bottom:.3rem; }
    .cdp__thumb { aspect-ratio:1; border:0; border-radius:10px; overflow:hidden; padding:0; background:#0f2a36; color:#5ee6d4;
      display:grid; place-items:center; cursor:pointer; }
    .cdp__thumb img { width:100%; height:100%; object-fit:cover; display:block; }
    .cdp__voice { display:flex; align-items:center; gap:.6rem; min-height:48px; padding:.2rem .35rem; color:#5ee6d4; }
    .cdp__voice audio { flex:1; min-width:0; height:36px; }
    .cdp__danger > button { min-height:46px; border:0; border-radius:10px; background:transparent; color:#fda4a4; font:inherit; font-weight:700;
      text-align:left; padding:0 .4rem; cursor:pointer; }
    .cdp__danger > button:hover { background:rgba(248,113,113,.08); }
    .cdp__confirm, .cdp__report { display:grid; gap:.5rem; padding:.5rem .4rem; }
    .cdp__confirm p, .cdp__report label { margin:0; color:#c8d6df; font-size:.88rem; }
    .cdp__report textarea { width:100%; box-sizing:border-box; border-radius:12px; border:1px solid rgba(148,163,184,.25); background:#07111f;
      color:inherit; font:inherit; padding:.6rem; resize:vertical; }
    .cdp__confirm-yes { min-height:42px; border:0; border-radius:999px; background:#b42323; color:#fff; font:inherit; font-weight:800; cursor:pointer; }
    .cdp__confirm-no { min-height:42px; border:1px solid rgba(148,163,184,.3); border-radius:999px; background:transparent; color:inherit; font:inherit; font-weight:700; cursor:pointer; }
    .cdp__note, .cdp__error { margin:0; font-size:.85rem; color:#c8d6df; }
    .cdp__error { color:#fda4a4; }
    @media (max-width: 640px) { .cdp { border-left:0; } }
  `]
})
export class ConversationDetailsPanelComponent implements OnChanges, OnInit, OnDestroy {
  private readonly host = inject(ElementRef<HTMLElement>);
  private homeParent: Node | null = null;
  /**
   * The chat column has its own stacking/transform, which trapped this "full screen" panel inside it
   * (narrow, cut off on the right). Moving the element to <body> lets it take the real side of the screen.
   */
  ngOnInit(): void {
    const el = this.host.nativeElement as HTMLElement;
    if (typeof document === 'undefined' || el.parentNode === document.body) return;
    this.homeParent = el.parentNode;
    document.body.appendChild(el);
  }
  ngOnDestroy(): void {
    const el = this.host.nativeElement as HTMLElement;
    if (el.parentNode === document.body) el.remove();
    this.homeParent = null;
  }
  @Input() title = '';
  @Input() subtitle: string | null = null;
  @Input() avatarUrl: string | null = null;
  @Input() group = false;
  @Input() members: DetailsMember[] = [];
  @Input() membersTotal = 0;
  @Input() files: DetailsFile[] = [];
  get images(): DetailsFile[] { return this.files.filter(f => f.mime.startsWith('image/')).slice(0, 9); }
  get voices(): DetailsFile[] { return this.files.filter(f => f.mime.startsWith('audio/')).slice(0, 6); }
  get documents(): DetailsFile[] { return this.files.filter(f => !f.mime.startsWith('image/') && !f.mime.startsWith('audio/')).slice(0, 6); }
  @Input() muted = false;
  @Input() muteBusy = false;
  @Input() muteError = '';
  @Input() canCall = false;
  @Input() canSearch = true;
  /** Game chats only: opens the game's details page. */
  @Input() gameId: number | null = null;
  /** Private chat: enables profile, block and report. */
  @Input() directUsername: string | null = null;
  /** Private group: enables «Sair do grupo». */
  @Input() privateGroupId: number | null = null;
  @Input() me = '';
  /** Lower-case usernames the viewer may remove (group creator). */
  @Input() removable: string[] = [];
  avatarZoom = false;
  @Output() removeMember = new EventEmitter<string>();
  @Output() closed = new EventEmitter<void>();
  @Output() profile = new EventEmitter<string>();
  @Output() search = new EventEmitter<void>();
  @Output() mute = new EventEmitter<void>();
  @Output() call = new EventEmitter<void>();
  @Output() openGame = new EventEmitter<number>();
  @Output() openFile = new EventEmitter<unknown>();
  @Output() left = new EventEmitter<void>();

  private readonly community = inject(CommunityService);
  private readonly groups = inject(PrivateGroupService);
  private readonly cdr = inject(ChangeDetectorRef);
  avatarFailed = false;
  blocked: boolean | null = null;
  busy = false;
  askBlock = false;
  askLeave = false;
  reportOpen = false;
  reportText = '';
  note = '';

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['avatarUrl']) this.avatarFailed = false;
    if (changes['directUsername']) {
      this.blocked = null; this.askBlock = false; this.reportOpen = false; this.note = '';
      const user = this.directUsername;
      if (user) {
        this.community.userBlockStatus(user).pipe(timeout(10000)).subscribe({
          next: s => { if (this.directUsername === user) { this.blocked = !!(s as { blocked?: boolean }).blocked; this.cdr.markForCheck(); } },
          error: () => { if (this.directUsername === user) { this.blocked = false; this.cdr.markForCheck(); } }
        });
      }
    }
  }

  toggleBlock(): void {
    const user = this.directUsername;
    if (!user || this.busy || this.blocked === null) return;
    this.busy = true; this.note = '';
    const call = this.blocked ? this.community.unblockUser(user) : this.community.blockUser(user);
    call.pipe(timeout(10000), finalize(() => { this.busy = false; this.cdr.markForCheck(); })).subscribe({
      next: s => { this.blocked = !!(s as { blocked?: boolean })?.blocked; this.askBlock = false;
        this.note = t(this.blocked ? 'Utilizador bloqueado.' : 'Utilizador desbloqueado.'); },
      error: () => { this.note = t('Não foi possível concluir. Tenta novamente.'); }
    });
  }

  sendReport(): void {
    const user = this.directUsername, reason = this.reportText.trim();
    if (!user || !reason || this.busy) return;
    this.busy = true; this.note = '';
    this.community.reportUser(user, reason).pipe(timeout(10000), finalize(() => { this.busy = false; this.cdr.markForCheck(); })).subscribe({
      next: () => { this.reportOpen = false; this.reportText = ''; this.note = t('Denúncia enviada. A equipa Jynlo vai analisar.'); },
      error: () => { this.note = t('Não foi possível enviar a denúncia. Tenta novamente.'); }
    });
  }

  leave(): void {
    const id = this.privateGroupId;
    if (!id || !this.me || this.busy) return;
    this.busy = true; this.note = '';
    this.groups.removeMember(id, this.me).pipe(timeout(10000), finalize(() => { this.busy = false; this.cdr.markForCheck(); })).subscribe({
      next: () => { this.askLeave = false; this.left.emit(); },
      error: () => { this.note = t('Não foi possível sair do grupo. Tenta novamente.'); }
    });
  }
}
