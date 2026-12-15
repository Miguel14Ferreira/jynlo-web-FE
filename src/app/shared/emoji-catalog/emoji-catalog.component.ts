import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, OnInit, Output } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import type { EmojiEntry } from './emoji-data';
import { SKIN_TONES, withSkinTone } from './emoji-utils';

const RECENT_KEY = 'jynlo.recentEmojis';
const TONE_KEY = 'jynlo.emojiSkinTone';
const GROUP_ICONS: Record<string, string> = {
  recent: '🕘', smileys: '😀', people: '👋', animals: '🐶', food: '🍔', travel: '✈️',
  activities: '⚽', objects: '💡', symbols: '❤️', flags: '🏳️'
};
const GROUP_LABELS: Record<string, string> = {
  recent: 'Recentes', smileys: 'Caras', people: 'Pessoas', animals: 'Animais e natureza',
  food: 'Comida', travel: 'Viagens', activities: 'Atividades', objects: 'Objetos',
  symbols: 'Símbolos', flags: 'Bandeiras'
};

/**
 * Full emoji keyboard, like WhatsApp: categories, search in Portuguese and skin tones.
 * The ~130 KB list is loaded on first open, so it never weighs on the first page load.
 */
@Component({
  selector: 'app-emoji-catalog',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="emoji-catalog" data-test="emoji-catalog">
      <div class="emoji-catalog-top">
        <input type="search" class="emoji-catalog-search" data-test="emoji-search"
          [value]="query" (input)="onSearch($any($event.target).value)"
          [placeholder]="'Pesquisar emoji' | t" [attr.aria-label]="'Pesquisar emoji' | t">
        <div class="emoji-catalog-tones" role="group" [attr.aria-label]="'Tom de pele' | t">
          @for (tone of tones; track $index) {
            <button type="button" [class.active]="tone === skinTone" [attr.aria-pressed]="tone === skinTone"
              [attr.aria-label]="('Tom de pele' | t) + ' ' + ($index + 1)"
              (click)="setTone(tone)">{{ toneSample(tone) }}</button>
          }
        </div>
      </div>
      @if (!query) {
        <div class="emoji-catalog-groups" role="group" [attr.aria-label]="'Categorias' | t">
          @for (group of visibleGroups; track group.id) {
            <button type="button" [class.active]="group.id === activeGroup"
              [attr.aria-pressed]="group.id === activeGroup" [attr.aria-label]="groupLabel(group.id) | t"
              [attr.title]="groupLabel(group.id) | t" (click)="activeGroup = group.id">{{ groupIcon(group.id) }}</button>
          }
        </div>
      }
      <div class="emoji-catalog-grid" role="group" [attr.aria-label]="'Emojis' | t">
        @if (!loaded) {
          <p class="emoji-catalog-state" role="status">{{ 'A carregar…' | t }}</p>
        } @else {
          @for (entry of shown; track entry[0]) {
            <button type="button" [attr.aria-label]="entry[1].split(' ')[0] || entry[0]" [attr.title]="entry[1].split(' ')[0]"
              (click)="pick(entry)">{{ display(entry) }}</button>
          } @empty {
            <p class="emoji-catalog-state">{{ 'Nenhum emoji encontrado.' | t }}</p>
          }
        }
      </div>
    </div>
  `,
  styles: [`
    :host{display:block}
    .emoji-catalog{display:flex;flex-direction:column;gap:8px;width:min(310px,86vw);max-width:100%;color:#f1fffc}
    .emoji-catalog-top{display:flex;align-items:center;gap:6px}
    .emoji-catalog-search{flex:1;min-width:0;min-height:34px;padding:4px 12px;border:1px solid #3f7d76;border-radius:18px;
      background:#0b1c24;color:#f2fffa;font:inherit;font-size:.85rem;outline:none}
    .emoji-catalog-search:focus{border-color:#61edce}
    .emoji-catalog-tones{display:flex;gap:1px}
    .emoji-catalog-tones button,.emoji-catalog-groups button{border:0;background:transparent;border-radius:8px;cursor:pointer;
      font-size:1rem;line-height:1;padding:4px;color:inherit}
    .emoji-catalog-tones button.active,.emoji-catalog-groups button.active{background:#276a5d}
    .emoji-catalog-groups{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}
    .emoji-catalog-groups button{font-size:1.15rem;padding:5px 7px;flex:none}
    .emoji-catalog-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:2px;
      height:220px;overflow-y:auto;align-content:start;scrollbar-width:thin}
    .emoji-catalog-grid button{display:grid;place-items:center;aspect-ratio:1;padding:0;border:0;border-radius:9px;
      background:transparent;font-size:1.45rem;line-height:1;cursor:pointer}
    .emoji-catalog-grid button:hover,.emoji-catalog-grid button:focus-visible{background:#2b5a61;outline:none}
    .emoji-catalog-state{grid-column:1/-1;margin:14px 4px;font-size:.8rem;color:#bcdad4}
    button:focus-visible{outline:2px solid #61edce;outline-offset:1px}
    @media(max-width:380px){.emoji-catalog-grid{grid-template-columns:repeat(7,minmax(0,1fr))}}
  `]
})
export class EmojiCatalogComponent implements OnInit {
  @Output() picked = new EventEmitter<string>();
  readonly tones = SKIN_TONES;
  groups: { id: string; emojis: readonly EmojiEntry[] }[] = [];
  recent: EmojiEntry[] = [];
  activeGroup = 'smileys';
  query = '';
  skinTone = '';
  loaded = false;

  constructor(private readonly cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.skinTone = this.readStorage(TONE_KEY) ?? '';
    if (!(SKIN_TONES as readonly string[]).includes(this.skinTone)) this.skinTone = '';
    void import('./emoji-data').then(({ EMOJI_GROUPS }) => {
      this.groups = EMOJI_GROUPS.map(g => ({ ...g }));
      const byEmoji = new Map(this.groups.flatMap(g => g.emojis.map(e => [e[0], e] as const)));
      let saved: string[] = [];
      try { saved = JSON.parse(this.readStorage(RECENT_KEY) || '[]'); } catch { saved = []; }
      this.recent = (Array.isArray(saved) ? saved : []).map(e => byEmoji.get(e)).filter((e): e is EmojiEntry => !!e).slice(0, 24);
      if (this.recent.length) this.activeGroup = 'recent';
      this.loaded = true;
      this.cdr.markForCheck();
    });
  }

  get visibleGroups(): { id: string; emojis: readonly EmojiEntry[] }[] {
    return this.recent.length ? [{ id: 'recent', emojis: this.recent }, ...this.groups] : this.groups;
  }

  get shown(): readonly EmojiEntry[] {
    const q = this.normalize(this.query.trim());
    if (q) {
      const words = q.split(/\s+/);
      return this.groups.flatMap(g => g.emojis)
        .filter(e => { const text = this.normalize(e[1]); return words.every(w => text.includes(w)); })
        .slice(0, 200);
    }
    return this.visibleGroups.find(g => g.id === this.activeGroup)?.emojis ?? [];
  }

  display(entry: EmojiEntry): string {
    return entry[2] ? withSkinTone(entry[0], this.skinTone) : entry[0];
  }

  toneSample(tone: string): string { return withSkinTone('👋', tone); }
  groupIcon(id: string): string { return GROUP_ICONS[id] ?? '•'; }
  groupLabel(id: string): string { return GROUP_LABELS[id] ?? id; }

  onSearch(value: string): void { this.query = value; }

  setTone(tone: string): void {
    this.skinTone = tone;
    this.writeStorage(TONE_KEY, tone);
  }

  pick(entry: EmojiEntry): void {
    this.recent = [entry, ...this.recent.filter(e => e[0] !== entry[0])].slice(0, 24);
    this.writeStorage(RECENT_KEY, JSON.stringify(this.recent.map(e => e[0])));
    this.picked.emit(this.display(entry));
  }

  private normalize(text: string): string {
    return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }
  private readStorage(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  private writeStorage(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
  }
}
