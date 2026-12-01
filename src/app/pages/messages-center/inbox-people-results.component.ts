import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, inject } from '@angular/core';
import { Subscription, finalize } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { CommunityService } from '../../services/community.service';
import { MessageRequestsService } from '../../services/message-requests.service';
import { playerAvatarInitials, playerAvatarUrl } from '../../shared/player-avatar';
import { MESSAGE_BLOCK_REASONS } from '../../shared/message-requests/profile-message-action.component';
import { environment } from 'src/environment/environment';
import type { CommunityProfile } from '../model/community-profile';

/**
 * "Mais contas" under the inbox search: other Jynlo people matching the search, so a conversation can be
 * started without opening their profile. Friends open the chat; anyone else gets a message request.
 */
@Component({
  selector: 'app-inbox-people-results',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (term.trim().length >= 2) {
      <section class="ipr" aria-labelledby="ipr-title">
        <h3 id="ipr-title">{{ 'Mais contas' | t }}</h3>
        @if (loading && !people.length) { <p class="ipr__muted" role="status">{{ 'A procurar…' | t }}</p> }
        @if (!loading && !people.length) { <p class="ipr__muted">{{ 'Ninguém na Jynlo com esse nome.' | t }}</p> }
        @for (p of people; track p.username) {
          <button type="button" class="ipr__person" [disabled]="busy === p.username" (click)="open(p)">
            <span class="ipr__avatar" aria-hidden="true">
              <span>{{ initials(p) }}</span>
              @if (photo(p); as src) { <img [src]="src" alt="" loading="lazy" (error)="$any($event.target).remove()"> }
            </span>
            <span class="ipr__text">
              <strong>{{ p.fullName || p.username }}</strong>
              <span>&#64;{{ p.username }}</span>
              @if (context(p); as c) { <span class="ipr__muted">{{ c }}</span> }
            </span>
          </button>
          @if (notes[p.username]; as n) { <p class="ipr__note" role="status">{{ n }}</p> }
        }
      </section>
    }
  `,
  styles: [`
    .ipr { display:grid; gap:.15rem; padding:.4rem .6rem .8rem; }
    .ipr h3 { margin:.4rem .2rem; font-size:.95rem; }
    .ipr__person { display:flex; align-items:center; gap:.7rem; min-height:56px; padding:.4rem; border:0; border-radius:12px;
      background:transparent; color:inherit; font:inherit; text-align:left; cursor:pointer; }
    .ipr__person:hover, .ipr__person:focus-visible { background:rgba(98,230,196,.09); }
    .ipr__avatar { position:relative; flex:0 0 44px; width:44px; height:44px; border-radius:50%; overflow:hidden;
      display:grid; place-items:center; background:#0f4050; color:#bff5e6; font-weight:800; }
    .ipr__avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .ipr__text { display:grid; min-width:0; }
    .ipr__text > * { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .ipr__text span { font-size:.82rem; color:#b9d4d6; }
    .ipr__muted { color:#8fb3b8 !important; }
    .ipr__note { margin:0 .5rem .3rem 3.6rem; font-size:.8rem; color:#fcd34d; }
  `]
})
export class InboxPeopleResultsComponent implements OnChanges, OnDestroy {
  @Input() term = '';
  /** People who already have a conversation in the list above (not repeated here). */
  @Input() exclude: string[] = [];
  @Input() me = '';
  /** A friend: open the direct conversation. */
  @Output() openDirect = new EventEmitter<string>();
  /** Not a friend yet: open the message-request composer. */
  @Output() compose = new EventEmitter<string>();

  private readonly profiles = inject(CommunityService);
  private readonly requests = inject(MessageRequestsService);
  private readonly cdr = inject(ChangeDetectorRef);
  people: CommunityProfile[] = [];
  loading = false;
  busy = '';
  notes: Record<string, string> = {};
  private timer?: ReturnType<typeof setTimeout>;
  private sub?: Subscription;

  ngOnChanges(changes: SimpleChanges): void {
    // The parent rebuilds "exclude" on every check; only a new search term starts a new search.
    if (!changes['term']) {
      if (changes['exclude'] && this.people.length) {
        const skip = new Set(this.exclude.map(u => u.toLowerCase()));
        const kept = this.people.filter(p => !skip.has(p.username.toLowerCase()));
        if (kept.length !== this.people.length) { this.people = kept; this.cdr.markForCheck(); }
      }
      return;
    }
    if ((changes['term'].previousValue ?? '').trim() === this.term.trim() && !changes['term'].firstChange) return;
    if (this.timer) clearTimeout(this.timer);
    this.sub?.unsubscribe();
    const term = this.term.trim();
    if (term.length < 2) { this.people = []; this.loading = false; this.cdr.markForCheck(); return; }
    this.loading = true;
    this.timer = setTimeout(() => {
      this.sub = this.profiles.searchProfiles(term).pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); })).subscribe({
        next: list => { this.people = rankPeople(list, term, this.exclude, this.me).slice(0, 8); },
        error: () => { this.people = []; }
      });
    }, 300);
  }
  ngOnDestroy(): void { if (this.timer) clearTimeout(this.timer); this.sub?.unsubscribe(); }

  initials(p: CommunityProfile): string { return playerAvatarInitials(p.fullName || p.username); }
  photo(p: CommunityProfile): string | null { return playerAvatarUrl(p.profilePicUrl, environment.apiUrl); }
  context(p: CommunityProfile): string {
    const sports = (p.favoriteSports || '').split(/[;,]/).map(s => s.trim()).filter(Boolean).slice(0, 2).join(', ');
    return [p.location, sports].filter(Boolean).join(' · ');
  }

  open(p: CommunityProfile): void {
    if (this.busy) return;
    this.busy = p.username;
    this.notes = { ...this.notes, [p.username]: '' };
    this.requests.availability(p.username).pipe(finalize(() => { this.busy = ''; this.cdr.markForCheck(); })).subscribe({
      next: a => {
        if (a.mode === 'DIRECT') this.openDirect.emit(p.username);
        else if (a.mode === 'NOT_ALLOWED') this.notes = { ...this.notes, [p.username]: t(MESSAGE_BLOCK_REASONS[a.reason || ''] || 'Não é possível enviar mensagens a esta pessoa.') };
        else this.compose.emit(p.username);
      },
      error: () => { this.notes = { ...this.notes, [p.username]: t('Não foi possível verificar. Tenta novamente.') }; }
    });
  }
}

/** Best matches first: username starts with the term, then name starts with it, then the rest; never yourself or someone already listed. */
export function rankPeople(list: CommunityProfile[], term: string, exclude: string[], me: string): CommunityProfile[] {
  const q = term.trim().toLowerCase().replace(/^@/, '');
  const skip = new Set([...exclude, me].filter(Boolean).map(u => u.toLowerCase()));
  const score = (p: CommunityProfile) => {
    const u = p.username.toLowerCase(), n = (p.fullName || '').toLowerCase();
    return u === q ? 0 : u.startsWith(q) ? 1 : n.startsWith(q) || n.split(/\s+/).some(w => w.startsWith(q)) ? 2 : 3;
  };
  return (list || []).filter(p => p.username && !skip.has(p.username.toLowerCase()))
    .map((p, i) => ({ p, s: score(p), i })).sort((a, b) => a.s - b.s || a.i - b.i).map(x => x.p);
}
