/**
 * Date and time picked as two simple fields (day + hour) instead of one datetime-local box,
 * which some phone browsers (for example links opened inside WhatsApp) show as a bare
 * number field. Values stay in the datetime-local format "YYYY-MM-DDTHH:mm" (local time).
 */
export interface QuickDay { label: string; value: string; }

export const QUICK_TIMES = ['18:00', '19:00', '20:00', '21:00'];

const pad = (n: number) => String(n).padStart(2, '0');

export function localDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayPart(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value || '') ? value.slice(0, 10) : '';
}

export function timePart(value: string): string {
  const m = /T(\d{2}:\d{2})/.exec(value || '');
  return m ? m[1] : '';
}

/** Both parts → "YYYY-MM-DDTHH:mm"; either missing → '' (the form then asks for it). */
export function joinDayTime(day: string, time: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? `${day}T${time}` : '';
}

/** "Hoje", "Amanhã" and the next Saturday (skipped when it is already one of those). */
export function quickDays(now: Date): QuickDay[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
  const days: QuickDay[] = [
    { label: 'Hoje', value: localDay(today) },
    { label: 'Amanhã', value: localDay(tomorrow) },
  ];
  const saturday = new Date(today);
  saturday.setDate(today.getDate() + ((6 - today.getDay() + 7) % 7));
  const sat = localDay(saturday);
  if (!days.some(d => d.value === sat)) days.push({ label: 'Sábado', value: sat });
  return days;
}

/** Opens the native calendar or clock when the field itself is tapped, where the browser allows it. */
export function openNativePicker(event: Event): void {
  const input = event.target as (HTMLInputElement & { showPicker?: () => void }) | null;
  if (!input || input.disabled || typeof input.showPicker !== 'function') return;
  try { input.showPicker(); } catch { /* not allowed here (e.g. not a user gesture): typing still works */ }
}
