import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, OnInit, Output, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { CommunityService } from '../../services/community.service';

export type SuggestionReason = 'PLAYED_TOGETHER' | 'COMMUNITY' | 'MUTUAL_FRIEND' | 'FOLLOWED_BY' | 'NEARBY_SPORT' | 'NEW_ON_JYNLO' | 'SUGGESTED';

export interface PeopleSuggestion {
  /** Set here after «Seguir +»: public profiles are followed at once. */
  followed?: boolean;
  username: string;
  fullName: string | null;
  nickname: string | null;
  profilePicUrl: string | null;
  reason: SuggestionReason;
  detail: string | null;
  count: number;
  requestSent: boolean;
}

/** The grey line under each name, like Instagram's "Seguido/a por …". */
export function suggestionReasonText(s: PeopleSuggestion): string {
  const n = Math.max(1, s.count || 1);
  const d = s.detail || '';
  switch (s.reason) {
    case 'PLAYED_TOGETHER':
      return n > 1 ? t('Jogaram juntos {{n}} vezes', { n }) : d ? t('Jogaram juntos a {{d}}', { d }) : t('Já jogaram juntos');
    case 'COMMUNITY':
      return n > 1 ? t('Está em {{n}} comunidades contigo', { n }) : t('Também está na comunidade {{c}}', { c: d });
    case 'MUTUAL_FRIEND':
      return n > 1 ? t('Contacto de @{{a}} e mais {{n}}', { a: d, n: n - 1 }) : t('Contacto de @{{a}}', { a: d });
    case 'FOLLOWED_BY':
      return n > 1 ? t('Seguido por @{{a}} e mais {{n}}', { a: d, n: n - 1 }) : t('Seguido por @{{a}}', { a: d });
    case 'NEARBY_SPORT':
      return t('Joga {{s}} perto de ti', { s: d.toLowerCase() });
    case 'NEW_ON_JYNLO':
      return t('Novo na Jynlo');
    case 'SUGGESTED':
      return t('Sugestão para ti');
    default:
      return t('Sugestões para ti');
  }
}

@Component({
  selector: 'app-people-suggestions',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ps" [attr.aria-label]="'Sugestões para ti' | t">
      @if (loading) {
        <p class="ps__state" role="status">{{ 'A carregar sugestões…' | t }}</p>
      } @else if (error) {
        <div class="ps__state" role="alert">
          <span>{{ 'Não foi possível carregar as sugestões.' | t }}</span>
          <button type="button" class="ps__ghost" (click)="load()">{{ 'Tentar novamente' | t }}</button>
        </div>
      } @else if (!items.length) {
        <div class="ps__state">
          <strong>{{ 'Ainda não temos sugestões para ti.' | t }}</strong>
          <span>{{ 'Joga, entra em comunidades ou segue pessoas e as sugestões aparecem aqui.' | t }}</span>
          <button type="button" class="ps__ghost" (click)="searchRequested()">{{ 'Procurar pessoas' | t }}</button>
        </div>
      } @else {
        <ul class="ps__list">
          @for (s of items; track s.username) {
            <li class="ps__row">
              <a class="ps__who" [routerLink]="['/menu/profiles', s.username]" [queryParams]="{ from: 'people' }">
                <span class="ps__avatar" aria-hidden="true">
                  @if (s.profilePicUrl) { <img [src]="s.profilePicUrl" alt="" loading="lazy"> }
                  @else { <span>{{ s.username.charAt(0).toUpperCase() }}</span> }
                </span>
                <span class="ps__text">
                  <strong>{{ s.username }}</strong>
                  @if (s.nickname || s.fullName) { <span>{{ s.nickname || s.fullName }}</span> }
                  <small>{{ reason(s) }}</small>
                </span>
              </a>
              <button type="button" class="ps__add" [class.ps__add--sent]="s.followed || s.requestSent"
                      [disabled]="s.followed || s.requestSent || busy.has(s.username)" (click)="add(s)">
                {{ (s.followed ? 'A seguir ✓' : s.requestSent ? 'Pedido enviado ✓' : busy.has(s.username) ? 'A enviar…' : 'Seguir +') | t }}
              </button>
              <button type="button" class="ps__dismiss" [disabled]="busy.has(s.username)"
                      [attr.aria-label]="('Não me interessa: @{{u}}' | t:{ u: s.username })"
                      [title]="'Não me interessa' | t" (click)="dismiss(s)">✕</button>
            </li>
          }
        </ul>
        @if (actionError) { <p class="ps__error" role="alert">{{ actionError }}</p> }
      }
    </section>
  `,
  styles: [`
    .ps { display:grid; gap:.75rem; }
    .ps__state { display:grid; gap:.55rem; justify-items:start; padding:1.1rem 1.2rem; border-radius:16px;
      border:1px solid rgba(43,200,201,.28); background:rgba(10,51,67,.7); color:#cfe7ea; margin:0; }
    .ps__state strong { color:#f2fffc; }
    .ps__list { list-style:none; margin:0; padding:0; display:grid; gap:.5rem; }
    .ps__row { display:flex; align-items:center; gap:.75rem; padding:.7rem .9rem; border-radius:16px;
      border:1px solid rgba(43,200,201,.24); background:linear-gradient(140deg,rgba(10,51,67,.92),rgba(5,31,47,.96)); }
    .ps__who { flex:1; min-width:0; display:flex; align-items:center; gap:.8rem; color:inherit; text-decoration:none; }
    .ps__who:hover strong, .ps__who:focus-visible strong { text-decoration:underline; }
    .ps__avatar { flex:none; width:48px; height:48px; border-radius:50%; overflow:hidden; display:grid; place-items:center;
      background:#0d4a55; color:#9ff5dc; font-weight:900; border:1px solid rgba(98,230,196,.35); }
    .ps__avatar img { width:100%; height:100%; object-fit:cover; }
    .ps__text { min-width:0; display:grid; gap:1px; }
    .ps__text strong { color:#f2fffc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ps__text span { color:#c5dfe2; font-size:.92rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ps__text small { color:#8fb5bb; font-size:.82rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ps__add { flex:none; min-height:38px; min-width:112px; padding:0 1rem; border-radius:10px; border:0; cursor:pointer;
      background:#2ee6c5; color:#032126; font-weight:800; }
    .ps__add--sent { background:rgba(255,255,255,.08); color:#cfe7ea; border:1px solid rgba(255,255,255,.18); }
    .ps__add:disabled { cursor:default; }
    .ps__dismiss { flex:none; width:36px; height:36px; border-radius:50%; border:0; background:transparent; color:#8fb5bb;
      cursor:pointer; font-size:1rem; }
    .ps__dismiss:hover, .ps__dismiss:focus-visible { background:rgba(255,255,255,.08); color:#f2fffc; }
    .ps__ghost { min-height:38px; padding:0 1rem; border-radius:10px; border:1px solid rgba(98,230,196,.4);
      background:transparent; color:#9ff5dc; font-weight:800; cursor:pointer; }
    .ps__error { margin:0; color:#ffb4b4; }
    @media (max-width:560px) { .ps__add { min-width:0; padding:0 .8rem; } .ps__avatar { width:42px; height:42px; } }
  `]
})
export class PeopleSuggestionsComponent implements OnInit {
  items: PeopleSuggestion[] = [];
  loading = true;
  error = false;
  actionError = '';
  readonly busy = new Set<string>();
  /** Asks the page to switch to the search tab. */
  @Output() searchRequest = new EventEmitter<void>();

  private readonly http = inject(HttpClient);
  private readonly community = inject(CommunityService);
  private readonly cdr = inject(ChangeDetectorRef);

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.error = false;
    this.http.get<PeopleSuggestion[]>(environment.apiUrl + '/api/people/suggestions?limit=30')
      .pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: list => this.items = Array.isArray(list) ? list : [],
        error: () => this.error = true
      });
  }

  reason(s: PeopleSuggestion): string { return suggestionReasonText(s); }

  add(s: PeopleSuggestion): void {
    if (s.followed || s.requestSent || this.busy.has(s.username)) return;
    this.actionError = '';
    this.busy.add(s.username);
    // Public profiles are followed at once; private ones get a follow request.
    this.http.post<{ followedByMe?: boolean; requestPending?: boolean }>(environment.apiUrl + '/api/follows/' + encodeURIComponent(s.username), null)
      .pipe(finalize(() => { this.busy.delete(s.username); this.cdr.markForCheck(); }))
      .subscribe({
        next: r => { if (r?.followedByMe) s.followed = true; else s.requestSent = true; },
        error: () => this.actionError = t('Não foi possível enviar o pedido a @{{u}}. Tenta novamente.', { u: s.username })
      });
  }

  dismiss(s: PeopleSuggestion): void {
    if (this.busy.has(s.username)) return;
    this.actionError = '';
    const before = this.items;
    this.items = this.items.filter(x => x.username !== s.username);
    this.http.post(environment.apiUrl + '/api/people/suggestions/' + encodeURIComponent(s.username) + '/dismiss', {})
      .subscribe({
        error: () => {
          this.items = before;
          this.actionError = t('Não foi possível tirar a sugestão. Tenta novamente.');
          this.cdr.markForCheck();
        }
      });
  }

  searchRequested(): void { this.searchRequest.emit(); }
}
