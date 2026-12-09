import { deviceClockDiffers, isSmallHours, portugalZone, shiftToZone, zoneOffsetString, zoneWallTime, zoneWallTimeToIso } from './portugal-time';
import { deviceAbroad } from './portugal-display';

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

  it('reads an instant back as Portugal clock time, in winter and in summer', () => {
    expect(zoneWallTime(Date.parse('2026-12-10T19:00:00Z'))).toBe('2026-12-10T19:00');
    expect(zoneWallTime(Date.parse('2026-07-10T18:00:00Z'))).toBe('2026-07-10T19:00');
    expect(zoneWallTime(Date.parse('2026-12-10T19:00:00Z'), 'Atlantic/Azores')).toBe('2026-12-10T18:00');
    expect(zoneWallTime(NaN)).toBe('');
  });

  it('gives the offset Angular\'s date pipe needs', () => {
    expect(zoneOffsetString(Date.parse('2026-12-10T19:00:00Z'))).toBe('+0000');
    expect(zoneOffsetString(Date.parse('2026-07-10T19:00:00Z'))).toBe('+0100');
    expect(zoneOffsetString(Date.parse('2026-12-10T19:00:00Z'), 'Atlantic/Azores')).toBe('-0100');
  });

  it('shifts a date so its local getters read Portugal time', () => {
    const shifted = shiftToZone(new Date(Date.parse('2026-07-10T18:30:00Z')));
    expect(shifted.getHours()).toBe(19);
    expect(shifted.getMinutes()).toBe(30);
  });

  it('only treats clocks outside Portugal as abroad', () => {
    expect(deviceAbroad('Europe/Lisbon')).toBeFalse();
    expect(deviceAbroad('Atlantic/Madeira')).toBeFalse();
    expect(deviceAbroad('Atlantic/Azores')).toBeFalse();
    expect(deviceAbroad('America/Sao_Paulo')).toBeTrue();
  });
});
