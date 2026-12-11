import { passwordTooLong, utf8Bytes } from './password-rules';

describe('password rules (BCrypt 72 bytes)', () => {
  it('counts bytes, not characters', () => {
    expect(utf8Bytes('ã')).toBe(2);
    expect(passwordTooLong('a'.repeat(72))).toBeFalse();
    expect(passwordTooLong('a'.repeat(73))).toBeTrue();
    expect(passwordTooLong('ã'.repeat(37))).toBeTrue();
  });
});
