import { INSTALL_DISMISS_DAYS, installMode } from './install-prompt.component';

describe('installMode', () => {
  const now = Date.UTC(2026, 11, 30);
  const day = 86_400_000;
  const base = { platform: 'android' as const, standalone: false, dismissedAt: null, now };

  it('sends Android phones to Google Play and iPhones to the App Store', () => {
    expect(installMode(base)).toBe('android');
    expect(installMode({ ...base, platform: 'ios' })).toBe('ios');
  });

  it('offers nothing on computers or inside the installed site', () => {
    expect(installMode({ ...base, platform: null })).toBeNull();
    expect(installMode({ ...base, standalone: true })).toBeNull();
  });

  it('stays quiet for 30 days after "not now"', () => {
    expect(installMode({ ...base, dismissedAt: now - 2 * day })).toBeNull();
    expect(installMode({ ...base, dismissedAt: now - (INSTALL_DISMISS_DAYS + 1) * day })).toBe('android');
  });
});
