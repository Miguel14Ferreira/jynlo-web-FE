import { appLocale, localizeMonthYear } from './i18n.service';

describe('appLocale / localizeMonthYear', () => {
  afterEach(() => localStorage.removeItem('d24-language'));

  it('Portuguese keeps the server text and pt-PT dates', () => {
    localStorage.setItem('d24-language', 'pt');
    expect(appLocale()).toBe('pt-PT');
    expect(localizeMonthYear('março de 2026')).toBe('março de 2026');
  });

  it('English shows English month names', () => {
    localStorage.setItem('d24-language', 'en');
    expect(appLocale()).toBe('en-GB');
    expect(localizeMonthYear('março de 2026')).toBe('March 2026');
    expect(localizeMonthYear('7 de dezembro de 2026')).toBe('7 December 2026');
    expect(localizeMonthYear('algo estranho')).toBe('algo estranho');
  });
});
