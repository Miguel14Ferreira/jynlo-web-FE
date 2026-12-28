import { shareCardUrl, sharePostUrl } from './share-card-url';

describe('shareCardUrl', () => {
  it('uses the API share page on the production site so previews show the game', () => {
    expect(shareCardUrl('sessions', 12, 'https://jynlosports.com')).toBe('https://jynlosports.com/s/sessions/12');
    expect(shareCardUrl('communities', 4, 'https://www.jynlosports.com')).toBe('https://jynlosports.com/s/communities/4');
  });

  it('keeps plain site links elsewhere', () => {
    expect(shareCardUrl('sessions', 12, 'https://desporto24-dev.onrender.com')).toBe('https://desporto24-dev.onrender.com/sessions/12');
    expect(shareCardUrl('communities', 4, 'http://localhost:4200')).toBe('http://localhost:4200/menu/communities/4');
  });
});

describe('sharePostUrl', () => {
  it('uses jynlosports.com/s on production', () => {
    expect(sharePostUrl(991, 'https://api.jynlosports.com/')).toBe('https://jynlosports.com/s/posts/991');
  });

  it('uses that environment\'s API share page elsewhere', () => {
    expect(sharePostUrl(991, 'http://localhost:8080')).toBe('http://localhost:8080/api/share/posts/991');
    expect(sharePostUrl(991, 'https://api.d24sports.com')).toBe('https://api.d24sports.com/api/share/posts/991');
  });
});
