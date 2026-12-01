import { addDays, calendarLayout, weekStart } from './venue-calendar';
import { demoRequests } from './demo-venue-booking.service';

describe('venue calendar layout', () => {
  const courts = [
    { id: 1, name: 'Campo 1', sport: 'Padel', priceCents: 2400, slotMinutes: 90, active: true },
    { id: 2, name: 'Campo 2', sport: 'Padel', priceCents: 2800, slotMinutes: 90, active: true },
  ];
  const hours = [{ dayOfWeek: 2, openTime: '09:00', closeTime: '23:00' }];

  it('starts the week on Monday in Lisbon time', () => {
    expect(weekStart(new Date('2026-12-01T10:00:00Z'))).toBe('2026-11-30');
    expect(weekStart(new Date('2026-12-06T23:30:00Z'))).toBe('2026-11-30'); // Sunday 23:30 in Lisbon
    expect(weekStart(new Date('2026-06-07T23:30:00Z'))).toBe('2026-06-08'); // summer: already Monday 00:30 in Lisbon
  });

  it('places bookings by day, time and court lane, and leaves out declined ones', () => {
    const bookings: any[] = [
      { id: 1, status: 'PENDING', courtId: 2, courtName: 'Campo 2', requesterUsername: 'a', startAt: '2026-12-02T18:00:00Z', endAt: '2026-12-02T19:30:00Z', priceCents: 2800 },
      { id: 2, status: 'DECLINED', courtId: 1, courtName: 'Campo 1', requesterUsername: 'b', startAt: '2026-12-02T18:00:00Z', endAt: '2026-12-02T19:00:00Z', priceCents: 2400 },
    ];
    const dates = Array.from({ length: 7 }, (_, i) => addDays('2026-11-30', i));
    const layout = calendarLayout({ bookings, courts, hours, dates, courtId: null });
    expect(layout.start).toBe(9 * 60);
    expect(layout.end).toBe(23 * 60);
    const wed = layout.columns[2];
    expect(wed.blocks.length).toBe(1);
    expect(wed.blocks[0].lane).toBe(0);
    expect(wed.blocks[0].lanes).toBe(1); // alone at that time: full width
    expect(wed.blocks[0].top).toBeCloseTo((18 - 9) / 14 * 100, 3);
    const onlyCourt1 = calendarLayout({ bookings, courts, hours, dates, courtId: 1 });
    expect(onlyCourt1.columns.every(c => c.blocks.length === 0)).toBeTrue();
  });

  it('puts overlapping bookings side by side and leaves the others full width', () => {
    const b = (id: number, court: number, from: string, to: string) => ({ id, status: 'CONFIRMED', courtId: court, courtName: 'C' + court,
      requesterUsername: 'u', startAt: '2026-12-02T' + from + ':00Z', endAt: '2026-12-02T' + to + ':00Z', priceCents: null } as any);
    const layout = calendarLayout({ bookings: [b(1, 1, '18:00', '19:30'), b(2, 2, '19:00', '20:30'), b(3, 1, '21:00', '22:00')], courts, hours, dates: ['2026-12-02'], courtId: null });
    expect(layout.columns[0].blocks.map(x => [x.lane, x.lanes])).toEqual([[0, 2], [1, 2], [0, 1]]);
  });

  it('shows the demonstration bookings over the coming days', () => {
    const today = new Date();
    const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i)).concat(
      Array.from({ length: 7 }, (_, i) => addDays(weekStart(today, 1), i)));
    const layout = calendarLayout({ bookings: demoRequests(today), courts, hours, dates, courtId: null });
    expect(layout.columns.reduce((n, c) => n + c.blocks.length, 0)).toBe(6);
  });
});
