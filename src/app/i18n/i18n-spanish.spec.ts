import {
  appLocale,
  appTranslate,
  detectInitialLanguage,
  pickText,
  preloadEnglishTranslations,
  preloadSpanishTranslations
} from './i18n.service';
import { ES_BY_PT } from './translations-es';
import { nextGameWhen } from '../pages/social-feed/next-game-label';
import { gameWhen } from '../pages/session-details/session-summary.component';

describe('Spanish translations (hidden until announced)', () => {
  let original: string | null;

  beforeAll(async () => {
    await Promise.all([preloadSpanishTranslations(), preloadEnglishTranslations()]);
  });
  beforeEach(() => { original = localStorage.getItem('d24-language'); });
  afterEach(() => {
    if (original === null) localStorage.removeItem('d24-language');
    else localStorage.setItem('d24-language', original);
  });

  it('keeps every placeholder of the Portuguese text', () => {
    const placeholders = (text: string) => (text.match(/\{\{?\s*[\w.]+\s*\}?\}/g) ?? []).sort().join('|');
    const broken = Object.entries(ES_BY_PT).filter(([pt, es]) => placeholders(pt) !== placeholders(es));
    expect(broken).toEqual([]);
  });

  it('translates dictionary keys and Portuguese-text keys when Spanish is saved', () => {
    localStorage.setItem('d24-language', 'es');
    expect(appTranslate('session.join')).toBe(ES_BY_PT['Juntar-me ao jogo']);
    expect(appTranslate('session.join')).not.toBe('Juntar-me ao jogo');
    expect(appTranslate('missing.localization.key')).toBe('missing.localization.key');
  });

  it('uses Spanish dates and numbers', () => {
    localStorage.setItem('d24-language', 'es');
    expect(appLocale()).toBe('es-ES');
  });

  it('picks Spanish for inline pairs and falls back to English', () => {
    localStorage.setItem('d24-language', 'es');
    expect(pickText('Atualizar', 'Refresh')).toBe(ES_BY_PT['Atualizar']);
    expect(pickText('Texto que não existe no dicionário', 'Missing text')).toBe('Missing text');
  });

  it('writes relative days in Spanish', () => {
    const now = new Date(2026, 0, 5, 10, 0).getTime();
    expect(nextGameWhen(new Date(2026, 0, 6, 21, 0).toISOString(), now, 'es')).toEqual({ day: 'Mañana', time: 'a las 21:00' });
    expect(gameWhen(new Date(2026, 0, 5, 21, 0).toISOString(), 'es', new Date(now))?.relative).toBe('Hoy');
  });

  it('is never chosen automatically yet: a Spanish browser still starts in English', () => {
    const karma = (window as any).__karma__;
    (window as any).__karma__ = undefined;
    localStorage.removeItem('d24-language');
    spyOnProperty(navigator, 'languages', 'get').and.returnValue(['es-ES']);
    spyOnProperty(navigator, 'userAgent', 'get').and.returnValue('Mozilla/5.0 (Windows NT 10.0) Chrome/150');
    try {
      expect(detectInitialLanguage()).toBe('en');
      localStorage.setItem('d24-language', 'es');
      expect(detectInitialLanguage()).toBe('es');
    } finally {
      (window as any).__karma__ = karma;
    }
  });
});
