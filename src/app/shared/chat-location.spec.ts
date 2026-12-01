import { chatLocationText, osmEmbedUrl, readChatLocation } from './chat-location';

describe('chat location', () => {
  it('round-trips a shared position with its accuracy', () => {
    const text = chatLocationText(38.7469, -9.1823, 7.6);
    const loc = readChatLocation(text)!;
    expect(loc.lat).toBeCloseTo(38.7469, 5);
    expect(loc.lng).toBeCloseTo(-9.1823, 5);
    expect(loc.accuracy).toBe(8);
    expect(loc.url).toBe('https://www.google.com/maps?q=38.746900,-9.182300');
  });
  it('reads the link the app sends on its own', () => {
    expect(readChatLocation('https://www.google.com/maps?q=38.74690,-9.18230')?.lat).toBeCloseTo(38.7469, 4);
  });
  it('leaves ordinary text, other links and impossible points alone', () => {
    expect(readChatLocation('Estrada de Benfica 773')).toBeNull();
    expect(readChatLocation('vê https://evil.example e https://www.google.com/maps?q=1,2')).toBeNull();
    expect(readChatLocation('https://www.google.com/maps?q=95,10')).toBeNull();
  });
  it('builds a numbers-only OpenStreetMap embed', () => {
    expect(osmEmbedUrl(38.7, -9.1)).toContain('marker=38.700000,-9.100000');
  });
});
