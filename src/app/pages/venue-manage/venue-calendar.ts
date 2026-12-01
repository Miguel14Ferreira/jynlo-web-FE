import { BookingCourt, BookingHours, VenueBooking } from '../../services/venue-booking.service';

const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export interface CalendarBlock {
  id: number; status: VenueBooking['status']; paid: boolean; claimed: boolean; courtName: string; user: string;
  priceCents: number | null; top: number; height: number; lane: number; lanes: number; startMin: number; endMin: number;
}
export interface CalendarColumn { date: string; day: number; blocks: CalendarBlock[]; }
export interface CalendarLayout { start: number; end: number; columns: CalendarColumn[]; ticks: { minutes: number; top: number; label: string }[]; lanes: number; }

/** Lisbon calendar date (YYYY-MM-DD) and minutes since midnight of an instant. */
export function lisbonParts(iso: string): { date: string; minutes: number } {
  const p: Record<string, string> = {};
  for (const x of fmt.formatToParts(new Date(iso))) p[x.type] = x.value;
  return { date: `${p['year']}-${p['month']}-${p['day']}`, minutes: (Number(p['hour']) % 24) * 60 + Number(p['minute']) };
}
export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
/** 1 = Monday … 7 = Sunday. */
export function isoDay(date: string): number { const d = new Date(date + 'T12:00:00Z').getUTCDay(); return d === 0 ? 7 : d; }
/** Monday of the Lisbon week containing `now`, moved by `weeks`. */
export function weekStart(now: Date, weeks = 0): string {
  const today = lisbonParts(now.toISOString()).date;
  return addDays(today, 1 - isoDay(today) + 7 * weeks);
}
const toMin = (hhmm: string) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
export const hhmm = (min: number) => String(Math.floor(min / 60) % 24).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0');

/**
 * Lays out a venue's bookings for the given Lisbon dates: one column per date and a lane per court
 * (a single lane when one court is chosen). Declined and cancelled requests are left out.
 */
export function calendarLayout(input: { bookings: VenueBooking[]; courts: BookingCourt[]; hours: BookingHours[]; dates: string[]; courtId: number | null }): CalendarLayout {
  const { bookings, courts, hours, dates, courtId } = input;
  const lanes = 1;
  const live = (bookings || []).filter(b => (b.status === 'PENDING' || b.status === 'CONFIRMED') && (courtId == null || b.courtId === courtId));
  let start = Infinity, end = -Infinity;
  for (const h of hours || []) { start = Math.min(start, toMin(h.openTime)); end = Math.max(end, toMin(h.closeTime) || 24 * 60); }
  const placed = live.map(b => {
    const s = lisbonParts(b.startAt), e = lisbonParts(b.endAt);
    return { b, date: s.date, startMin: s.minutes, endMin: e.date === s.date ? e.minutes : 24 * 60 };
  }).filter(x => dates.includes(x.date));
  for (const x of placed) { start = Math.min(start, x.startMin); end = Math.max(end, x.endMin); }
  if (!isFinite(start)) { start = 8 * 60; end = 23 * 60; }
  start = Math.floor(start / 60) * 60; end = Math.min(24 * 60, Math.ceil(end / 60) * 60);
  if (end - start < 60) end = start + 60;
  const span = end - start;
  const columns = dates.map(date => {
    const day = placed.filter(x => x.date === date).sort((p, q) => p.startMin - q.startMin || p.endMin - q.endMin);
    const lanesOf = overlapLanes(day);
    return { date, day: isoDay(date), blocks: day.map((x, i) => ({
      id: x.b.id, status: x.b.status, paid: !!x.b.paidConfirmedAt, claimed: !!x.b.paidClaimedAt,
      courtName: x.b.courtName || '', user: x.b.requesterUsername, priceCents: x.b.priceCents,
      top: (x.startMin - start) / span * 100, height: Math.max(2, (x.endMin - x.startMin) / span * 100),
      lane: lanesOf[i].lane, lanes: lanesOf[i].lanes, startMin: x.startMin, endMin: x.endMin })) };
  });
  const ticks = [];
  for (let m = start; m <= end; m += 60) ticks.push({ minutes: m, top: (m - start) / span * 100, label: hhmm(m) });
  return { start, end, columns, ticks, lanes };
}

/** Side-by-side lanes only where bookings overlap in time; a booking on its own takes the full width. */
export function overlapLanes(sorted: { startMin: number; endMin: number }[]): { lane: number; lanes: number }[] {
  const out: { lane: number; lanes: number }[] = [];
  let group: number[] = [], ends: number[] = [], groupEnd = -1;
  const close = () => { const n = Math.max(1, ends.length); for (const i of group) out[i].lanes = n; group = []; ends = []; };
  sorted.forEach((x, i) => {
    if (x.startMin >= groupEnd) { close(); groupEnd = -1; }
    let lane = ends.findIndex(e => e <= x.startMin);
    if (lane < 0) { lane = ends.length; ends.push(x.endMin); } else ends[lane] = x.endMin;
    out[i] = { lane, lanes: 1 }; group.push(i); groupEnd = Math.max(groupEnd, x.endMin);
  });
  close();
  return out;
}
