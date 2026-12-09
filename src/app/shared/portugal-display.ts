import { DatePipe } from '@angular/common';
import { deviceClockDiffers, shiftToZone, zoneOffsetString } from './portugal-time';

/**
 * Games happen in Portugal, so their times are shown in Portugal's time, also to someone
 * whose device is set to another country's clock. Devices on a Portuguese clock (mainland,
 * Madeira, Azores) are left exactly as they are.
 */
const PORTUGUESE_ZONES = ['Europe/Lisbon', 'Atlantic/Madeira', 'Atlantic/Azores'];
const DISPLAY_ZONE = 'Europe/Lisbon';
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

let active = false;

export function deviceTimeZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; }
}

export function deviceAbroad(zone = deviceTimeZone()): boolean {
  return zone ? !PORTUGUESE_ZONES.includes(zone) : deviceClockDiffers();
}

export function portugalDisplayActive(): boolean { return active; }

/** The date to read with getHours()/getDate() for what the screen shows. */
export function displayDate(date: Date): Date {
  return active ? shiftToZone(date, DISPLAY_ZONE) : date;
}

function withZone<T extends object>(options: T | undefined): T {
  return options && (options as { timeZone?: string }).timeZone
    ? options : { ...(options || {}), timeZone: DISPLAY_ZONE } as T;
}

/** Called once, before the app starts. Returns whether the device is abroad and times were set to Portugal. */
export function installPortugalDisplay(zone = deviceTimeZone()): boolean {
  if (active || !deviceAbroad(zone)) return active;
  active = true;

  const Original = Intl.DateTimeFormat;
  const Patched = function (this: unknown, locales?: string | string[], options?: Intl.DateTimeFormatOptions) {
    return new Original(locales, withZone(options));
  } as unknown as typeof Intl.DateTimeFormat;
  (Patched as unknown as { prototype: unknown }).prototype = Original.prototype;
  (Patched as unknown as { supportedLocalesOf: unknown }).supportedLocalesOf = Original.supportedLocalesOf.bind(Original);
  (Intl as unknown as { DateTimeFormat: unknown }).DateTimeFormat = Patched;

  for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
    const original = Date.prototype[name];
    Date.prototype[name] = function (this: Date, locales?: string | string[], options?: Intl.DateTimeFormatOptions) {
      return original.call(this, locales, withZone(options));
    };
  }

  const transform = DatePipe.prototype.transform as (...args: unknown[]) => string | null;
  (DatePipe.prototype as unknown as { transform: unknown }).transform = function (
    this: DatePipe, value: unknown, format?: string, timezone?: string, locale?: string): string | null {
    if (timezone == null && value != null && value !== '' && !(typeof value === 'string' && DATE_ONLY.test(value))) {
      const ms = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(String(value));
      if (Number.isFinite(ms)) timezone = zoneOffsetString(ms, DISPLAY_ZONE);
    }
    return transform.call(this, value, format, timezone, locale);
  };
  return true;
}
