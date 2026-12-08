import { themeSafeValue } from './light-theme';

describe('themeSafeValue', () => {
  it('writes a colour-only background layer as none, so the converted declaration stays valid', () => {
    expect(themeSafeValue('background-image', 'linear-gradient(red, blue), url("/a.webp"), initial'))
      .toBe('linear-gradient(red, blue), url("/a.webp"), none');
    expect(themeSafeValue('background-image', 'initial')).toBe('none');
  });

  it('leaves other properties and values alone', () => {
    expect(themeSafeValue('color', 'initial')).toBe('initial');
    expect(themeSafeValue('background-image', 'url("/initial.png")')).toBe('url("/initial.png")');
  });
});
