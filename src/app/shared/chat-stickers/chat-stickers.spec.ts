import { CHAT_STICKERS, encodeSticker, readSticker } from './chat-stickers';

describe('chat stickers', () => {
  it('round-trips a known sticker and ignores unknown ids', () => {
    expect(readSticker(encodeSticker('golo'))?.label).toBe('GOLO!');
    expect(encodeSticker('nope')).toBeNull();
    expect(readSticker('[JYNLO:STICKER:1]nope')).toBeNull();
    expect(readSticker('olá')).toBeNull();
  });
  it('keeps ids short and safe for the server check', () => {
    for (const sticker of CHAT_STICKERS) expect(/^[a-z0-9-]{1,32}$/.test(sticker.id)).toBeTrue();
  });
});
