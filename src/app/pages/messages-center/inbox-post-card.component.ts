import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription, timeout } from 'rxjs';
import { FeedItem } from '../model/feed-item';
import { SocialFeedService } from '../../services/social-feed.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ProtectedMediaDirective } from '../../shared/protected-media.directive';

/**
 * A shared post inside a chat, like on Instagram: photo, author and the start
 * of the text, read from the feed API (never from the message), tap to open it.
 */
@Component({
  selector: 'app-inbox-post-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe, ProtectedMediaDirective],
  template: `
    @if (post) {
      <a class="post-card" [routerLink]="['/menu/feed']" [queryParams]="{ post: postId }"
         [attr.aria-label]="('Abrir a publicação de {{name}}' | t:{ name: post.authorDisplayName || ('@' + post.authorUsername) })">
        @if (post.imageUrl) { <img class="post-card-img" [jynloProtectedSrc]="post.imageUrl" alt=""> }
        <span class="post-card-body">
          <strong>{{ post.authorDisplayName || ('@' + post.authorUsername) }}</strong>
          @if (post.content) { <span class="post-card-text">{{ post.content }}</span> }
          <span class="post-card-open">{{ 'Ver publicação' | t }} ›</span>
        </span>
      </a>
    } @else if (unavailable) {
      <p class="post-card-gone">{{ 'Esta publicação já não está disponível.' | t }}</p>
    }
  `,
  styles: [`
    .post-card { display:flex; gap:10px; align-items:stretch; max-width:330px; margin-top:6px; padding:8px; border-radius:12px;
      border:1px solid #437a75; background:#123b44; color:inherit; text-decoration:none; }
    .post-card:hover, .post-card:focus-visible { border-color:#81f2c6; outline:none; }
    .post-card-img { flex:none; width:72px; height:72px; object-fit:cover; border-radius:8px; background:#0d2732; }
    .post-card-body { display:grid; gap:3px; min-width:0; align-content:center; }
    .post-card-body strong { color:#f1fffd; font-size:.9rem; }
    .post-card-text { color:#bbd2d9; font-size:.84rem; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
    .post-card-open { color:#81f2c6; font-size:.82rem; font-weight:700; }
    .post-card-gone { margin:6px 0 0; color:#9fb6bd; font-size:.82rem; font-style:italic; }
  `]
})
export class InboxPostCardComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) postId!: number;
  post: FeedItem | null = null;
  unavailable = false;
  private readonly feed = inject(SocialFeedService, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  private sub?: Subscription;

  ngOnChanges(): void {
    this.sub?.unsubscribe();
    this.post = null;
    this.unavailable = false;
    if (!this.feed || !this.postId) return;
    this.sub = this.feed.postById(this.postId).pipe(timeout(10000)).subscribe({
      next: post => { this.post = post; this.cdr.markForCheck(); },
      error: () => { this.unavailable = true; this.cdr.markForCheck(); }
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }
}
