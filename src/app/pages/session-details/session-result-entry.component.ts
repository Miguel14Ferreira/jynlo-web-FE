import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, forkJoin, of, catchError, timeout } from 'rxjs';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';

export interface ResultPlayer { username: string; label: string; team: 'A' | 'B' | ''; played: boolean; }

/** The request the season ranking understands: who played for which team and who won. */
export function resultRequest(players: ResultPlayer[], outcome: 'A' | 'B' | 'DRAW') {
  return { outcome, players: players.filter(p => p.played && (p.team === 'A' || p.team === 'B'))
    .map(p => ({ username: p.username, team: p.team as 'A' | 'B' })) };
}

/**
 * "Apontar resultado": who won and who missed the game. Saving records the round in the
 * community season, so the ranking is recalculated straight away.
 */
@Component({
  selector: 'app-session-result-entry',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="result-entry">
      @if (loading) {
        <p class="result-entry__hint" role="status">{{ 'A carregar os jogadores…' | t }}</p>
      } @else {
        @if (recorded && !editing) {
          <p class="result-entry__done">✓ {{ (recordedOutcome === 'DRAW' ? 'Resultado registado: empate.' : recordedOutcome === 'A'
            ? 'Resultado registado: ganhou a Equipa A.' : 'Resultado registado: ganhou a Equipa B.') | t }}</p>
          <p class="result-entry__hint">{{ 'A classificação da época já conta com este jogo.' | t }}</p>
          <button type="button" class="jynlo-action jynlo-action--neutral" (click)="editing = true">{{ 'Corrigir resultado' | t }}</button>
        } @else {
          <p class="result-entry__label">{{ 'Quem ganhou?' | t }}</p>
          <div class="result-entry__outcome">
            @for (o of outcomes; track o.value) {
              <button type="button" class="jynlo-action" [class.jynlo-action--primary]="outcome === o.value"
                [class.jynlo-action--neutral]="outcome !== o.value" (click)="outcome = o.value">{{ o.label | t }}</button>
            }
          </div>
          <p class="result-entry__label">{{ 'Quem jogou? Toca em «Faltou» em quem não apareceu.' | t }}</p>
          <div class="result-entry__teams">
            @for (code of ['A', 'B', '']; track code) {
              @if (code !== '' || unassigned.length) {
                <div class="result-entry__team">
                  <h4>{{ (code === 'A' ? 'Equipa A' : code === 'B' ? 'Equipa B' : 'Sem equipa') | t }}</h4>
                  @for (p of byTeam($any(code)); track p.username) {
                    <div class="result-entry__player" [class.is-absent]="!p.played">
                      <span>{{ p.label }}</span>
                      @if (p.played) {
                        @if (p.team !== 'A') { <button type="button" (click)="p.team = 'A'" [attr.aria-label]="'Passar para a Equipa A' | t">A</button> }
                        @if (p.team !== 'B') { <button type="button" (click)="p.team = 'B'" [attr.aria-label]="'Passar para a Equipa B' | t">B</button> }
                        <button type="button" class="result-entry__absent" (click)="p.played = false">{{ 'Faltou' | t }}</button>
                      } @else {
                        <button type="button" (click)="p.played = true">{{ 'Afinal jogou' | t }}</button>
                      }
                    </div>
                  }
                </div>
              }
            }
          </div>
          @if (absent.length) {
            <p class="result-entry__hint">{{ 'Faltaram: {{names}}' | t:{ names: absentNames } }}</p>
          }
          @if (error) { <p class="result-entry__error" role="alert">{{ error }}</p> }
          <div class="result-entry__actions">
            @if (recorded) { <button type="button" class="jynlo-action jynlo-action--neutral" (click)="editing = false">{{ 'common.cancel' | t }}</button> }
            <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="!canSave || saving" (click)="save()">
              {{ (saving ? 'A guardar…' : recorded ? 'Guardar correção' : 'Guardar resultado') | t }}</button>
          </div>
          @if (!canSave && !saving) {
            <p class="result-entry__hint">{{ 'Escolhe quem ganhou e põe cada jogador que jogou numa equipa.' | t }}</p>
          }
        }
      }
    </div>
  `,
  styles: [`
    .result-entry { display: grid; gap: 10px; }
    .result-entry__label { margin: 0; font-weight: 800; }
    .result-entry__hint { margin: 0; color: #b6d6dd; font-size: .85rem; }
    .result-entry__done { margin: 0; color: #7ae5c5; font-weight: 800; }
    .result-entry__error { margin: 0; color: #ffb4b4; font-size: .85rem; }
    .result-entry__outcome { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .result-entry__teams { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .result-entry__team { display: grid; gap: 6px; align-content: start; padding: 8px; border: 1px solid rgba(96, 176, 182, .3); border-radius: 12px; }
    .result-entry__team:nth-child(3) { grid-column: 1 / -1; }
    .result-entry__team h4 { margin: 0; font-size: .9rem; }
    .result-entry__player { display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 4px 8px; border-radius: 10px; background: rgba(18, 59, 74, .7); }
    .result-entry__player span { flex: 1; min-width: 0; overflow-wrap: anywhere; font-weight: 700; font-size: .9rem; }
    .result-entry__player.is-absent span { text-decoration: line-through; opacity: .6; }
    .result-entry__player button { flex: none; padding: 3px 8px; border-radius: 8px; border: 1px solid #2c9c8c; background: rgba(44, 224, 198, .1); color: #7cf6df; font-weight: 800; font-size: .75rem; cursor: pointer; }
    .result-entry__player .result-entry__absent { border-color: rgba(255, 180, 180, .5); color: #ffb4b4; background: transparent; }
    .result-entry__actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
    @media (max-width: 520px) { .result-entry__teams, .result-entry__outcome { grid-template-columns: 1fr; } }
  `]
})
export class SessionResultEntryComponent implements OnInit {
  @Input({ required: true }) communityId!: number;
  @Input({ required: true }) sessionId!: number;
  @Output() saved = new EventEmitter<void>();
  /** Community names by username ("TMF14" → "Ferreirinha"), as on the summary. */
  @Input() names: Record<string, string> = {};

  private readonly api = inject(CommunityGroupsService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly outcomes: { value: 'A' | 'DRAW' | 'B'; label: string }[] = [
    { value: 'A', label: 'Ganhou a Equipa A' }, { value: 'DRAW', label: 'Empate' }, { value: 'B', label: 'Ganhou a Equipa B' }];
  players: ResultPlayer[] = [];
  outcome: 'A' | 'B' | 'DRAW' | '' = '';
  loading = true;
  saving = false;
  error = '';
  recorded = false;
  recordedOutcome: 'A' | 'B' | 'DRAW' | null = null;
  editing = false;

  ngOnInit(): void {
    forkJoin({
      roster: this.api.sessionResultRoster(this.communityId, this.sessionId).pipe(timeout(10000)),
      recorded: this.api.recordedSessionResult(this.communityId, this.sessionId).pipe(timeout(10000), catchError(() => of(null)))
    }).pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); })).subscribe({
      next: ({ roster, recorded }) => {
        this.players = (roster || []).filter(p => p.attendanceStatus !== 'LATE_CANCELLED').map(p => ({
          username: p.username,
          label: p.guest ? (p.displayName || p.username)
            : this.names[p.username] || (p.displayName && p.displayName !== p.username ? p.displayName : '@' + p.username),
          team: p.teamCode === 'A' || p.teamCode === 'B' ? p.teamCode : '',
          played: p.attendanceStatus !== 'NO_SHOW'
        }));
        if (recorded) {
          this.recorded = true;
          this.recordedOutcome = recorded.outcome;
          this.outcome = recorded.outcome;
          // Editing starts from what was saved: who played, and in which team.
          const saved = new Map((recorded.players || []).filter(p => p.username).map(p => [p.username!, p.team]));
          if (saved.size) this.players.forEach(p => {
            const team = saved.get(p.username);
            p.played = team === 'A' || team === 'B';
            if (team === 'A' || team === 'B') p.team = team;
          });
        }
      },
      error: (e: HttpErrorResponse) => {
        this.error = e?.status === 403 ? t('Só os administradores da comunidade podem registar o resultado.')
          : e?.error?.message || t('Não foi possível carregar os jogadores.');
      }
    });
  }

  byTeam(team: 'A' | 'B' | ''): ResultPlayer[] { return this.players.filter(p => p.team === team); }
  get unassigned(): ResultPlayer[] { return this.players.filter(p => p.team === ''); }
  get absent(): ResultPlayer[] { return this.players.filter(p => !p.played); }
  get absentNames(): string { return this.absent.map(p => p.label).join(', '); }

  get canSave(): boolean {
    const playing = this.players.filter(p => p.played);
    return !!this.outcome && playing.some(p => p.team === 'A') && playing.some(p => p.team === 'B')
      && playing.every(p => p.team === 'A' || p.team === 'B');
  }

  save(): void {
    if (!this.canSave || this.saving || !this.outcome) return;
    this.saving = true;
    this.error = '';
    const request = resultRequest(this.players, this.outcome);
    const call = this.recorded
      ? this.api.replaceSessionResult(this.communityId, this.sessionId, request)
      : this.api.recordSessionResult(this.communityId, this.sessionId, request);
    call.pipe(timeout(15000), finalize(() => { this.saving = false; this.cdr.markForCheck(); })).subscribe({
      next: () => {
        this.recorded = true;
        this.recordedOutcome = this.outcome || null;
        this.editing = false;
        this.saved.emit();
      },
      error: (e: HttpErrorResponse) => {
        this.error = e?.status === 403 ? t('Só os administradores da comunidade podem registar o resultado.')
          : e?.status === 409 ? t('Este jogo já tem resultado registado. Atualiza a página.')
          : e?.error?.message || t('Não foi possível guardar o resultado.');
      }
    });
  }
}
