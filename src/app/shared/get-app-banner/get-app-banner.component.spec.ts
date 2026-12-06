import { detectPlatform } from './get-app-banner.component';

describe('detectPlatform', () => {
  it('recognises Android, iPhone and iPad, and nothing on computers', () => {
    expect(detectPlatform('Mozilla/5.0 (Linux; Android 14; SM-S918B)')).toBe('android');
    expect(detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios');
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('ios');
    expect(detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBeNull();
    expect(detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBeNull();
  });
});
