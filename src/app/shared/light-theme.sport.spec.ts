import { sportColor } from './light-theme';

describe('sport palette', () => {
  it('turns the old teal into grass green and the blue-teal darks into green-black, other hues untouched', () => {
    const accent = sportColor('#22DFCB');
    expect(accent.toLowerCase()).toBe('#1ecf5f');
    expect(sportColor('#07111f')).not.toBe('#07111f');
    expect(sportColor('#f97316')).toBe('#f97316');
    expect(sportColor('#ffffff')).toBe('#ffffff');
  });
});
