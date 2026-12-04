import { ChangeDetectorRef, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, timeout } from 'rxjs';
import { SessionService, SessionTeamScoreSource, SessionTeamSuggestion } from '../../services/session.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';

/**
 * "Fazer equipas" in one place: balanced (from the group's results), random or by hand,
 * then confirm so every player sees them. Used on the game summary.
 */
@Component({
  selector: 'app-session-team-builder',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslatePipe],
  template: `
    <div class="team-builder">
      <div class="team-builder__modes">
        @if (balanceSupported) {
          <button type="button" class="jynlo-action" [class.jynlo-action--primary]="source === 'AUTO'" [class.jynlo-action--neutral]="source !== 'AUTO'"
            [disabled]="loading || confirming" (click)="generate('AUTO')">{{ 'Equilibrar' | t }}</button>
          <button type="button" class="jynlo-action" [class.jynlo-action--primary]="source === 'TOP_BOTTOM'" [class.jynlo-action--neutral]="source !== 'TOP_BOTTOM'"
            [disabled]="loading || confirming" (click)="generate('TOP_BOTTOM')">{{ topBottomLabel }}</button>
        }
        <button type="button" class="jynlo-action" [class.jynlo-action--primary]="source === 'RANDOM'" [class.jynlo-action--neutral]="source !== 'RANDOM'"
          [disabled]="loading || confirming" (click)="generate('RANDOM')">{{ 'Aleatórias' | t }}</button>
        <button type="button" class="jynlo-action" [class.jynlo-action--primary]="source === 'MANUAL'" [class.jynlo-action--neutral]="source !== 'MANUAL'"
          [disabled]="loading || confirming" (click)="generate('MANUAL')">{{ 'À mão' | t }}</button>
      </div>
      <p class="team-builder__hint">{{ (source === 'AUTO' ? 'A Jynlo divide os jogadores pelos resultados anteriores do grupo.'
        : source === 'TOP_BOTTOM' ? 'Os melhores da classificação contra os restantes.'
        : source === 'RANDOM' ? 'Sorteio sem classificação.' : 'Toca na seta para passar um jogador para a outra equipa.') | t }}</p>
      @if (missingPlayers > 0) {
        <p class="team-builder__hint">{{ 'Ainda faltam {{n}}. Quem entrar depois fica sem equipa até voltares a fazer as equipas.' | t:{ n: missingPlayers } }}</p>
      }
      @if (loading) { <p class="team-builder__hint" role="status">{{ 'A preparar as equipas…' | t }}</p> }
      @if (error) { <p class="team-builder__error" role="alert">{{ error }}</p> }

      @if (suggestion; as s) {
        <div class="team-builder__teams">
          @for (code of ['A', 'B']; track code) {
            <div class="team-builder__team">
              <h4><i [class.b]="code === 'B'"></i>{{ (code === 'A' ? 'Equipa A' : 'Equipa B') | t }}
                @if (source !== 'RANDOM' && source !== 'MANUAL') { <span>{{ (code === 'A' ? s.teamAScore : s.teamBScore) | number:'1.1-1' }}</span> }</h4>
              @for (p of (code === 'A' ? s.teamA : s.teamB); track p.username) {
                <div class="team-builder__player">
                  <span class="team-builder__names">
                    <strong>{{ p.displayName || p.username }}@if (!p.guest && p.displayName && p.displayName !== p.username) { <em class="team-builder__handle">{{ '@' + p.username }}</em> }</strong>
                    @if (source === 'AUTO' || source === 'FORM' || source === 'TOP_BOTTOM') {
                      <small>{{ p.statsAvailable ? ('{{games}} jogos · {{wins}} vitórias' | t:{ games: p.games, wins: p.wins }) : ('Sem histórico' | t) }}</small>
                    }
                  </span>
                  @if (source === 'MANUAL') {
                    <button type="button" class="team-builder__move" [disabled]="confirming"
                      (click)="move(p.username, $any(code))">{{ code === 'A' ? '→ B' : '← A' }}</button>
                  }
                </div>
              }
            </div>
          }
        </div>
        @if (source === 'MANUAL' && !balanced) {
          <p class="team-builder__error" role="status">{{ 'As equipas têm de ter o mesmo número de jogadores (ou diferir por um).' | t }}</p>
        }
        <div class="team-builder__actions">
          @if (source === 'RANDOM') {
            <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="loading || confirming" (click)="generate('RANDOM')">{{ 'Sortear novamente' | t }}</button>
          }
          <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="confirming || (source === 'MANUAL' && !balanced)"
            (click)="confirm()">{{ (confirming ? 'A confirmar…' : 'Confirmar equipas') | t }}</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .team-builder { display: grid; gap: 10px; }
    .team-builder__modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
    .team-builder__modes .jynlo-action { padding-inline: 8px; white-space: nowrap; font-size: .82rem; height: auto; min-height: 38px; }
    .team-builder__hint { margin: 0; color: #b6d6dd; font-size: .85rem; }
    .team-builder__error { margin: 0; color: #ffb4b4; font-size: .85rem; }
    .team-builder__teams { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .team-builder__team { display: grid; gap: 6px; align-content: start; padding: 8px; border: 1px solid rgba(96, 176, 182, .3); border-radius: 12px; }
    .team-builder__team h4 { margin: 0; display: flex; align-items: center; gap: 6px; font-size: .9rem; }
    .team-builder__team h4 i { width: 8px; height: 8px; border-radius: 50%; background: #2ce0c6; }
    .team-builder__team h4 i.b { background: #ffd166; }
    .team-builder__team h4 span { margin-left: auto; color: #7dd3fc; font-size: .8rem; }
    .team-builder__handle { font-style: normal; font-weight: 500; font-size: .75rem; color: #9fc4cc; margin-left: 4px; }
    .team-builder__names strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .team-builder__player { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 6px 8px; border-radius: 10px; background: rgba(18, 59, 74, .7); }
    .team-builder__names { display: grid; min-width: 0; flex: 1; line-height: 1.2; }
    .team-builder__names strong { overflow-wrap: anywhere; font-size: .9rem; }
    .team-builder__names small { color: #9fc4c9; font-size: .72rem; }
    .team-builder__move { flex: none; padding: 4px 8px; border-radius: 8px; border: 1px solid #2c9c8c; background: rgba(44, 224, 198, .12); color: #7cf6df; font-weight: 800; cursor: pointer; }
    .team-builder__actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
    @media (max-width: 520px) { .team-builder__teams { grid-template-columns: 1fr; } }
  `]
})
export class SessionTeamBuilderComponent {
  @Input({ required: true }) sessionId!: number;
  @Input() balanceSupported = false;
  /** Teams made before the game fills up: say who is still missing. */
  @Input() missingPlayers = 0;
  @Output() confirmed = new EventEmitter<void>();

  private readonly sessions = inject(SessionService);
  private readonly cdr = inject(ChangeDetectorRef);

  source: SessionTeamScoreSource = 'AUTO';
  /** "Top 5 vs Bottom 5" for a game of 10; the numbers follow the size of the game. */
  get topBottomLabel(): string {
    const total = this.suggestion ? this.suggestion.teamA.length + this.suggestion.teamB.length : 10;
    const top = Math.floor(total / 2);
    return t('Top {{a}} vs Bottom {{b}}', { a: top, b: total - top });
  }
  suggestion: SessionTeamSuggestion | null = null;
  loading = false;
  confirming = false;
  error = '';

  get balanced(): boolean {
    return !!this.suggestion && Math.abs(this.suggestion.teamA.length - this.suggestion.teamB.length) <= 1;
  }

  generate(source: SessionTeamScoreSource): void {
    if (this.loading || this.confirming) return;
    this.source = this.balanceSupported || source !== 'AUTO' ? source : 'RANDOM';
    this.loading = true;
    this.error = '';
    this.suggestion = null;
    this.sessions.teamSuggestion(this.sessionId, this.source)
      .pipe(timeout(10000), finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: s => { this.suggestion = s; },
        error: (e: HttpErrorResponse) => {
          this.error = typeof e?.error?.message === 'string' && e.error.message ? e.error.message : t('Não foi possível preparar as equipas.');
        }
      });
  }

  move(username: string, from: 'A' | 'B'): void {
    const s = this.suggestion;
    if (!s || this.source !== 'MANUAL') return;
    const list = from === 'A' ? s.teamA : s.teamB;
    const player = list.find(p => p.username === username);
    if (!player) return;
    this.suggestion = {
      ...s,
      teamA: from === 'A' ? s.teamA.filter(p => p.username !== username) : [...s.teamA, player],
      teamB: from === 'B' ? s.teamB.filter(p => p.username !== username) : [...s.teamB, player]
    };
  }

  confirm(): void {
    if (!this.suggestion || this.confirming || (this.source === 'MANUAL' && !this.balanced)) return;
    this.confirming = true;
    this.error = '';
    this.sessions.confirmTeams(this.sessionId, this.source, this.suggestion)
      .pipe(timeout(10000), finalize(() => { this.confirming = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => { this.suggestion = null; this.confirmed.emit(); },
        error: (e: HttpErrorResponse) => {
          this.error = typeof e?.error?.message === 'string' && e.error.message ? e.error.message : t('Não foi possível confirmar as equipas.');
        }
      });
  }
}
