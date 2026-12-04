import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { catchError, of, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { AuthenticationService } from '../../services/authethication.service';
import { JyIconComponent } from '../jy-icon/jy-icon.component';

export interface MyLeague {
  communityId: number; communityName: string; position: number; total: number; points: number;
  games: number; wins: number; gapAbove: number | null; aboveName: string | null;
}

/** «A tua liga»: the player's real position in one of their community tables. Renders nothing when there is none. */
@Component({
  selector: 'app-my-league-card',
  standalone: true,
  imports: [TranslatePipe, RouterLink, JyIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (league; as l) {
      <a class="ml" [routerLink]="['/menu/communities', l.communityId]"
         [attr.aria-label]="('A tua liga' | t) + ': ' + ('{{p}}.º de {{n}} em {{v}}' | t:{ p: l.position, n: l.total, v: l.communityName }) + '. ' + sub(l)">
        <span class="ml__top"><span class="ml__label">{{ 'A TUA LIGA' | t }}</span><span class="ml__community">{{ l.communityName }}</span></span>
        <span class="ml__row">
          <span class="ml__pos">{{ l.position }}.º<small> /{{ l.total }}</small></span>
          <span class="ml__stats"><strong>{{ l.points }}<small> {{ 'pts' | t }}</small></strong>
            <span>{{ l.games === 1 ? ('1 jogo' | t) : ('{{n}} jogos' | t:{ n: l.games }) }}</span></span>
        </span>
        <span class="ml__foot"><span class="ml__sub">{{ sub(l) }}</span><span class="ml__open">{{ 'Ver tabela' | t }}</span><jy-icon name="ion:chevron-forward" [size]="14"></jy-icon></span>
      </a>
    }
  `,
  styles: [`
    :host { display:block; }
    .ml { display:flex; flex-direction:column; gap:10px; padding:16px; border-radius:18px; background:#0d3340; color:#f6fcfe; text-decoration:none; }
    .ml:hover { background:#11404e; }
    .ml__top { display:flex; justify-content:space-between; align-items:center; gap:10px; }
    .ml__label { color:#5ce1d3; font-size:.7rem; font-weight:800; letter-spacing:.12em; }
    .ml__community { color:#a6c6cd; font-size:.82rem; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ml__row { display:flex; justify-content:space-between; align-items:flex-end; }
    .ml__pos { white-space:nowrap; font-size:2.75rem; line-height:1; font-weight:800; letter-spacing:-.04em; }
    .ml__pos small, .ml__stats small { color:#a6c6cd; font-size:1.1rem; font-weight:700; letter-spacing:0; }
    .ml__stats { display:flex; flex-direction:column; align-items:flex-end; gap:2px; }
    .ml__stats strong { font-size:1.5rem; line-height:1.1; font-weight:800; }
    .ml__stats small { font-size:.8rem; }
    .ml__stats span { color:#a6c6cd; font-size:.75rem; font-weight:600; }
    .ml__foot { display:flex; align-items:center; gap:4px; padding-top:10px; border-top:1px solid #123a45; color:#5ce1d3; }
    .ml__sub { flex:1; color:#ffb547; font-size:.82rem; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .ml__open { font-size:.82rem; font-weight:800; }
  `],
})
export class MyLeagueCardComponent implements OnInit {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(AuthenticationService, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  league: MyLeague | null = null;

  ngOnInit(): void {
    let loggedIn = false;
    try { loggedIn = !!this.auth?.isLoggedIn(); } catch { loggedIn = false; }
    if (!this.http || !loggedIn) return;
    this.http.get<MyLeague | null>(environment.apiUrl + '/api/communities/my-league').pipe(timeout(15000), catchError(() => of(null)))
      .subscribe(value => { this.league = value && value.position > 0 ? value : null; this.cdr.markForCheck(); });
  }

  sub(l: MyLeague): string {
    if (l.gapAbove == null) return appTranslate('Estás em 1.º lugar');
    if (l.gapAbove === 0) return appTranslate('Empatado com {{v}} em pontos', { v: l.aboveName || '' });
    if (l.gapAbove === 1) return appTranslate('A 1 ponto de {{v}}', { v: l.aboveName || '' });
    return appTranslate('A {{n}} pontos de {{v}}', { n: l.gapAbove, v: l.aboveName || '' });
  }
}
