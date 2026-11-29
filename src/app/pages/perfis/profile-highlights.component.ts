import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ProtectedMediaDirective } from '../../shared/protected-media.directive';
import { SocialStoriesService, HighlightSummary } from '../../services/social-stories.service';
import { SocialStory } from '../model/social-story';
import { ProfileStoryViewerComponent } from './profile-story-viewer.component';

/** "Destaques" on a profile: the author's Stories kept after 24 hours, opened in the Story viewer. */
@Component({
  selector: 'app-profile-highlights',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CommonModule, TranslatePipe, ProtectedMediaDirective, ProfileStoryViewerComponent],
  template: `
    @if (items.length) {
      <section class="phl" [attr.aria-label]="'Destaques' | t">
        <strong>{{ 'Destaques' | t }}</strong>
        <div class="phl-row">
          @for (h of items; track h.id) {
            <button type="button" class="phl-item" (click)="open(h)" [attr.aria-label]="'Ver destaque {{name}}' | t:{ name: h.title }">
              <span class="phl-ring">
                @if (h.coverUrl && !h.coverVideo) { <img [jynloProtectedSrc]="h.coverUrl" alt=""> } @else { <span>★</span> }
              </span>
              <small>{{ h.title }}</small>
            </button>
          }
        </div>
      </section>
    }
    @if (viewerStories.length) {
      <app-profile-story-viewer [stories]="viewerStories" [username]="username" (closed)="viewerStories = []"></app-profile-story-viewer>
    }`,
  styles: [`
    .phl{display:grid;gap:8px;margin:12px 0}
    .phl-row{display:flex;gap:14px;overflow-x:auto;padding-bottom:4px}
    .phl-item{display:grid;justify-items:center;gap:4px;width:76px;border:0;background:none;color:inherit;cursor:pointer}
    .phl-ring{width:64px;height:64px;border-radius:50%;border:2px solid #3DCDA5;overflow:hidden;display:grid;place-items:center;background:#0b2d36}
    .phl-ring img{width:100%;height:100%;object-fit:cover}.phl-ring span{color:#3DCDA5;font-size:1.6rem}
    .phl-item small{max-width:76px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
  `]
})
export class ProfileHighlightsComponent implements OnChanges {
  @Input({ required: true }) username = '';
  items: HighlightSummary[] = [];
  viewerStories: SocialStory[] = [];

  constructor(private readonly api: SocialStoriesService) {}

  ngOnChanges(): void {
    this.items = [];
    if (!this.username || typeof this.api?.profileHighlights !== 'function') return;
    const requested = this.username;
    this.api.profileHighlights(requested).pipe(timeout(10000)).subscribe({
      next: list => { if (requested === this.username) this.items = list; },
      error: () => this.items = []
    });
  }

  open(h: HighlightSummary): void {
    this.api.highlight(h.id).pipe(timeout(10000)).subscribe({
      next: detail => this.viewerStories = detail.stories || [],
      error: () => this.viewerStories = []
    });
  }
}
