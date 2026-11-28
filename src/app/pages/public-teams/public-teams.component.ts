import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Subscription, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { ProfileQuickViewService } from '../../services/profile-quick-view.service';

export interface PublicTeamPlayer { name: string; hasAccount: boolean; username?: string | null; photoUrl?: string | null; }

export interface PublicTeamsPage {
  sessionId: number; sport: string | null; gameDate: string | null; venueName: string | null; city: string | null;
  communityName: string | null;
  teamA: PublicTeamPlayer[]; teamB: PublicTeamPlayer[];
}

/** /equipas/:id?t=… — the two teams of a game, opened from the organiser's WhatsApp message (no account). */
@Component({
  selector: 'app-public-teams',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslatePipe, SportNamePipe],
  styleUrls: ['../public-tournament/public-tournament.component.css', './public-teams.component.css'],
  template: `
  <section class="pt-page">
    <div class="pt-shell">
      @if (loading) {
        <p class="pt-muted" role="status">{{ 'A carregar as equipas…' | t }}</p>
      } @else if (!page) {
        <div class="pt-card">
          <h1>{{ 'Equipas indisponíveis' | t }}</h1>
          <p class="pt-muted">{{ 'O link já não é válido ou as equipas ainda não foram confirmadas.' | t }}</p>
          <a routerLink="/home" class="pt-cta">{{ 'publicTournament.discover' | t }}</a>
        </div>
      } @else {
        <div class="pt-hero">
          <span class="pt-status is-live">{{ 'Equipas do jogo' | t }}</span>
          <h1>{{ page.sport ? (page.sport | sportName) : ('Jogo' | t) }}</h1>
          <p class="pt-muted">
            @if (page.gameDate) { {{ when(page.gameDate) }} }
            @if (page.venueName || page.city) { · {{ page.venueName || page.city }} }
          </p>
          @if (page.communityName) { <p class="pt-muted">{{ page.communityName }}</p> }
        </div>
        <div class="pteams">
          <div class="pt-card pteams__team">
            <h2><span class="pteams__dot pteams__dot--a" aria-hidden="true"></span>{{ 'Equipa A' | t }}</h2>
            <ul class="pteams__list">
              @for (p of page.teamA; track $index) {
                <li class="pteams__player" [class.is-clickable]="canOpen(p)">
                  @if (canOpen(p)) { <button type="button" class="pteams__open" (click)="open(p)"
                    [attr.aria-label]="('Ver perfil de' | t) + ' ' + p.name"></button> }
                  <span class="pteams__avatar" aria-hidden="true">
                    @if (p.photoUrl && !failed.has(p.photoUrl)) {
                      <img [src]="p.photoUrl" alt="" loading="lazy" referrerpolicy="no-referrer" (error)="failed.add(p.photoUrl)">
                    } @else { {{ initial(p.name) }} }
                  </span>
                  <span class="pteams__who">
                    <strong>{{ p.name }}</strong>
                    @if (p.username && p.name !== '@' + p.username) { <small>@{{ p.username }}</small> }
                  </span>
                </li>
              }
            </ul>
          </div>
          <div class="pt-card pteams__team">
            <h2><span class="pteams__dot pteams__dot--b" aria-hidden="true"></span>{{ 'Equipa B' | t }}</h2>
            <ul class="pteams__list">
              @for (p of page.teamB; track $index) {
                <li class="pteams__player" [class.is-clickable]="canOpen(p)">
                  @if (canOpen(p)) { <button type="button" class="pteams__open" (click)="open(p)"
                    [attr.aria-label]="('Ver perfil de' | t) + ' ' + p.name"></button> }
                  <span class="pteams__avatar" aria-hidden="true">
                    @if (p.photoUrl && !failed.has(p.photoUrl)) {
                      <img [src]="p.photoUrl" alt="" loading="lazy" referrerpolicy="no-referrer" (error)="failed.add(p.photoUrl)">
                    } @else { {{ initial(p.name) }} }
                  </span>
                  <span class="pteams__who">
                    <strong>{{ p.name }}</strong>
                    @if (p.username && p.name !== '@' + p.username) { <small>@{{ p.username }}</small> }
                  </span>
                </li>
              }
            </ul>
          </div>
        </div>
        <div class="pt-card pt-join">
          <h2>{{ 'publicTournament.joinTitle' | t }}</h2>
          <p class="pt-muted">{{ 'publicTournament.joinText' | t }}</p>
          <a routerLink="/login/registerNewUser" class="pt-cta">{{ 'publicTournament.joinCta' | t }}</a>
        </div>
      }
    </div>
  </section>`
})
export class PublicTeamsComponent implements OnInit, OnDestroy {
  page: PublicTeamsPage | null = null;
  readonly failed = new Set<string>();

  /** Signed-in visitors can open the player's profile card, like in the rest of Jynlo. */
  canOpen(p: PublicTeamPlayer): boolean {
    if (!p.username) return false;
    try { return !!localStorage.getItem('t'); } catch { return false; }
  }

  open(p: PublicTeamPlayer): void { if (p.username) this.quick.open(p.username); }

  initial(name: string): string { return (name || '?').replace(/^@/, '').charAt(0).toUpperCase(); }
  loading = true;
  private sub?: Subscription;

  constructor(private readonly route: ActivatedRoute, private readonly http: HttpClient,
              private readonly title: Title, private readonly cdr: ChangeDetectorRef,
              private readonly quick: ProfileQuickViewService) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const token = this.route.snapshot.queryParamMap.get('t') ?? '';
    if (!Number.isSafeInteger(id) || id <= 0 || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
      this.loading = false; return;
    }
    this.sub = this.http.get<PublicTeamsPage>(environment.apiUrl + '/api/public/sessions/' + id + '/teams',
      { params: new HttpParams().set('t', token) }).pipe(timeout(10000)).subscribe({
      next: page => {
        this.page = page; this.loading = false;
        this.title.setTitle(appTranslate('Equipas · Jynlo'));
        this.cdr.markForCheck();
      },
      error: () => { this.page = null; this.loading = false; this.cdr.markForCheck(); }
    });
  }

  /** Day and time in the visitor's language (Portuguese by default). */
  when(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    let lang = 'pt-PT';
    try { if (localStorage.getItem('d24-language') === 'en') lang = 'en-GB'; } catch { /* storage disabled */ }
    return date.toLocaleString(lang, { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }
}
