import { countdownLabel, parseStickers } from './story-stickers';

describe('story stickers', () => {
  it('parses only known stickers and clamps positions', () => {
    const list = parseStickers('[{"type":"TEXT","text":"Olá","x":140,"y":-3},{"type":"LINK","url":"x"}]');
    expect(list.length).toBe(1);
    expect(list[0].x).toBe(100);
    expect(list[0].y).toBe(0);
  });
  it('never throws on broken data', () => {
    expect(parseStickers('{oops')).toEqual([]);
    expect(parseStickers(null)).toEqual([]);
  });
  it('formats the remaining time of a countdown', () => {
    const now = Date.parse('2026-11-28T10:00:00Z');
    expect(countdownLabel('2026-11-30T13:00:00Z', now)).toBe('2d 3h');
    expect(countdownLabel('2026-11-28T10:45:00Z', now)).toBe('45m');
    expect(countdownLabel('2026-11-27T10:00:00Z', now)).toBe('');
  });
});

import { StoryStickersLayerComponent } from './story-stickers-layer.component';

describe('story poll totals', () => {
  it('shows percentages only after voting, or always to the author', () => {
    const layer = new StoryStickersLayerComponent();
    layer.results = { polls: [{ index: 0, counts: [3, 1], myVote: null }], answered: [], answers: [] };
    expect(layer.showTotals(0)).toBeFalse();
    layer.isAuthor = true;
    expect(layer.showTotals(0)).toBeTrue();
    expect(layer.percent(0, 0)).toBe(75);
    expect(layer.total(0)).toBe(4);
  });
});
