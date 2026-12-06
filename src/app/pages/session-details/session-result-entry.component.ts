import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, forkJoin, of, catchError, timeout } from 'rxjs';
import { CommunityGroupsService } from '../../services/community-groups.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { isRaceEvent } from '../communities/community-round-event-type';
import { formatForSport } from '../communities/community-round-sport';

/**
 * How a game of this sport is recorded (same rule as the server):
 * teams = A/B/empate · race = finishing order with optional time ·
 * placement = final placing of an individual judged/scored/measured sport · none = activities.
 */
export type GameResultFormat = 'teams' | 'race' | 'placement' | 'none';
export function gameResultFormat(sport: string | null | undefined): GameResultFormat {
  if (isRaceEvent(sport, null)) return 'race';
  const format = formatForSport(sport);
  if (format === 'judged' || format === 'score' || format === 'measured') return 'placement';
  if (format === 'activity') return 'none';
  return 'teams';
}

export interface ResultPlayer { username: string; label: string; team: 'A' | 'B' | ''; played: boolean; time?: string; goals?: string; assists?: string; }

/** "1:02:30", "25:40" or "95" (seconds) → seconds; '' → null; anything else → NaN. */
export function parseDuration(value: string | null | undefined): number | null {
  const text = (value || '').trim().replace(',', '.');
  if (!text) return null;
  const parts = text.split(':');
  if (parts.length > 3 || parts.some(part => !/^\d+(\.\d{1,3})?$/.test(part))) return NaN;
  const seconds = parts.reduce((total, part) => total * 60 + Number(part), 0);
  return seconds > 0 ? Math.round(seconds * 1000) / 1000 : NaN;
}

/** Seconds → "h:mm:ss" / "m:ss" for editing a saved time. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !(seconds > 0)) return '';
  const whole = Math.floor(seconds);
  const fraction = Math.round((seconds - whole) * 1000);
  const h = Math.floor(whole / 3600), m = Math.floor((whole % 3600) / 60), sec = whole % 60;
  const tail = (fraction ? (sec + fraction / 1000).toFixed(3).replace(/0+$/, '') : String(sec)).padStart(2, '0');
  const ss = tail.includes('.') && tail.indexOf('.') < 2 ? '0' + tail : tail;
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Race sports: the finishing order of those who took part (1 = first), with an optional time. */
export function raceRequest(players: ResultPlayer[]) {
  return { outcome: null, players: players.filter(p => p.played).map((p, index) => {
    const time = parseDuration(p.time);
    return { username: p.username, position: index + 1, elapsedSeconds: time != null && !isNaN(time) ? time : null };
  }) };
}

/** The request the season ranking understands: who played for which team and who won. */
const statValue = (v: string | undefined): number | undefined => {
  const n = (v || '').trim(); return /^\d{1,2}$/.test(n) ? Number(n) : undefined;
};
/** Only «who won» is required; score, goals and assists go only when typed (blank = unknown, 0 = confirmed zero). */
export function resultRequest(players: ResultPlayer[], outcome: 'A' | 'B' | 'DRAW', score?: { a: string; b: string }) {
  const a = statValue(score?.a), b = statValue(score?.b);
  return { outcome,
    ...(a !== undefined && b !== undefined ? { scoreA: a, scoreB: b } : {}),
    players: players.filter(p => p.played && (p.team === 'A' || p.team === 'B'))
      .map(p => {
        const goals = statValue(p.goals), assists = statValue(p.assists);
        return { username: p.username, team: p.team as 'A' | 'B',
          ...(goals !== undefined ? { goals } : {}), ...(assists !== undefined ? { assists } : {}) };
      }) };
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
          @if (race) {
            <p class="result-entry__done">✓ {{ 'Classificação registada. 1.º lugar: {{name}}.' | t:{ name: finishers[0]?.label || '—' } }}</p>
          } @else {
          <p class="result-entry__done">✓ {{ (recordedOutcome === 'DRAW' ? 'Resultado registado: empate.' : recordedOutcome === 'A'
            ? 'Resultado registado: ganhou a Equipa A.' : 'Resultado registado: ganhou a Equipa B.') | t }}</p>
          }
          <p class="result-entry__hint">{{ 'A classificação da época já conta com este jogo.' | t }}</p>
          <div class="result-entry__actions">
            @if (football) { <button type="button" class="jynlo-action jynlo-action--primary" (click)="editing = true; more = true">{{ 'Acrescentar marcador e golos' | t }}</button> }
            <button type="button" class="jynlo-action jynlo-action--neutral" (click)="editing = true">{{ 'Corrigir resultado' | t }}</button>
          </div>
          @if (outsiders.length) {
            <div class="result-entry__outsiders">
              <p class="result-entry__label">{{ 'Jogaram pessoas de fora da comunidade' | t }}</p>
              <p class="result-entry__hint">{{ 'O resultado já conta para elas. Queres convidá-las para a comunidade?' | t }}</p>
              @for (o of outsiders; track o.username) {
                <div class="result-entry__outsider">
                  <strong>&#64;{{ o.username }}</strong>
                  @if (o.done) { <span role="status">{{ o.done }}</span> } @else {
                    <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="!!outsiderBusy" (click)="inviteOutsider(o)">{{ 'Convidar' | t }}</button>
                    <button type="button" class="jynlo-action jynlo-action--neutral" (click)="skipOutsider(o)">{{ 'Não' | t }}</button>
                  }
                </div>
              }
            </div>
          }
        } @else if (race) {
          <p class="result-entry__label">{{ (timed ? 'Ordem de chegada' : 'Classificação final') | t }}</p>
          <p class="result-entry__hint">{{ (timed ? 'Usa as setas para pôr cada um no seu lugar. O tempo é opcional (ex.: 25:40 ou 1:02:30).'
            : 'Usa as setas para pôr cada um no seu lugar: 1.º, 2.º, 3.º…') | t }}</p>
          <ol class="result-entry__race">
            @for (p of finishers; track p.username; let i = $index; let last = $last) {
              <li class="result-entry__player">
                <b class="result-entry__place">{{ i + 1 }}.º</b>
                <span>{{ p.label }}</span>
                @if (timed) {
                <input type="text" inputmode="decimal" class="result-entry__time" [value]="p.time || ''"
                  (input)="p.time = $any($event.target).value" [class.is-invalid]="timeInvalid(p)"
                  [attr.aria-label]="'Tempo de {{name}}' | t:{ name: p.label }" [placeholder]="'Tempo' | t">
                }
                <button type="button" [disabled]="i === 0" (click)="move(p, -1)" [attr.aria-label]="'Subir {{name}}' | t:{ name: p.label }">↑</button>
                <button type="button" [disabled]="last" (click)="move(p, 1)" [attr.aria-label]="'Descer {{name}}' | t:{ name: p.label }">↓</button>
                <button type="button" class="result-entry__absent" (click)="p.played = false">{{ 'Faltou' | t }}</button>
              </li>
            }
          </ol>
          @if (absent.length) {
            <div class="result-entry__team">
              <h4>{{ 'Não participaram' | t }}</h4>
              @for (p of absent; track p.username) {
                <div class="result-entry__player is-absent">
                  <span>{{ p.label }}</span>
                  <button type="button" (click)="p.played = true">{{ 'Afinal participou' | t }}</button>
                </div>
              }
            </div>
          }
          @if (error) { <p class="result-entry__error" role="alert">{{ error }}</p> }
          <div class="result-entry__actions">
            @if (recorded) { <button type="button" class="jynlo-action jynlo-action--neutral" (click)="editing = false">{{ 'common.cancel' | t }}</button> }
            <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="!canSave || saving" (click)="save()">
              {{ (saving ? 'A guardar…' : recorded ? 'Guardar correção' : 'Guardar classificação') | t }}</button>
          </div>
          @if (!canSave && !saving) {
            <p class="result-entry__hint">{{ 'Precisa de pelo menos um participante, e os tempos têm de estar no formato 25:40 ou 1:02:30.' | t }}</p>
          }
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
          @if (football) {
            <button type="button" class="result-entry__more" [attr.aria-expanded]="more" (click)="more = !more">
              <strong>{{ (more ? 'Esconder extras' : 'Acrescentar mais (opcional)') | t }}</strong>
              <small>{{ 'Marcador, golos e assistências' | t }}</small>
            </button>
            @if (more) {
              <div class="result-entry__score">
                <label>{{ 'Equipa A' | t }}<input type="text" inputmode="numeric" maxlength="2" [value]="scoreA" (input)="scoreA = $any($event.target).value" placeholder="—"></label>
                <span aria-hidden="true">–</span>
                <label>{{ 'Equipa B' | t }}<input type="text" inputmode="numeric" maxlength="2" [value]="scoreB" (input)="scoreB = $any($event.target).value" placeholder="—"></label>
              </div>
              @if (scoreMismatch) { <p class="result-entry__error" role="alert">{{ 'O marcador tem de concordar com quem ganhou.' | t }}</p> }
              <p class="result-entry__hint">{{ 'Deixa em branco o que não souberes; 0 quer dizer que confirmaste zero.' | t }}</p>
              <div class="result-entry__stats">
                @for (p of finishers; track p.username) {
                  <div class="result-entry__stat-row">
                    <span>{{ p.label }} · {{ p.team }}</span>
                    <label>{{ 'Golos' | t }}<input type="text" inputmode="numeric" maxlength="2" [value]="p.goals || ''" (input)="p.goals = $any($event.target).value" placeholder="—"></label>
                    <label>{{ 'Assist.' | t }}<input type="text" inputmode="numeric" maxlength="2" [value]="p.assists || ''" (input)="p.assists = $any($event.target).value" placeholder="—"></label>
                  </div>
                }
              </div>
            }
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
    .result-entry__outsiders { display: grid; gap: .5rem; margin-top: 1rem; }
    .result-entry__outsider { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
    .result-entry__outsider strong { margin-right: auto; }
    .result-entry { display: grid; gap: 10px; }
    .result-entry__more { display: grid; gap: 2px; text-align: left; padding: 10px 14px; border-radius: 12px; border: 1px dashed rgba(96, 176, 182, .5); background: transparent; color: #7ae5c5; cursor: pointer; }
    .result-entry__more small { color: #b6d6dd; }
    .result-entry__score { display: flex; align-items: end; justify-content: center; gap: 12px; }
    .result-entry__score label { display: grid; gap: 4px; text-align: center; font-weight: 800; font-size: .85rem; }
    .result-entry__score input { width: 64px; height: 52px; text-align: center; font-size: 1.5rem; font-weight: 900; border-radius: 12px; border: 1px solid rgba(96, 176, 182, .5); background: rgba(4, 31, 43, .55); color: inherit; }
    .result-entry__score span { font-size: 1.5rem; padding-bottom: 10px; }
    .result-entry__stats { display: grid; gap: 6px; }
    .result-entry__stat-row { display: flex; align-items: center; gap: 8px; padding: 4px 8px; border-radius: 10px; background: rgba(18, 59, 74, .7); }
    .result-entry__stat-row span { flex: 1; min-width: 0; font-weight: 700; font-size: .9rem; }
    .result-entry__stat-row label { display: flex; align-items: center; gap: 4px; font-size: .75rem; color: #b6d6dd; }
    .result-entry__stat-row input { width: 40px; height: 32px; text-align: center; border-radius: 8px; border: 1px solid rgba(96, 176, 182, .5); background: rgba(4, 31, 43, .55); color: inherit; }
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
    .result-entry__race { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
    .result-entry__place { flex: none; min-width: 34px; color: #7cf6df; }
    .result-entry__time { flex: none; width: 84px; padding: 4px 8px; border-radius: 8px; border: 1px solid rgba(96, 176, 182, .4); background: rgba(6, 24, 32, .6); color: inherit; font-size: .8rem; }
    .result-entry__time.is-invalid { border-color: #ff8f8f; }
    .result-entry__player button:disabled { opacity: .35; cursor: default; }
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
  /** The game's sport: race sports (corrida, ciclismo, natação…) record a finishing order instead of teams. */
  @Input() sport: string | null | undefined = null;

  private readonly api = inject(CommunityGroupsService);
  /** Same as the app: accounts from outside the community already count in the table; the admin may invite them. */
  outsiders: { username: string; done: string }[] = [];
  outsiderBusy = '';
  private loadOutsiders(): void {
    this.api.sessionResultOutsiders(this.communityId, this.sessionId).pipe(timeout(10000), catchError(() => of([] as string[])))
      .subscribe(list => { this.outsiders = (list || []).map(username => ({ username, done: '' })); this.cdr.markForCheck(); });
  }
  skipOutsider(o: { username: string; done: string }): void { o.done = t('Não convidado.'); }
  inviteOutsider(o: { username: string; done: string }): void {
    if (this.outsiderBusy) return;
    this.outsiderBusy = o.username;
    this.api.invite(this.communityId, o.username).pipe(timeout(10000), finalize(() => { this.outsiderBusy = ''; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => { o.done = t('Convite enviado. Entra quando aceitar.'); },
        error: (e: HttpErrorResponse) => { o.done = e?.error?.message || t('Não foi possível enviar o convite.'); }
      });
  }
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
  more = false;
  scoreA = '';
  scoreB = '';
  /** Score and per-player goals exist for football (the server checks the same). */
  get football(): boolean { return (this.sport || '').trim() === 'Futebol' && !this.race; }
  get scoreMismatch(): boolean {
    const a = statValue(this.scoreA), b = statValue(this.scoreB);
    if (a === undefined || b === undefined || !this.outcome) return false;
    return this.outcome === 'A' ? !(a > b) : this.outcome === 'B' ? !(b > a) : a !== b;
  }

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
        if (recorded && recorded.outcome === 'RACE') {
          this.recorded = true;
          // Editing starts from the saved order; whoever is not in it did not take part.
          const saved = (recorded.players || []).filter(p => p.username && p.position != null);
          const rank = new Map(saved.map(p => [p.username!, p]));
          if (rank.size) {
            this.players.forEach(p => {
              const entry = rank.get(p.username);
              p.played = !!entry;
              p.time = formatDuration(entry?.elapsedSeconds ?? null);
            });
            this.players.sort((a, b) => (rank.get(a.username)?.position ?? 1e9) - (rank.get(b.username)?.position ?? 1e9));
          }
        } else if (recorded) {
          this.loadOutsiders();
          this.recorded = true;
          this.recordedOutcome = recorded.outcome as 'A' | 'B' | 'DRAW';
          this.outcome = recorded.outcome as 'A' | 'B' | 'DRAW';
          // Editing starts from what was saved: who played, and in which team.
          const saved = new Map((recorded.players || []).filter(p => p.username).map(p => [p.username!, p]));
          if (saved.size) this.players.forEach(p => {
            const entry = saved.get(p.username), team = entry?.team;
            p.played = team === 'A' || team === 'B';
            if (team === 'A' || team === 'B') p.team = team;
            // Keep recorded goals so a correction never erases them.
            if (entry && entry.goals > 0) p.goals = String(entry.goals);
            if (entry && entry.assists > 0) p.assists = String(entry.assists);
          });
          this.scoreA = recorded.scoreA == null ? '' : String(recorded.scoreA);
          this.scoreB = recorded.scoreB == null ? '' : String(recorded.scoreB);
        }
      },
      error: (e: HttpErrorResponse) => {
        this.error = e?.status === 403 ? t('Só os administradores da comunidade podem registar o resultado.')
          : e?.error?.message || t('Não foi possível carregar os jogadores.');
      }
    });
  }

  get format(): GameResultFormat { return gameResultFormat(this.sport); }
  /** Race and individual sports: an order of places instead of teams. */
  get race(): boolean { return this.format === 'race' || this.format === 'placement'; }
  /** Times only make sense in a race; other individual sports record the final placing. */
  get timed(): boolean { return this.format === 'race'; }
  /** Those who took part, in finishing order. */
  get finishers(): ResultPlayer[] { return this.players.filter(p => p.played); }
  timeInvalid(p: ResultPlayer): boolean { const v = parseDuration(p.time); return v != null && isNaN(v); }

  move(p: ResultPlayer, step: -1 | 1): void {
    const order = this.finishers;
    const target = order[order.indexOf(p) + step];
    if (!target) return;
    const from = this.players.indexOf(p), to = this.players.indexOf(target);
    [this.players[from], this.players[to]] = [this.players[to], this.players[from]];
  }

  byTeam(team: 'A' | 'B' | ''): ResultPlayer[] { return this.players.filter(p => p.team === team); }
  get unassigned(): ResultPlayer[] { return this.players.filter(p => p.team === ''); }
  get absent(): ResultPlayer[] { return this.players.filter(p => !p.played); }
  get absentNames(): string { return this.absent.map(p => p.label).join(', '); }

  get canSave(): boolean {
    if (this.race) return this.finishers.length > 0 && !this.finishers.some(p => this.timeInvalid(p));
    const playing = this.players.filter(p => p.played);
    return !!this.outcome && !this.scoreMismatch && playing.some(p => p.team === 'A') && playing.some(p => p.team === 'B')
      && playing.every(p => p.team === 'A' || p.team === 'B');
  }

  save(): void {
    if (!this.canSave || this.saving || (!this.race && !this.outcome)) return;
    this.saving = true;
    this.error = '';
    const request = this.race ? raceRequest(this.timed ? this.players : this.players.map(p => ({ ...p, time: '' }))) : resultRequest(this.players, this.outcome as 'A' | 'B' | 'DRAW', this.football ? { a: this.scoreA, b: this.scoreB } : undefined);
    const call = this.recorded
      ? this.api.replaceSessionResult(this.communityId, this.sessionId, request)
      : this.api.recordSessionResult(this.communityId, this.sessionId, request);
    call.pipe(timeout(15000), finalize(() => { this.saving = false; this.cdr.markForCheck(); })).subscribe({
      next: () => {
        this.recorded = true;
        this.recordedOutcome = this.outcome || null;
        this.editing = false;
        this.saved.emit();
        this.loadOutsiders();
      },
      error: (e: HttpErrorResponse) => {
        this.error = e?.status === 403 ? t('Só os administradores da comunidade podem registar o resultado.')
          : e?.status === 409 ? t('Este jogo já tem resultado registado. Atualiza a página.')
          : e?.error?.message || t('Não foi possível guardar o resultado.');
      }
    });
  }
}
