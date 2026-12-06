import { sportColor } from './light-theme';

describe('sport palette', () => {
  it('keeps the logo teal and turns the navy darks into near-black, other hues untouched', () => {
    const accent = sportColor('#22DFCB');
    expect(accent.toLowerCase()).toBe('#22dfcb');
    expect(sportColor('#07111f')).not.toBe('#07111f');
    expect(sportColor('#f97316')).toBe('#f97316');
    expect(sportColor('#ffffff')).toBe('#ffffff');
  });
});
