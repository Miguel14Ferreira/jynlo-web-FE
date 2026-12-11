import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize, timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { FeedItem } from '../model/feed-item';
import { SocialFeedService } from '../../services/social-feed.service';
import { ShareSheetComponent } from './share-sheet.component';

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
  imports: [CommonModule, FormsModule, TranslatePipe, ShareSheetComponent],
  template: `
    <div class="pss">
      <button type="button" class="pss-btn" [class.pss-btn--on]="saved" [disabled]="busy" [attr.aria-pressed]="saved"
              (click)="toggleSaved()">{{ (saved ? (inSavedList ? 'Remover dos guardados' : '★ Guardado') : '☆ Guardar') | t }}</button>
      <button type="button" class="pss-btn" [attr.aria-expanded]="shareOpen" (click)="openShare()">↗ {{ 'Partilhar' | t }}</button>
    </div>
    @if (shareOpen && item.postId) {
      <app-share-sheet [message]="shareMessage()" [link]="shareLink()" (closed)="shareOpen = false"></app-share-sheet>
    }
    @if (notice) { <small class="pss-notice" role="status">{{ notice }}</small> }`,
  styles: [`
    :host{display:block}
    .pss{display:flex;gap:6px;flex-wrap:wrap}
    .pss-btn{min-height:34px;padding:0 12px;border-radius:17px;border:1px solid rgba(63,216,180,.35);background:transparent;color:inherit;font-weight:800;cursor:pointer}
    .pss-btn--on{background:rgba(61,205,165,.18);border-color:#3DCDA5}
    .pss-notice{display:block;margin-top:6px;opacity:.85}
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
  notice = '';

  constructor(private readonly feed: SocialFeedService) {}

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

  /** Opens the «Partilhar» sheet: several people, groups or communities at once, copy link or WhatsApp. */
  openShare(): void { this.shareOpen = true; this.notice = ''; }
  shareMessage(): string { return sharePostMessage(this.item); }
  shareLink(): string { return this.item.postId ? sharedPostUrl(this.item.postId) : ''; }

}
