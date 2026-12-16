import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { CommunityOpenGamesService } from '../../services/community-open-games.service';

/** «Nas tuas comunidades»: the next games of my communities that I am not in yet, however many players are missing. */
@Component({
  selector: 'app-community-open-games',
  standalone: true,
  imports: [AsyncPipe, DatePipe, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if ((service.games$ | async); as games) {
      @if (games.length) {
        <section class="community-open-games" data-test="community-open-games" [attr.aria-label]="'Nas tuas comunidades' | t">
          <header><h2>{{ 'Nas tuas comunidades' | t }}</h2><a routerLink="/menu/communities">{{ 'Ver comunidades' | t }}</a></header>
          <div class="community-open-games-row">
            @for (game of games; track game.id) {
              <a class="community-open-game" [routerLink]="['/menu/events', game.id]">
                <strong>{{ game.sport }}</strong>
                <span>{{ game.gameDate | date:'EEE d MMM, HH:mm' }}</span>
                <span>{{ game.city }} · {{ game.participantCount }}/{{ game.maxParticipants }}</span>
                <em>{{ 'Ver e entrar' | t }}</em>
              </a>
            }
          </div>
        </section>
      }
    }
  `,
  styles: [`
    :host{display:block}
    .community-open-games{display:grid;gap:10px;padding:16px;border-radius:20px;border:1px solid rgba(56,224,192,.3);background:rgba(10,32,38,.6);color:#f1fffc}
    header{display:flex;align-items:center;justify-content:space-between;gap:10px}
    h2{margin:0;font-size:1rem;font-weight:900}
    header a{color:#61edce;font-weight:800;text-decoration:none}
    .community-open-games-row{display:flex;gap:10px;overflow-x:auto;padding-bottom:4px}
    .community-open-game{flex:0 0 180px;display:grid;gap:3px;padding:12px;border-radius:16px;background:#0c3342;border:1px solid rgba(97,237,206,.22);color:inherit;text-decoration:none}
    .community-open-game span{color:#bcdad4;font-size:.86rem}
    .community-open-game em{margin-top:6px;font-style:normal;text-align:center;padding:6px;border-radius:12px;background:#61edce;color:#07211c;font-weight:900}
    .community-open-game:hover{border-color:#61edce}
    a:focus-visible{outline:2px solid #61edce;outline-offset:2px}
  `]
})
export class CommunityOpenGamesComponent implements OnInit {
  readonly service = inject(CommunityOpenGamesService);
  ngOnInit(): void { this.service.refresh(true); }
}
