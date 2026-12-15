import { isSingleEmoji, withSkinTone } from './emoji-utils';

describe('emoji utils', () => {
  it('accepts any single emoji, like the server does for reactions', () => {
    for (const e of ['👍', '❤️', '😂', '🖕🏻', '🇵🇹', '👨‍👩‍👧', '🏳️‍🌈', '🙏🏽', '⚽', '1️⃣']) {
      expect(isSingleEmoji(e)).withContext(e).toBeTrue();
    }
  });

  it('rejects text, several emojis and empty values', () => {
    for (const e of [null, '', 'a', 'ok', '1', '👍👍', '👍 ', '<b>', '😂a']) {
      expect(isSingleEmoji(e)).withContext(String(e)).toBeFalse();
    }
  });

  it('puts the skin tone right after the first character', () => {
    expect(withSkinTone('🖕', '\u{1F3FB}')).toBe('🖕🏻');
    expect(withSkinTone('✌️', '\u{1F3FD}')).toBe('✌🏽');
    expect(withSkinTone('👍', '')).toBe('👍');
  });
});
