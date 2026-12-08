import { INSTALL_DISMISS_DAYS, installMode } from './install-prompt.component';

describe('installMode', () => {
  const now = Date.UTC(2026, 11, 8);
  const base = { platform: 'android' as const, standalone: false, hasPrompt: true, dismissedAt: null, now };

  it('offers the install button on Android when the browser allows it', () => {
    expect(installMode(base)).toBe('prompt');
    expect(installMode({ ...base, hasPrompt: false })).toBeNull();
  });

  it('shows the Share-menu steps on iPhone and iPad', () => {
    expect(installMode({ ...base, platform: 'ios', hasPrompt: false })).toBe('ios');
  });

  it('offers nothing on computers or when already installed', () => {
    expect(installMode({ ...base, platform: null })).toBeNull();
    expect(installMode({ ...base, standalone: true })).toBeNull();
    expect(installMode({ ...base, platform: 'ios', hasPrompt: false, standalone: true })).toBeNull();
  });

  it('stays quiet for 30 days after "not now"', () => {
    const day = 86_400_000;
    expect(installMode({ ...base, dismissedAt: now - 2 * day })).toBeNull();
    expect(installMode({ ...base, dismissedAt: now - (INSTALL_DISMISS_DAYS + 1) * day })).toBe('prompt');
  });
});
