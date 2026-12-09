/**
 * A game's time is the time where it is played, never the time of the device that creates it.
 * Jynlo's games are in Portugal: mainland and Madeira keep Lisbon time, the Azores one hour less.
 */
export type PortugalZone = 'Europe/Lisbon' | 'Atlantic/Azores';

/** The Azores lie far west of everything else (about 25° to 31° W). */
export function portugalZone(latitude?: number | null, longitude?: number | null): PortugalZone {
  return longitude != null && Number.isFinite(longitude) && longitude < -24 && latitude != null && latitude > 36 && latitude < 40.5
    ? 'Atlantic/Azores' : 'Europe/Lisbon';
}

function offsetMinutes(instant: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(instant));
  const n = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return Math.round((asUtc - instant) / 60000);
}

/** "2026-12-10T19:00" read as a clock time in that zone, as an instant (ms), or NaN. */
export function zoneWallTimeToMillis(local: string, zone: PortugalZone = 'Europe/Lisbon'): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local || '');
  if (!m) return NaN;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let instant = guess - offsetMinutes(guess, zone) * 60000;
  // Near a clock change the offset at the guess can differ from the one at the answer.
  instant = guess - offsetMinutes(instant, zone) * 60000;
  return instant;
}

export function zoneWallTimeToIso(local: string, zone: PortugalZone = 'Europe/Lisbon'): string {
  const millis = zoneWallTimeToMillis(local, zone);
  return Number.isFinite(millis) ? new Date(millis).toISOString() : '';
}

/** True when this device keeps a different clock from the zone right now (someone abroad, or a wrong setting). */
export function deviceClockDiffers(zone: PortugalZone = 'Europe/Lisbon', now = Date.now()): boolean {
  return -new Date(now).getTimezoneOffset() !== offsetMinutes(now, zone);
}

/** Between 01:00 and 05:59 a game time is far more often a mistake than a plan. */
export function isSmallHours(local: string): boolean {
  const m = /T(\d{2}):/.exec(local || '');
  return !!m && +m[1] >= 1 && +m[1] < 6;
}

/** The clock time in the zone at an instant, as "2026-12-10T19:00" (what a datetime-local input expects). */
export function zoneWallTime(instant: number, zone: PortugalZone = 'Europe/Lisbon'): string {
  if (!Number.isFinite(instant)) return '';
  return new Date(instant + offsetMinutes(instant, zone) * 60000).toISOString().slice(0, 16);
}

/** Offset of the zone at an instant, as Angular's DatePipe wants it ("+0100", "-0100", "+0000"). */
export function zoneOffsetString(instant: number, zone: string = 'Europe/Lisbon'): string {
  const minutes = offsetMinutes(instant, zone);
  const abs = Math.abs(minutes);
  return (minutes < 0 ? '-' : '+') + String(Math.floor(abs / 60)).padStart(2, '0') + String(abs % 60).padStart(2, '0');
}

/** A Date whose local getters (getHours, getDate…) read the zone's clock at that instant. */
export function shiftToZone(date: Date, zone: string = 'Europe/Lisbon'): Date {
  const ms = date.getTime();
  if (!Number.isFinite(ms)) return date;
  return new Date(ms + (offsetMinutes(ms, zone) + date.getTimezoneOffset()) * 60000);
}
