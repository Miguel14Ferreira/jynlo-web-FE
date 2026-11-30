import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, timeout } from 'rxjs';
import { CommunityGroupsService, RankingImageTable } from '../../services/community-groups.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';

/** Turns the checked table into the same CSV the spreadsheet import already understands. */
export function rankingTableToCsv(columns: string[], rows: string[][]): string {
  const cell = (value: string) => {
    const text = (value ?? '').replace(/\r?\n/g, ' ');
    return /[",;\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  };
  return [columns, ...rows].map(line => line.map(cell).join(',')).join('\n') + '\n';
}

const MONTH = '(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec)';
const DATE_HEADER = new RegExp('^\\s*(\\d{1,2}\\s*[-/ .]?\\s*' + MONTH + '[a-zç]*\\.?|\\d{1,2}[-/.]\\d{1,2}([-/.]\\d{2,4})?)\\b', 'i');

/** Columns whose header is a game date ("31 Ago", "7/9"). */
export function dateColumns(columns: string[]): number[] {
  return columns.map((c, i) => DATE_HEADER.test(c || '') ? i : -1).filter(i => i > 0);
}

/**
 * A table with one column per game (players × dates, 3/1/0 or V/E/D) becomes one row per
 * player and game, which is what the season import understands.
 */
export function wideToRounds(columns: string[], rows: string[][]): { columns: string[]; rows: string[][] } | null {
  const dates = dateColumns(columns);
  if (dates.length < 2) return null;
  const out: string[][] = [];
  for (const row of rows) {
    const player = (row[0] || '').trim();
    if (!player) continue;
    for (const i of dates) {
      const raw = (row[i] || '').trim().toUpperCase();
      if (!raw) continue;
      const result = raw === '3' || raw === 'V' || raw === 'W' ? 'V'
        : raw === '1' || raw === 'E' ? 'E'
        : raw === '0' || raw === 'D' || raw === 'L' ? 'D' : '';
      if (!result) continue;
      out.push([player, columns[i].trim(), result]);
    }
  }
  return out.length ? { columns: ['Jogador', 'Data', 'Resultado'], rows: out } : null;
}

/**
 * "Ler de uma imagem": a screenshot, photo or PDF of a ranking is read by AI, the organiser
 * checks/corrects the cells (doubtful ones highlighted) and the result continues through the
 * normal import as a CSV. The image is not stored.
 */
@Component({
  selector: 'app-ranking-image-import',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (available) {
      <div class="ranking-image">
        @if (!table) {
          <div class="ranking-image__intro">
            <div>
              <strong>📷 {{ 'Não tens Excel? Envia uma imagem' | t }}</strong>
              <span>{{ 'Um print, uma fotografia da folha ou um PDF da classificação. A IA lê a tabela e tu confirmas antes de importar.' | t }}</span>
            </div>
            <label class="jynlo-action jynlo-action--neutral jynlo-action--compact ranking-image__pick" [class.is-busy]="reading">
              <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" [disabled]="reading" (change)="choose($event)">
              <span>{{ (reading ? 'A ler a imagem…' : 'Escolher imagem') | t }}</span>
            </label>
          </div>
        } @else {
          <div class="ranking-image__review">
            <strong>{{ 'Confirma a tabela lida da imagem' | t }}</strong>
            <span>{{ 'Corrige o que estiver mal. As células a amarelo são as que a IA não leu com certeza.' | t }}</span>
            @if (table.note) { <p class="ranking-image__note">{{ table.note }}</p> }
            @if (perGame) {
              <p class="ranking-image__note">{{ 'Esta tabela tem uma coluna por jogo. Ao continuar, passa a uma linha por jogador e jogo (3 = vitória, 1 = empate, 0 = derrota; vazio = não jogou). Na importação escolhe «Jornadas».' | t }}</p>
            }
            <div class="ranking-image__scroll">
              <table>
                <thead><tr>
                  @for (column of table.columns; track $index; let c = $index) {
                    <th><input [(ngModel)]="table.columns[c]" [attr.aria-label]="('Coluna {{n}}' | t:{n: c + 1})"></th>
                  }
                  <th></th>
                </tr></thead>
                <tbody>
                  @for (row of table.rows; track $index; let r = $index) {
                    <tr>
                      @for (column of table.columns; track $index; let c = $index) {
                        <td [class.is-doubtful]="isDoubtful(r, c)">
                          <input [(ngModel)]="table.rows[r][c]" (ngModelChange)="clearDoubt(r, c)"
                            [attr.aria-label]="table.columns[c] + ' ' + (r + 1)">
                        </td>
                      }
                      <td><button type="button" class="ranking-image__remove" (click)="removeRow(r)"
                        [attr.aria-label]="('Remover linha {{n}}' | t:{n: r + 1})">×</button></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="ranking-image__actions">
              <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="addRow()">+ {{ 'Linha' | t }}</button>
              <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="reset()">{{ 'Outra imagem' | t }}</button>
              <button type="button" class="jynlo-action jynlo-action--primary jynlo-action--compact"
                [disabled]="!table.rows.length || !table.columns.length" (click)="useTable()">{{ 'Usar esta tabela' | t }} →</button>
            </div>
          </div>
        }
        @if (error) { <p class="import-error" role="alert">{{ error }}</p> }
      </div>
    }
  `,
  styles: [`
    .ranking-image { margin-top: 12px; padding: 12px 14px; border: 1px dashed rgba(124,246,223,.45); border-radius: 14px; background: rgba(44,224,198,.05); }
    .ranking-image__intro { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .ranking-image__intro div, .ranking-image__review { display: grid; gap: 4px; }
    .ranking-image__intro span, .ranking-image__review > span { color: #b9d4d6; font-size: .85rem; }
    .ranking-image__pick input { position: absolute; width: 1px; height: 1px; opacity: 0; }
    .ranking-image__pick.is-busy { opacity: .7; pointer-events: none; }
    .ranking-image__note { margin: 4px 0 0; color: #ffe08a; font-size: .85rem; }
    .ranking-image__scroll { overflow-x: auto; max-height: 420px; overflow-y: auto; margin-top: 8px; }
    table { border-collapse: collapse; min-width: 100%; }
    th, td { padding: 2px; }
    th input { font-weight: 800; }
    input { width: 100%; min-width: 64px; box-sizing: border-box; padding: 6px 8px; border-radius: 8px; border: 1px solid #2e7080; background: #061e2b; color: #f2fffd; font: inherit; font-size: .85rem; }
    td.is-doubtful input { border-color: #ffd84d; background: rgba(255,216,77,.12); }
    .ranking-image__remove { border: 0; background: transparent; color: #ffb4b4; font-size: 1.2rem; cursor: pointer; }
    .ranking-image__actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; justify-content: flex-end; }
  `]
})
export class RankingImageImportComponent implements OnInit {
  @Input() communityId: number | null = null;
  /** The checked table, as a CSV file, for the normal import. */
  @Output() tableReady = new EventEmitter<File>();

  available = false;
  reading = false;
  error = '';
  table: RankingImageTable | null = null;
  private doubts = new Set<string>();
  private readonly api = inject(CommunityGroupsService);
  private readonly cdr = inject(ChangeDetectorRef);

  ngOnInit(): void {
    this.api.rankingImageAvailable?.()?.pipe(timeout(8000)).subscribe({
      next: r => { this.available = !!r?.available; this.cdr.markForCheck(); },
      error: () => { this.available = false; }
    });
  }

  choose(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.communityId || this.reading) return;
    this.error = '';
    if (file.size > 8 * 1024 * 1024) { this.error = t('A imagem tem de ter no máximo 8 MB'); return; }
    this.reading = true;
    this.cdr.markForCheck();
    this.api.extractRankingImage(this.communityId, file)
      .pipe(timeout(120000), finalize(() => { this.reading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: table => {
          if (!table?.columns?.length || !table.rows?.length) {
            this.error = table?.note || t('Não encontrei uma tabela de classificação nesta imagem.');
            return;
          }
          this.table = { ...table, columns: [...table.columns], rows: table.rows.map(r => [...r]) };
          this.doubts = new Set((table.uncertain || []).map(([r, c]) => r + ':' + c));
        },
        error: (e: HttpErrorResponse) => {
          const message = typeof e?.error?.message === 'string' ? e.error.message : '';
          this.error = message || t('Não foi possível ler a imagem agora. Tenta outra vez daqui a pouco.');
        }
      });
  }

  isDoubtful(r: number, c: number): boolean { return this.doubts.has(r + ':' + c); }
  clearDoubt(r: number, c: number): void { this.doubts.delete(r + ':' + c); }

  removeRow(index: number): void {
    if (!this.table) return;
    this.table.rows.splice(index, 1);
    // Row positions shift: keep the highlights aligned.
    const next = new Set<string>();
    this.doubts.forEach(key => {
      const [r, c] = key.split(':').map(Number);
      if (r < index) next.add(key); else if (r > index) next.add((r - 1) + ':' + c);
    });
    this.doubts = next;
  }

  addRow(): void { this.table?.rows.push(this.table.columns.map(() => '')); }

  reset(): void { this.table = null; this.doubts.clear(); this.error = ''; }

  /** One column per game? Then it is turned into one row per player and game. */
  get perGame(): boolean { return !!this.table && dateColumns(this.table.columns).length >= 2; }

  useTable(): void {
    if (!this.table) return;
    const rows = this.table.rows.filter(r => r.some(cell => (cell || '').trim()));
    const rounds = wideToRounds(this.table.columns, rows);
    const csv = rounds ? rankingTableToCsv(rounds.columns, rounds.rows) : rankingTableToCsv(this.table.columns, rows);
    this.tableReady.emit(new File([csv], 'classificacao-da-imagem.csv', { type: 'text/csv' }));
    this.reset();
  }
}
