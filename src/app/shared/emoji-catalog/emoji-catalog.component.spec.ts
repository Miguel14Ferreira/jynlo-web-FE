import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmojiCatalogComponent } from './emoji-catalog.component';

describe('EmojiCatalogComponent', () => {
  let fixture: ComponentFixture<EmojiCatalogComponent>;
  let picked: string[];

  afterEach(() => {
    try { localStorage.removeItem('jynlo.recentEmojis'); localStorage.removeItem('jynlo.emojiSkinTone'); } catch { /* ignore */ }
  });

  beforeEach(async () => {
    try { localStorage.removeItem('jynlo.recentEmojis'); localStorage.removeItem('jynlo.emojiSkinTone'); } catch { /* ignore */ }
    await TestBed.configureTestingModule({ imports: [EmojiCatalogComponent] }).compileComponents();
    fixture = TestBed.createComponent(EmojiCatalogComponent);
    picked = [];
    fixture.componentInstance.picked.subscribe(e => picked.push(e));
    fixture.detectChanges();
    for (let i = 0; i < 250 && !fixture.nativeElement.querySelector('.emoji-catalog-grid button'); i++) {
      await new Promise(r => setTimeout(r, 20)); fixture.detectChanges();
    }
  });

  it('shows the whole emoji keyboard and finds an emoji by its Portuguese name', () => {
    const grid = () => Array.from(fixture.nativeElement.querySelectorAll('.emoji-catalog-grid button')) as HTMLButtonElement[];
    expect(grid().length).toBeGreaterThan(50);
    const search = fixture.nativeElement.querySelector('[data-test="emoji-search"]') as HTMLInputElement;
    search.value = 'dedo do meio';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(grid().map(b => b.textContent?.trim())).toContain('🖕');
  });

  it('applies the chosen skin tone and remembers recent emojis', () => {
    const search = fixture.nativeElement.querySelector('[data-test="emoji-search"]') as HTMLInputElement;
    search.value = 'dedo do meio';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.emoji-catalog-tones button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    const button = (Array.from(fixture.nativeElement.querySelectorAll('.emoji-catalog-grid button')) as HTMLButtonElement[])
      .find(b => b.textContent?.trim().startsWith('🖕'))!;
    button.click();
    expect(picked).toEqual(['🖕🏻']);
    expect(fixture.componentInstance.recent[0][0]).toBe('🖕');
  });
});
