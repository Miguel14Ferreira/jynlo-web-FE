import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate, appLocale } from '../../i18n/i18n.service';
import { SessionService } from '../../services/session.service';
import { SessionSummary } from '../../pages/model/session-summary';
import { STICKER_COLORS, StorySticker } from './story-stickers';

type Kind = 'TEXT' | 'COUNTDOWN' | 'GAME' | 'MENTION' | 'POLL' | 'QUESTION';
const MAX = 8;

/** Adds stickers to a Story: extra text, countdown, a Jynlo game, or an @mention (same as the app). */
@Component({
  selector: 'app-story-sticker-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    <div class="ssp">
      <strong>{{ 'Emojis e autocolantes' | t }}</strong>
      <div class="ssp-emojis">
        @for (e of emojis; track e) {
          <button type="button" class="ssp-emoji" [disabled]="disabled || full" [attr.aria-label]="'Adicionar emoji {{e}}' | t:{ e: e }"
                  (click)="add({ type: 'TEXT', text: e, style: 'plain', color: 'white', x: 50, y: nextY(), scale: 2.2 })">{{ e }}</button>
        }
      </div>
      <div class="ssp-row">
        @for (k of kinds; track k.id) {
          <button type="button" class="ssp-chip" [class.ssp-chip--on]="open === k.id" [disabled]="disabled || full"
                  [attr.aria-pressed]="open === k.id" (click)="choose(k.id)">{{ k.icon }} {{ k.label | t }}</button>
        }
      </div>
      @if (full) { <small>{{ 'Chegaste ao máximo de {{n}} autocolantes.' | t:{ n: max } }}</small> }
      @if (stickers.length) { <small>{{ 'Arrasta os autocolantes na imagem. Usa × para remover.' | t }}</small> }
      @if (open === 'TEXT') {
        <div class="ssp-form">
          <input [(ngModel)]="text" maxlength="80" [placeholder]="'Escreve algo' | t" [attr.aria-label]="'Texto do autocolante' | t">
          <div class="ssp-row">
            @for (c of colorKeys; track c) {
              <button type="button" class="ssp-swatch" [class.ssp-swatch--on]="color === c" [style.background]="colors[c]"
                      [attr.aria-label]="'Cor do texto' | t" [attr.aria-pressed]="color === c" (click)="color = c"></button>
            }
          </div>
          <button type="button" class="ssp-add" [disabled]="!text.trim()" (click)="add({ type: 'TEXT', text: text.trim(), color, x: 50, y: nextY() })">{{ 'Adicionar' | t }}</button>
        </div>
      }
      @if (open === 'POLL') {
        <div class="ssp-form">
          <input [(ngModel)]="text" maxlength="60" [placeholder]="'Ex.: Quem ganha no sábado?' | t" [attr.aria-label]="'Pergunta da sondagem' | t">
          <div class="ssp-row">
            <input [(ngModel)]="optionA" maxlength="25" [attr.aria-label]="'Opção 1' | t">
            <input [(ngModel)]="optionB" maxlength="25" [attr.aria-label]="'Opção 2' | t">
          </div>
          <button type="button" class="ssp-add" [disabled]="!text.trim() || !optionA.trim() || !optionB.trim()"
                  (click)="add({ type: 'POLL', text: text.trim(), options: [optionA.trim(), optionB.trim()], x: 50, y: nextY() })">{{ 'Adicionar' | t }}</button>
        </div>
      }
      @if (open === 'QUESTION') {
        <div class="ssp-form">
          <input [(ngModel)]="text" maxlength="60" [placeholder]="'Ex.: Que campo preferes?' | t" [attr.aria-label]="'Pergunta' | t">
          <small>{{ 'As respostas só aparecem para ti.' | t }}</small>
          <button type="button" class="ssp-add" [disabled]="!text.trim()"
                  (click)="add({ type: 'QUESTION', text: text.trim(), x: 50, y: nextY() })">{{ 'Adicionar' | t }}</button>
        </div>
      }
      @if (open === 'COUNTDOWN') {
        <div class="ssp-form">
          <input [(ngModel)]="text" maxlength="40" [placeholder]="'Ex.: Final da época' | t" [attr.aria-label]="'Título da contagem' | t">
          <div class="ssp-row">
            @for (o of countdownOptions; track o.hours) {
              <button type="button" class="ssp-chip" [class.ssp-chip--on]="hours === o.hours" (click)="hours = o.hours">{{ o.label | t }}</button>
            }
          </div>
          <button type="button" class="ssp-add" [disabled]="!text.trim()"
                  (click)="add({ type: 'COUNTDOWN', text: text.trim(), endsAt: endsAt(), x: 50, y: nextY() })">{{ 'Adicionar' | t }}</button>
        </div>
      }
      @if (open === 'GAME') {
        <div class="ssp-form">
          @if (gamesError) { <small class="ssp-error">{{ gamesError }}</small> }
          @if (games === null) { <small>{{ 'A carregar os teus jogos…' | t }}</small> }
          @else if (!games.length && !gamesError) { <small>{{ 'Não tens jogos marcados.' | t }}</small> }
          @for (g of games || []; track g.id) {
            <button type="button" class="ssp-game" (click)="add({ type: 'GAME', sessionId: g.id, text: gameLabel(g), x: 50, y: nextY() })">{{ gameLabel(g) }}</button>
          }
        </div>
      }
      @if (open === 'MENTION') {
        <div class="ssp-form">
          <input [(ngModel)]="text" maxlength="41" autocomplete="off" [placeholder]="'@utilizador' | t" [attr.aria-label]="'Utilizador a mencionar' | t">
          @if (text.replace('@', '').trim().length === 1) { <small>{{ 'Escreve pelo menos 2 letras para pesquisar.' | t }}</small> }
          <button type="button" class="ssp-add" [disabled]="!validMention()"
                  (click)="add({ type: 'MENTION', username: text.trim().replace('@', ''), x: 50, y: nextY() })">{{ 'Adicionar' | t }}</button>
        </div>
      }
    </div>`,
  styles: [`
    .ssp-emojis{display:flex;flex-wrap:wrap;gap:.15rem}
    .ssp-emoji{width:2.6rem;height:2.6rem;border:0;border-radius:.7rem;background:transparent;font-size:1.6rem;cursor:pointer;line-height:1}
    .ssp-emoji:hover{background:rgba(255,255,255,.08)}
    .ssp{display:grid;gap:8px;margin:12px 0}
    .ssp-row{display:flex;flex-wrap:wrap;gap:8px}
    .ssp-chip{min-height:36px;padding:0 12px;border-radius:18px;border:1px solid rgba(63,216,180,.35);background:transparent;color:inherit;font-weight:800;cursor:pointer}
    .ssp-chip--on{background:#3DCDA5;border-color:#3DCDA5;color:#04211b}
    .ssp-chip:disabled{opacity:.5;cursor:default}
    .ssp-form{display:grid;gap:8px;padding:10px;border-radius:12px;border:1px solid rgba(63,216,180,.25)}
    .ssp-form input{min-height:40px;padding:8px 12px;border-radius:10px}
    .ssp-row input{flex:1 1 8rem;min-width:0}
    .ssp-swatch{width:28px;height:28px;border-radius:50%;border:2px solid rgba(255,255,255,.4);cursor:pointer}
    .ssp-swatch--on{border:3px solid #3DCDA5}
    .ssp-add{min-height:40px;border-radius:20px;border:0;background:#3DCDA5;color:#04211b;font-weight:900;cursor:pointer}
    .ssp-add:disabled{opacity:.5;cursor:default}
    .ssp-game{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid rgba(63,216,180,.25);background:transparent;color:inherit;text-align:left;cursor:pointer}
    small{opacity:.8}.ssp-error{color:#ffb4a8}
  `]
})
export class StoryStickerPickerComponent {
  @Input() stickers: StorySticker[] = [];
  @Input() disabled = false;
  @Output() added = new EventEmitter<StorySticker>();
  readonly max = MAX;
  readonly colors = STICKER_COLORS;
  readonly colorKeys = Object.keys(STICKER_COLORS);
  readonly kinds: Array<{ id: Kind; icon: string; label: string }> = [
    { id: 'TEXT', icon: 'Aa', label: 'Texto' }, { id: 'POLL', icon: '📊', label: 'Sondagem' },
    { id: 'QUESTION', icon: '❓', label: 'Pergunta' }, { id: 'COUNTDOWN', icon: '⏱', label: 'Contagem' },
    { id: 'GAME', icon: '⚽', label: 'Jogo' }, { id: 'MENTION', icon: '@', label: 'Menção' }];
  readonly countdownOptions = [
    { label: '1 hora', hours: 1 }, { label: '3 horas', hours: 3 }, { label: 'Amanhã', hours: 24 },
    { label: '3 dias', hours: 72 }, { label: '1 semana', hours: 168 }];
  open: Kind | null = null;
  text = '';
  optionA = appTranslate('Sim');
  optionB = appTranslate('Não');
  color = 'white';
  hours = 24;
  games: SessionSummary[] | null = null;
  gamesError = '';

  constructor(private readonly sessions: SessionService) {}

  get full(): boolean { return this.stickers.length >= MAX; }

  choose(kind: Kind): void {
    this.open = this.open === kind ? null : kind;
    this.text = '';
    if (kind === 'GAME' && this.games === null) {
      this.sessions.mine().pipe(timeout(10000)).subscribe({
        next: mine => {
          const seen = new Set<number>();
          const since = Date.now() - 6 * 3600000;
          this.games = [...(mine.created || []), ...(mine.joined || [])]
            .filter(s => !seen.has(s.id) && !!seen.add(s.id) && Date.parse(String(s.gameDate)) > since)
            .sort((a, b) => Date.parse(String(a.gameDate)) - Date.parse(String(b.gameDate))).slice(0, 8);
        },
        error: () => { this.games = []; this.gamesError = appTranslate('Não foi possível carregar os teus jogos.'); }
      });
    }
  }

  gameLabel(s: SessionSummary): string {
    const date = new Date(String(s.gameDate));
    const when = Number.isFinite(date.getTime())
      ? date.toLocaleString(appLocale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    return [s.sport, when, (s as { city?: string }).city].filter(Boolean).join(' · ').slice(0, 60);
  }

  endsAt(): string { return new Date(Date.now() + this.hours * 3600000).toISOString(); }
  nextY(): number { return 30 + (this.stickers.length % 4) * 12; }
  validMention(): boolean { return /^@?[A-Za-z0-9_.-]{2,40}$/.test(this.text.trim()); }

  readonly emojis = ['⚽','🏀','🎾','🏐','🏓','🏃','🚴','🏊','🏆','🥇','💪','🔥','👏','🙌','😂','😍','😎','🥳','😅','💯','❤️','✅','📍','⏰'];

  add(sticker: StorySticker): void {
    if (this.full) return;
    this.added.emit(sticker);
    this.open = null;
    this.text = '';
  }
}
