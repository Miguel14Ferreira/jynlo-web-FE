import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { FormsModule } from '@angular/forms';
import { STICKER_COLORS, StickerResults, StorySticker, countdownLabel } from './story-stickers';

/** Draws Story stickers. Viewers open a game or a profile; in the editor they can be dragged or removed. */
@Component({
  selector: 'app-story-stickers-layer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe],
  template: `
    @for (s of stickers; track $index; let si = $index) {
      <div class="sst" [class.sst--edit]="editable" [style.left.%]="s.x" [style.top.%]="s.y"
           [style.transform]="'translate(-50%,-50%) rotate(' + (s.rotation || 0) + 'deg) scale(' + (s.scale || 1) + ')'"
           (pointerdown)="start($event, $index)" (click)="$event.stopPropagation()">
        @switch (s.type) {
          @case ('COUNTDOWN') {
            <div class="sst-card sst-card--light"><small>{{ s.text }}</small><strong>{{ countdown(s) || ('Terminou' | t) }}</strong></div>
          }
          @case ('GAME') {
            @if (editable) {
              <div class="sst-card sst-card--mint"><small>⚽ {{ 'Jogo na Jynlo' | t }}</small><span>{{ s.text }}</span><b>{{ 'Ver jogo' | t }} ›</b></div>
            } @else {
              <a class="sst-card sst-card--mint" [routerLink]="['/menu/events', s.sessionId]" (click)="opened.emit()">
                <small>⚽ {{ 'Jogo na Jynlo' | t }}</small><span>{{ s.text }}</span><b>{{ 'Ver jogo' | t }} ›</b></a>
            }
          }
          @case ('MENTION') {
            @if (editable) { <span class="sst-pill sst-pill--light sst-mention">&#64;{{ s.username }}</span> }
            @else { <a class="sst-pill sst-pill--light sst-mention" [routerLink]="['/menu/profiles', s.username]" (click)="opened.emit()">&#64;{{ s.username }}</a> }
          }
          @case ('POLL') {
            <div class="sst-card sst-card--light sst-poll">
              <span class="sst-q">{{ s.text }}</span>
              @for (option of (s.options || []).slice(0, 2); track $index; let o = $index) {
                <button type="button" class="sst-option" [class.sst-option--mine]="myVote(si) === o"
                        [disabled]="editable || isAuthor" (click)="vote.emit({ index: si, option: o })">
                  @if (showTotals(si)) { <i class="sst-fill" [style.width.%]="percent(si, o)"></i> }
                  <span>{{ option }}@if (showTotals(si)) { &nbsp;{{ percent(si, o) }}% }</span>
                </button>
              }
              @if (showTotals(si) && total(si)) { <small class="sst-foot">{{ '{{n}} votos' | t:{ n: total(si) } }}</small> }
            </div>
          }
          @case ('QUESTION') {
            <div class="sst-card sst-card--light sst-poll">
              <span class="sst-q">{{ s.text }}</span>
              @if (isAuthor) {
                <button type="button" class="sst-option" [disabled]="editable" (click)="showAnswers.emit(si)">
                  {{ 'Ver respostas ({{n}})' | t:{ n: answerCount(si) } }}</button>
              } @else if (answering === si) {
                <textarea class="sst-answer" [(ngModel)]="answerText" maxlength="200" rows="2" [attr.aria-label]="'Resposta à pergunta' | t"></textarea>
                <button type="button" class="sst-option sst-option--send" [disabled]="!answerText.trim()"
                        (click)="answer.emit({ index: si, text: answerText.trim() }); answering = null; answerText = ''">{{ 'Enviar' | t }}</button>
              } @else {
                <button type="button" class="sst-option" [disabled]="editable" (click)="answering = si; answerText = ''">
                  {{ (answered(si) ? 'Respondido · responder outra vez' : 'Escreve a tua resposta') | t }}</button>
              }
            </div>
          }
          @default {
            <span class="sst-pill" [class.sst-pill--plain]="s.style === 'plain'" [style.color]="color(s)">{{ s.text }}</span>
          }
        }
        @if (editable) {
          <div class="sst-tools" (pointerdown)="$event.stopPropagation()">
            <button type="button" (click)="adjust(si, { scale: -0.15 })" [attr.aria-label]="'Diminuir' | t">−</button>
            <button type="button" (click)="adjust(si, { scale: 0.15 })" [attr.aria-label]="'Aumentar' | t">+</button>
            <button type="button" (click)="adjust(si, { rotation: -15 })" [attr.aria-label]="'Rodar para a esquerda' | t">⟲</button>
            <button type="button" (click)="adjust(si, { rotation: 15 })" [attr.aria-label]="'Rodar para a direita' | t">⟳</button>
          </div>
          <button type="button" class="sst-remove" (pointerdown)="$event.stopPropagation()" (click)="remove.emit($index)"
                  [attr.aria-label]="'Remover autocolante' | t">×</button>
        }
      </div>
    }`,
  styles: [`
    :host{position:absolute;inset:0;pointer-events:none;z-index:4}
    .sst{position:absolute;pointer-events:auto;touch-action:none;user-select:none}
    .sst--edit{cursor:grab}
    .sst-pill{display:inline-block;max-width:260px;padding:6px 12px;border-radius:12px;font-weight:900;font-size:1.25rem;text-align:center;background:rgba(2,10,16,.7)}
    .sst-pill--plain{background:none;text-shadow:0 1px 3px rgba(0,0,0,.7)}
    .sst-pill--light{background:rgba(255,255,255,.94)}
    .sst-mention{color:#7B2FF7;text-decoration:none;font-size:1.1rem}
    .sst-card{display:grid;justify-items:center;gap:2px;min-width:150px;max-width:240px;padding:10px 14px;border-radius:16px;text-decoration:none;text-align:center}
    .sst-card small{font-size:.75rem;font-weight:900;text-transform:uppercase;letter-spacing:.04em}
    .sst-card--light{background:rgba(255,255,255,.94);color:#111}.sst-card--light strong{font-size:1.6rem}
    .sst-card--mint{background:#3DCDA5;color:#04211b}.sst-card--mint span{font-weight:800}
    .sst-poll{min-width:210px}.sst-q{font-weight:900;font-size:1rem}
    .sst-option{position:relative;overflow:hidden;width:100%;min-height:38px;margin-top:6px;border:0;border-radius:12px;background:#EEF1F2;color:#111;font-weight:900;cursor:pointer}
    .sst-option:disabled{cursor:default}.sst-option span{position:relative}
    .sst-option--mine{outline:2px solid #3DCDA5}.sst-option--send{background:#3DCDA5;color:#04211b}
    .sst-fill{position:absolute;inset:0 auto 0 0;background:rgba(61,205,165,.35)}
    .sst-foot{color:#555}.sst-answer{width:100%;margin-top:6px;border-radius:10px;padding:6px 8px;color:#111;background:#fff;border:1px solid #ccc;resize:none}
    .sst-tools{position:absolute;left:50%;bottom:-34px;transform:translateX(-50%);display:flex;gap:4px}
    .sst-tools button{width:28px;height:28px;border-radius:50%;border:0;background:rgba(2,10,16,.8);color:#fff;font-weight:900;cursor:pointer}
    .sst-remove{position:absolute;top:-10px;right:-10px;width:24px;height:24px;border-radius:50%;border:0;background:#F2564B;color:#fff;font-weight:900;cursor:pointer}
  `]
})
export class StoryStickersLayerComponent implements OnInit, OnDestroy {
  @Input() stickers: StorySticker[] = [];
  @Input() editable = false;
  @Output() stickersChange = new EventEmitter<StorySticker[]>();
  @Output() remove = new EventEmitter<number>();
  @Output() opened = new EventEmitter<void>();
  @Input() results: StickerResults | null = null;
  @Input() isAuthor = false;
  @Output() vote = new EventEmitter<{ index: number; option: number }>();
  @Output() answer = new EventEmitter<{ index: number; text: string }>();
  @Output() showAnswers = new EventEmitter<number>();
  answering: number | null = null;
  answerText = '';

  private poll(index: number) { return this.results?.polls.find(p => p.index === index) ?? null; }
  myVote(index: number): number | null { return this.poll(index)?.myVote ?? null; }
  showTotals(index: number): boolean { return this.isAuthor || this.myVote(index) !== null; }
  total(index: number): number { const p = this.poll(index); return p ? (p.counts[0] || 0) + (p.counts[1] || 0) : 0; }
  percent(index: number, option: number): number {
    const t = this.total(index); return t ? Math.round((this.poll(index)?.counts[option] || 0) * 100 / t) : 0;
  }
  answered(index: number): boolean { return !!this.results?.answered.includes(index); }
  answerCount(index: number): number { return this.results?.answers.filter(a => a.index === index).length ?? 0; }
  now = Date.now();
  private timer?: ReturnType<typeof setInterval>;

  ngOnInit(): void { this.timer = setInterval(() => this.now = Date.now(), 30000); }
  ngOnDestroy(): void { if (this.timer) clearInterval(this.timer); }

  adjust(index: number, delta: { scale?: number; rotation?: number }): void {
    this.stickers = this.stickers.map((s, i) => i !== index ? s : {
      ...s,
      scale: Math.min(3, Math.max(0.5, +((s.scale || 1) + (delta.scale || 0)).toFixed(2))),
      rotation: Math.max(-180, Math.min(180, (s.rotation || 0) + (delta.rotation || 0)))
    });
    this.stickersChange.emit(this.stickers);
  }

  countdown(s: StorySticker): string { return countdownLabel(s.endsAt, this.now); }
  color(s: StorySticker): string { return STICKER_COLORS[s.color || 'white'] || '#FFFFFF'; }

  start(event: PointerEvent, index: number): void {
    if (!this.editable) return;
    const el = event.currentTarget as HTMLElement;
    const frame = el.parentElement?.getBoundingClientRect();
    if (!frame || !frame.width || !frame.height) return;
    event.preventDefault();
    el.setPointerCapture?.(event.pointerId);
    const move = (e: PointerEvent) => {
      const x = Math.min(100, Math.max(0, (e.clientX - frame.left) / frame.width * 100));
      const y = Math.min(100, Math.max(0, (e.clientY - frame.top) / frame.height * 100));
      this.stickers = this.stickers.map((s, i) => i === index ? { ...s, x, y } : s);
    };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      this.stickersChange.emit(this.stickers);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
}
