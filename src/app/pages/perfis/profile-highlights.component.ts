import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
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
        <div class="phl-head"><strong>{{ 'Destaques' | t }}</strong>
          @if (canEdit) { <button type="button" class="phl-edit" (click)="editing = !editing">{{ (editing ? 'Concluir' : 'Editar') | t }}</button> }
        </div>
        <div class="phl-row">
          @for (h of items; track h.id) {
            <button type="button" class="phl-item" (click)="editing ? manage(h) : open(h)" [attr.aria-label]="'Ver destaque {{name}}' | t:{ name: h.title }">
              <span class="phl-ring">
                @if (h.coverUrl && !h.coverVideo) { <img [jynloProtectedSrc]="h.coverUrl" alt=""> } @else { <span>★</span> }
              </span>
              <small>{{ h.title }}</small>
            </button>
          }
        </div>
      </section>
    }
    @if (managing; as m) {
      <div class="phl-manage" role="dialog" [attr.aria-label]="'Editar destaque' | t">
        <header><strong>{{ m.title }}</strong><button type="button" (click)="managing = null" [attr.aria-label]="'Fechar' | t">×</button></header>
        @if (confirmDelete) {
          <p>{{ 'Apagar o destaque «{{name}}»? As Stories com mais de 24 horas deixam de existir.' | t:{ name: m.title } }}</p>
          <div class="phl-actions">
            <button type="button" class="phl-danger" [disabled]="busy" (click)="deleteHighlight(m.id)">{{ 'Apagar destaque' | t }}</button>
            <button type="button" [disabled]="busy" (click)="confirmDelete = false">{{ 'Cancelar' | t }}</button>
          </div>
        } @else {
          <div class="phl-grid">
            @for (s of managingStories; track s.id) {
              <figure>
                @if (!s.video) { <img [jynloProtectedSrc]="s.mediaUrl" alt=""> } @else { <span class="phl-video">▶</span> }
                <button type="button" [disabled]="busy" (click)="removeStory(m.id, s.id)">{{ 'Tirar' | t }}</button>
              </figure>
            }
          </div>
          <button type="button" class="phl-danger" [disabled]="busy" (click)="confirmDelete = true">{{ 'Apagar destaque' | t }}</button>
        }
        @if (error) { <small class="phl-error" role="alert">{{ error }}</small> }
      </div>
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
    .phl-head{display:flex;justify-content:space-between;align-items:center}
    .phl-edit{border:0;background:none;color:#3DCDA5;font-weight:800;cursor:pointer}
    .phl-manage{display:grid;gap:10px;padding:12px;border-radius:14px;border:1px solid rgba(63,216,180,.3);background:#0b2d36}
    .phl-manage header{display:flex;justify-content:space-between;align-items:center}
    .phl-manage header button{border:0;background:none;color:inherit;font-size:1.3rem;cursor:pointer}
    .phl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:8px}
    .phl-grid figure{margin:0;display:grid;gap:4px}.phl-grid img,.phl-video{width:100%;aspect-ratio:9/16;object-fit:cover;border-radius:8px;background:#020a10;display:grid;place-items:center}
    .phl-grid button,.phl-actions button{min-height:32px;border-radius:16px;border:1px solid rgba(63,216,180,.35);background:transparent;color:inherit;font-weight:800;cursor:pointer}
    .phl-actions{display:flex;gap:8px}.phl-danger{min-height:36px;border-radius:18px;border:0;background:#F2564B !important;color:#fff;font-weight:900;cursor:pointer}
    .phl-error{color:#ffb4a8}
    .phl-item small{max-width:76px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
  `]
})
export class ProfileHighlightsComponent implements OnChanges {
  @Input({ required: true }) username = '';
  @Input() canEdit = false;
  editing = false;
  managing: HighlightSummary | null = null;
  managingStories: SocialStory[] = [];
  confirmDelete = false;
  busy = false;
  error = '';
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

  manage(h: HighlightSummary): void {
    this.managing = h; this.managingStories = []; this.confirmDelete = false; this.error = '';
    this.api.highlight(h.id).pipe(timeout(10000)).subscribe({
      next: detail => this.managingStories = detail.stories || [],
      error: () => this.error = appTranslate('Não foi possível abrir o destaque.')
    });
  }

  removeStory(highlightId: number, storyId: number): void {
    this.busy = true; this.error = '';
    this.api.removeFromHighlight(highlightId, storyId).pipe(timeout(10000)).subscribe({
      next: () => {
        this.busy = false;
        this.managingStories = this.managingStories.filter(s => s.id !== storyId);
        if (!this.managingStories.length) { this.managing = null; }
        this.ngOnChanges();
      },
      error: () => { this.busy = false; this.error = appTranslate('Não foi possível tirar a Story.'); }
    });
  }

  deleteHighlight(id: number): void {
    this.busy = true; this.error = '';
    this.api.deleteHighlight(id).pipe(timeout(10000)).subscribe({
      next: () => { this.busy = false; this.managing = null; this.ngOnChanges(); },
      error: () => { this.busy = false; this.error = appTranslate('Não foi possível apagar o destaque.'); }
    });
  }

  open(h: HighlightSummary): void {
    this.api.highlight(h.id).pipe(timeout(10000)).subscribe({
      next: detail => this.viewerStories = detail.stories || [],
      error: () => this.viewerStories = []
    });
  }
}
