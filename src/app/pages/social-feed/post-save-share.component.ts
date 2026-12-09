import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { FeedItem } from '../model/feed-item';
import { SocialFeedService } from '../../services/social-feed.service';
import { DirectChatService } from '../../services/direct-chat.service';

/** Message sent when a post is shared: who posted, a short excerpt and a link to their profile (same as the app). */
/** Link that opens the post itself (site: feed on that post; app: the post screen). */
export function sharedPostUrl(postId: number): string { return 'https://jynlosports.com/posts/' + postId; }
/** The post id inside a message that shares a Jynlo post, if any. */
export function readSharedPostId(text: string | null | undefined): number | null {
  const m = /https:\/\/jynlosports\.com\/posts\/(\d{1,12})(?![\d\w])/.exec(text || '');
  const id = m ? Number(m[1]) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function sharePostMessage(item: Pick<FeedItem, 'authorUsername' | 'authorDisplayName' | 'content'> & { postId?: number | null }): string {
  const excerpt = (item.content || '').trim().replace(/\s+/g, ' ');
  const short = excerpt.length > 140 ? excerpt.slice(0, 137) + '…' : excerpt;
  const who = item.authorDisplayName || ('@' + item.authorUsername);
  return (short ? `${who}: «${short}»` : `${who} publicou na Jynlo`)
    + '\n' + (item.postId ? sharedPostUrl(item.postId) : 'https://jynlosports.com/menu/profiles/' + encodeURIComponent(item.authorUsername));
}

/** "Guardar" and "Enviar por mensagem" for one post. */
@Component({
  selector: 'app-post-save-share',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <div class="pss">
      <button type="button" class="pss-btn" [class.pss-btn--on]="saved" [disabled]="busy" [attr.aria-pressed]="saved"
              (click)="toggleSaved()">{{ (saved ? (inSavedList ? 'Remover dos guardados' : '★ Guardado') : '☆ Guardar') | t }}</button>
      <button type="button" class="pss-btn" [attr.aria-expanded]="shareOpen" (click)="openShare()">{{ 'Enviar' | t }}</button>
    </div>
    @if (shareOpen) {
      <div class="pss-panel">
        <strong>{{ 'Enviar por mensagem' | t }}</strong>
        <div class="pss-row">
          <input [(ngModel)]="typed" maxlength="41" autocomplete="off" [placeholder]="'@utilizador' | t" [attr.aria-label]="'Utilizador a quem enviar' | t">
          <button type="button" class="pss-send" [disabled]="!!sending || !validTyped()" (click)="send(cleanTyped())">{{ 'Enviar' | t }}</button>
        </div>
        @if (cleanTyped().length === 1) { <small>{{ 'Escreve pelo menos 2 letras para pesquisar.' | t }}</small> }
        <small>{{ 'Conversas recentes' | t }}</small>
        @if (peers === null) { <small>{{ 'A carregar…' | t }}</small> }
        @else if (!peers.length) { <small>{{ 'Ainda não tens conversas.' | t }}</small> }
        @for (p of peers || []; track p) {
          <button type="button" class="pss-peer" [disabled]="!!sending" (click)="send(p)">&#64;{{ p }} <b>{{ sending === p ? ('A enviar…' | t) : ('Enviar' | t) }}</b></button>
        }
      </div>
    }
    @if (notice) { <small class="pss-notice" role="status">{{ notice }}</small> }`,
  styles: [`
    :host{display:block}
    .pss{display:flex;gap:6px;flex-wrap:wrap}
    .pss-btn{min-height:34px;padding:0 12px;border-radius:17px;border:1px solid rgba(63,216,180,.35);background:transparent;color:inherit;font-weight:800;cursor:pointer}
    .pss-btn--on{background:rgba(61,205,165,.18);border-color:#3DCDA5}
    .pss-panel{display:grid;gap:6px;margin-top:8px;padding:10px;border-radius:12px;border:1px solid rgba(63,216,180,.25)}
    .pss-row{display:flex;gap:6px}.pss-row input{flex:1;min-height:36px;border-radius:10px;padding:0 10px}
    .pss-send{min-height:36px;padding:0 14px;border-radius:18px;border:0;background:#3DCDA5;color:#04211b;font-weight:900;cursor:pointer}
    .pss-send:disabled{opacity:.5}
    .pss-peer{display:flex;justify-content:space-between;min-height:36px;padding:0 8px;border:0;border-bottom:1px solid rgba(63,216,180,.15);background:none;color:inherit;cursor:pointer;text-align:left}
    .pss-peer b{color:#3DCDA5}.pss-notice{display:block;margin-top:6px;opacity:.85}
  `]
})
export class PostSaveShareComponent {
  @Input({ required: true }) item!: FeedItem;
  /** In the «Guardados» list the button says what it does: remove it from there. */
  @Input() inSavedList = false;
  @Input() saved = false;
  @Output() savedChange = new EventEmitter<boolean>();
  busy = false;
  shareOpen = false;
  peers: string[] | null = null;
  typed = '';
  sending: string | null = null;
  notice = '';

  constructor(private readonly feed: SocialFeedService, private readonly chat: DirectChatService) {}

  cleanTyped(): string { return this.typed.trim().replace(/^@/, ''); }
  validTyped(): boolean { return /^[A-Za-z0-9_.-]{2,40}$/.test(this.cleanTyped()); }

  toggleSaved(): void {
    const id = this.item.postId;
    if (!id || this.busy) return;
    const next = !this.saved;
    this.busy = true; this.notice = '';
    this.feed.setSaved(id, next).pipe(timeout(10000), finalize(() => this.busy = false)).subscribe({
      next: () => {
        this.saved = next; this.savedChange.emit(next);
        this.notice = next ? appTranslate('Publicação guardada. Encontras em «Guardados» no topo do feed.') : appTranslate('Publicação tirada dos guardados.');
      },
      error: () => this.notice = appTranslate('Não foi possível guardar.')
    });
  }

  openShare(): void {
    this.shareOpen = !this.shareOpen;
    if (!this.shareOpen || this.peers !== null) return;
    this.chat.peers().pipe(timeout(10000)).subscribe({
      next: list => this.peers = (list || []).slice(0, 20),
      error: () => this.peers = []
    });
  }

  send(peer: string): void {
    if (!peer || this.sending) return;
    this.sending = peer; this.notice = '';
    this.chat.send(peer, sharePostMessage(this.item)).pipe(timeout(10000), finalize(() => this.sending = null)).subscribe({
      next: () => { this.shareOpen = false; this.typed = ''; this.notice = appTranslate('Publicação enviada a @{{user}}.', { user: peer }); },
      error: () => this.notice = appTranslate('Não foi possível enviar.')
    });
  }
}
