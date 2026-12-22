import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { catchError, of, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { AuthenticationService } from '../../services/authethication.service';

export interface MvpCandidate { username: string; name: string; profilePicUrl: string | null; }
export interface MvpVote {
  sessionId: number; sport: string | null; gameDate: string | null;
  status: 'UNAVAILABLE' | 'NOT_YET' | 'OPEN' | 'CLOSED'; closesAt: string | null;
  canVote: boolean; answered: boolean; myChoice: string | null;
  candidates: MvpCandidate[]; votes: number | null; winners: MvpCandidate[];
}

/**
 * Optional «Quem foi o MVP?» after a game, offered like a tip prompt: pick a player or «Agora não».
 * Without a sessionId (feed) it shows the latest game still waiting for this player's answer,
 * and hides once answered. With a sessionId (game page) it also shows the vote and the result.
 */
@Component({
  selector: 'app-mvp-vote-card',
  standalone: true,
  imports: [TranslatePipe, SportNamePipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (vote; as v) {
      @if (v.status === 'OPEN' && v.canVote && (!v.answered || changing)) {
        <section class="mvp" [attr.aria-label]="'Quem foi o MVP?' | t">
          <div class="mvp__head">
            <span class="mvp__kicker">{{ 'MVP · opcional' | t }}</span>
            <h2>{{ 'Quem foi o MVP?' | t }}</h2>
            @if (feed && v.sport) {
              <a class="mvp__game" [routerLink]="['/menu/events', v.sessionId]">{{ v.sport | sportName }}</a>
            }
            <p>{{ 'Escolhe quem se destacou. O resultado aparece quando a votação fechar.' | t }}</p>
          </div>
          <div class="mvp__players" role="group" [attr.aria-label]="'Jogadores' | t">
            @for (c of v.candidates; track c.username) {
              <button type="button" class="mvp__player" [class.is-picked]="v.myChoice === c.username"
                      [disabled]="busy" [attr.aria-pressed]="v.myChoice === c.username" (click)="pick(c)">
                @if (c.profilePicUrl) {
                  <img [src]="c.profilePicUrl" alt="" loading="lazy">
                } @else {
                  <span class="mvp__initial" aria-hidden="true">{{ initial(c) }}</span>
                }
                <span class="mvp__name">{{ c.name }}</span>
              </button>
            }
          </div>
          <div class="mvp__actions">
            @if (!v.answered) {
              <button type="button" class="mvp__later" [disabled]="busy" (click)="later()">{{ 'Agora não' | t }}</button>
            } @else {
              <button type="button" class="mvp__later" [disabled]="busy" (click)="changing = false">{{ 'Cancelar' | t }}</button>
            }
          </div>
          @if (error) { <p class="mvp__error" role="alert">{{ error }}</p> }
        </section>
      } @else if (!feed && v.status === 'OPEN' && v.canVote && v.answered) {
        <section class="mvp mvp--done" role="status">
          @if (v.myChoice) {
            <p>{{ 'Votaste em {{v}} para MVP. O resultado aparece quando a votação fechar.' | t:{ v: chosenName(v) } }}</p>
            <button type="button" class="mvp__later" (click)="changing = true">{{ 'Mudar voto' | t }}</button>
          } @else {
            <p>{{ 'Não votaste no MVP deste jogo.' | t }}</p>
            <button type="button" class="mvp__later" (click)="changing = true">{{ 'Votar agora' | t }}</button>
          }
        </section>
      } @else if (feed && thanked) {
        <section class="mvp mvp--done" role="status"><p>{{ 'Obrigado! O MVP aparece quando a votação fechar.' | t }}</p></section>
      } @else if (!feed && v.status === 'CLOSED' && v.winners.length) {
        <section class="mvp mvp--result" role="status">
          <span class="mvp__kicker">MVP</span>
          @if (v.winners.length === 1) {
            <strong>{{ v.winners[0].name }}</strong>
          } @else {
            <strong>{{ 'Empate entre {{v}}' | t:{ v: names(v.winners) } }}</strong>
          }
          <span class="mvp__votes">{{ v.votes === 1 ? ('1 voto' | t) : ('{{n}} votos' | t:{ n: v.votes }) }}</span>
        </section>
      }
    }
  `,
  styles: [`
    :host { display:block; }
    .mvp { display:flex; flex-direction:column; gap:12px; padding:16px; border-radius:18px; background:#0d3340; color:#f6fcfe; margin:12px 0; }
    .mvp__head h2 { margin:2px 0 4px; font-size:1.15rem; font-weight:800; }
    .mvp__head p { margin:0; color:#a6c6cd; font-size:.85rem; }
    .mvp__kicker { color:#5ce1d3; font-size:.7rem; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
    .mvp__game { display:inline-block; margin-bottom:4px; color:#ffb547; font-size:.82rem; font-weight:700; text-decoration:none; }
    .mvp__players { display:flex; gap:10px; overflow-x:auto; padding-bottom:4px; }
    .mvp__player { flex:0 0 auto; width:84px; display:flex; flex-direction:column; align-items:center; gap:6px; padding:10px 6px;
      border-radius:14px; border:1px solid #1c4552; background:#0a2a35; color:inherit; cursor:pointer; font:inherit; }
    .mvp__player:hover:not(:disabled) { border-color:#5ce1d3; }
    .mvp__player.is-picked { border-color:#5ce1d3; background:#11404e; }
    .mvp__player img, .mvp__initial { width:48px; height:48px; border-radius:50%; object-fit:cover; }
    .mvp__initial { display:flex; align-items:center; justify-content:center; background:#1c4552; font-weight:800; }
    .mvp__name { font-size:.78rem; font-weight:700; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:100%; }
    .mvp__actions { display:flex; justify-content:flex-end; }
    .mvp__later { background:none; border:none; color:#a6c6cd; font:inherit; font-weight:700; cursor:pointer; padding:6px 4px; }
    .mvp__later:hover { color:#f6fcfe; }
    .mvp__error { margin:0; color:#ff8a80; font-size:.85rem; }
    .mvp--done { flex-direction:row; align-items:center; justify-content:space-between; }
    .mvp--done p { margin:0; font-size:.88rem; }
    .mvp--result { flex-direction:row; align-items:center; gap:10px; }
    .mvp--result strong { flex:1; font-size:1rem; }
    .mvp__votes { color:#a6c6cd; font-size:.8rem; font-weight:600; }
  `],
})
export class MvpVoteCardComponent implements OnInit {
  /** Game page: that game. Without it (feed): the latest game waiting for this player's answer. */
  @Input() sessionId: number | null = null;

  private readonly http = inject(HttpClient, { optional: true });
  private readonly auth = inject(AuthenticationService, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);

  vote: MvpVote | null = null;
  busy = false;
  changing = false;
  thanked = false;
  error = '';

  get feed(): boolean { return this.sessionId == null; }

  ngOnInit(): void {
    let loggedIn = false;
    try { loggedIn = !!this.auth?.isLoggedIn(); } catch { loggedIn = false; }
    if (!this.http || !loggedIn) return;
    const url = this.feed
      ? environment.apiUrl + '/api/sessions/mvp/pending'
      : environment.apiUrl + '/api/sessions/' + this.sessionId + '/mvp';
    this.http.get<MvpVote | null>(url).pipe(timeout(15000), catchError(() => of(null)))
      .subscribe(value => { this.vote = value && value.status !== 'UNAVAILABLE' ? value : null; this.cdr.markForCheck(); });
  }

  pick(c: MvpCandidate): void { this.send('vote', { candidate: c.username }); }

  later(): void { this.send('skip', {}); }

  private send(action: 'vote' | 'skip', body: object): void {
    if (!this.http || !this.vote || this.busy) return;
    const id = this.vote.sessionId;
    this.busy = true;
    this.error = '';
    this.http.put<MvpVote>(environment.apiUrl + '/api/sessions/' + id + '/mvp/' + action, body).pipe(timeout(15000))
      .subscribe({
        next: value => {
          this.busy = false;
          this.changing = false;
          if (this.feed) {
            this.thanked = action === 'vote';
            if (!this.thanked) this.vote = null;
            else this.vote = value;
          } else {
            this.vote = value;
          }
          this.cdr.markForCheck();
        },
        error: () => {
          this.busy = false;
          this.error = appTranslate('Não foi possível guardar. Tenta outra vez.');
          this.cdr.markForCheck();
        },
      });
  }

  initial(c: MvpCandidate): string { return (c.name || c.username || '?').trim().charAt(0).toUpperCase(); }

  chosenName(v: MvpVote): string {
    return v.candidates.find(c => c.username === v.myChoice)?.name || v.myChoice || '';
  }

  names(list: MvpCandidate[]): string { return list.map(c => c.name).join(', '); }
}
