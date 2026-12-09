import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, Output, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Subscription, finalize, timeout } from 'rxjs';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';

export interface ProfileGameRow {
  sessionId: number; sport: string | null; gameDate: string | null; place: string | null; status: string | null;
  scoreA: number | null; scoreB: number | null; team: 'A' | 'B' | null; result: 'WIN' | 'DRAW' | 'LOSS' | null;
}
export interface ProfileGames { hidden: boolean; own: boolean; showGames: boolean; upcoming: ProfileGameRow[]; played: ProfileGameRow[]; }

/** «Jogos» on a profile: upcoming and played games; tapping one opens its summary (teams, players, result). */
@Component({
  selector: 'app-profile-games-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, TranslatePipe],
  template: `
    <div class="pg-overlay" (click)="closed.emit()">
      <section class="pg-dialog" role="dialog" aria-modal="true" [attr.aria-label]="'Jogos de @{{u}}' | t:{ u: username }" (click)="$event.stopPropagation()">
        <header class="pg-head">
          <h3>{{ 'Jogos de @{{u}}' | t:{ u: username } }}</h3>
          <button type="button" class="jynlo-action jynlo-action--neutral" (click)="closed.emit()" [attr.aria-label]="'Fechar' | t">×</button>
        </header>
        @if (data?.own) {
          <label class="pg-switch">
            <input type="checkbox" [checked]="data!.showGames" [disabled]="saving" (change)="toggleShow($any($event.target).checked)">
            <span>{{ 'Mostrar os meus jogos no perfil' | t }}</span>
          </label>
          @if (!data!.showGames) { <p class="pg-muted">{{ 'Só tu vês esta lista.' | t }}</p> }
        }
        @if (loading) {
          <p class="pg-muted" role="status">{{ 'A carregar…' | t }}</p>
        } @else if (error) {
          <p class="pg-muted" role="status">{{ error }}</p>
        } @else if (data?.hidden) {
          <p class="pg-muted">{{ 'Esta pessoa escolheu não mostrar os seus jogos.' | t }}</p>
        } @else if (data) {
          @if (data.upcoming.length) {
            <h4>{{ 'Próximos' | t }}</h4>
            @for (g of data.upcoming; track g.sessionId) {
              <a class="pg-row" [routerLink]="['/menu/events', g.sessionId]" (click)="closed.emit()">
                <span><strong>{{ g.sport || ('Jogo' | t) }}</strong>@if (g.place) { · {{ g.place }} }</span>
                <small>{{ g.gameDate | date:'dd/MM/yyyy · HH:mm' }}</small>
              </a>
            }
          }
          <h4>{{ 'Jogados' | t }}</h4>
          @for (g of data.played; track g.sessionId) {
            <a class="pg-row" [routerLink]="['/menu/events', g.sessionId]" (click)="closed.emit()">
              <span><strong>{{ g.sport || ('Jogo' | t) }}</strong>@if (g.place) { · {{ g.place }} }</span>
              <small>{{ g.gameDate | date:'dd/MM/yyyy' }}</small>
              @if (g.scoreA !== null && g.scoreB !== null) {
                <span class="pg-score" [class.pg-win]="g.result === 'WIN'" [class.pg-loss]="g.result === 'LOSS'">
                  {{ 'Equipa A' | t }} {{ g.scoreA }}–{{ g.scoreB }} {{ 'Equipa B' | t }}@if (resultLabel(g)) { · {{ resultLabel(g) }} }
                </span>
              } @else if (resultLabel(g)) {
                <span class="pg-score" [class.pg-win]="g.result === 'WIN'" [class.pg-loss]="g.result === 'LOSS'">{{ resultLabel(g) }}</span>
              }
            </a>
          } @empty {
            <p class="pg-muted">{{ 'Ainda não há jogos jogados.' | t }}</p>
          }
        }
      </section>
    </div>
  `,
  styles: [`
    .pg-overlay{position:fixed;inset:0;z-index:1100;background:rgba(0,8,18,.82);display:grid;place-items:center;padding:1rem}
    .pg-dialog{width:min(520px,100%);max-height:min(80vh,700px);overflow:auto;background:#0b2937;border:1px solid rgba(50,220,196,.32);border-radius:1rem;padding:1.25rem;color:#eefefa;box-shadow:0 18px 70px #0008}
    .pg-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:.6rem}
    .pg-head h3{margin:0}
    h4{margin:1rem 0 .4rem;font-size:.85rem;text-transform:uppercase;letter-spacing:.06em;color:#7fe3cf}
    .pg-row{display:grid;gap:.2rem;padding:.75rem .9rem;margin-bottom:.4rem;border-radius:.7rem;border:1px solid #ffffff25;color:#ecfffb;text-decoration:none}
    .pg-row:hover,.pg-row:focus-visible{border-color:#5ee6d0;outline:none}
    .pg-row small{color:#9fc3c9}
    .pg-score{font-weight:700;color:#d8ecef}
    .pg-win{color:#6ee7b7}.pg-loss{color:#fca5a5}
    .pg-muted{color:#9fc3c9;margin:.4rem 0}
    .pg-switch{display:flex;gap:.6rem;align-items:center;font-weight:700;cursor:pointer}
    .pg-switch input{width:1.1rem;height:1.1rem;accent-color:#2dd4bf}
  `]
})
export class ProfileGamesDialogComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) username!: string;
  @Output() closed = new EventEmitter<void>();
  data: ProfileGames | null = null;
  loading = false;
  saving = false;
  error = '';
  private readonly http = inject(HttpClient, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  private sub?: Subscription;

  ngOnChanges(): void {
    this.sub?.unsubscribe();
    if (!this.http || !this.username) return;
    this.loading = true;
    this.error = '';
    this.sub = this.http.get<ProfileGames>(environment.apiUrl + '/api/profile-games/' + encodeURIComponent(this.username))
      .pipe(timeout(15000), finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({ next: d => this.data = d, error: () => this.error = t('Não foi possível carregar os jogos.') });
  }

  resultLabel(g: ProfileGameRow): string {
    return g.result === 'WIN' ? t('Vitória') : g.result === 'LOSS' ? t('Derrota') : g.result === 'DRAW' ? t('Empate') : '';
  }

  toggleShow(show: boolean): void {
    if (!this.http || !this.data || this.saving) return;
    this.saving = true;
    this.http.put<{ show: boolean }>(environment.apiUrl + '/api/profile-games/me/visibility', { show })
      .pipe(timeout(15000), finalize(() => { this.saving = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: r => { if (this.data) this.data = { ...this.data, showGames: r.show }; },
        error: () => this.error = t('Não foi possível guardar. Tenta outra vez.')
      });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }
}
