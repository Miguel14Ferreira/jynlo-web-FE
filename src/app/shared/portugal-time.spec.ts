import { deviceClockDiffers, isSmallHours, portugalZone, zoneWallTimeToIso } from './portugal-time';

describe('Portugal time for games', () => {
  it('reads the clock time in Lisbon, in winter and in summer, whatever the device', () => {
    expect(zoneWallTimeToIso('2026-12-10T19:00')).toBe('2026-12-10T19:00:00.000Z');
    expect(zoneWallTimeToIso('2026-07-10T19:00')).toBe('2026-07-10T18:00:00.000Z');
  });

  it('uses Azores time for games in the Azores', () => {
    expect(portugalZone(37.75, -25.65)).toBe('Atlantic/Azores');
    expect(portugalZone(38.72, -9.14)).toBe('Europe/Lisbon');
    expect(portugalZone(32.65, -16.92)).toBe('Europe/Lisbon');
    expect(zoneWallTimeToIso('2026-12-10T19:00', 'Atlantic/Azores')).toBe('2026-12-10T20:00:00.000Z');
  });

  it('flags small hours and answers about the device clock without throwing', () => {
    expect(isSmallHours('2026-12-10T03:00')).toBeTrue();
    expect(isSmallHours('2026-12-10T00:30')).toBeFalse();
    expect(isSmallHours('2026-12-10T21:00')).toBeFalse();
    expect(typeof deviceClockDiffers()).toBe('boolean');
    expect(zoneWallTimeToIso('broken')).toBe('');
  });
});
