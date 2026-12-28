import { dayPart, joinDayTime, quickDays, timePart } from './date-time-quick';

describe('date-time-quick', () => {
  it('splits and joins local datetime values', () => {
    expect(dayPart('2099-10-15T20:30')).toBe('2099-10-15');
    expect(timePart('2099-10-15T20:30')).toBe('20:30');
    expect(joinDayTime('2099-10-15', '20:30')).toBe('2099-10-15T20:30');
    expect(joinDayTime('2099-10-15', '')).toBe('');
    expect(joinDayTime('', '20:30')).toBe('');
  });

  it('offers today, tomorrow and the next Saturday without repeats', () => {
    const wednesday = new Date(2026, 11, 30, 10, 0);
    expect(quickDays(wednesday)).toEqual([
      { label: 'Hoje', value: '2026-12-30' },
      { label: 'Amanhã', value: '2026-12-31' },
      { label: 'Sábado', value: '2027-01-02' },
    ]);
    const friday = new Date(2027, 0, 1, 10, 0);
    expect(quickDays(friday).map(d => d.label)).toEqual(['Hoje', 'Amanhã']);
    const saturday = new Date(2027, 0, 2, 10, 0);
    expect(quickDays(saturday).map(d => d.label)).toEqual(['Hoje', 'Amanhã']);
  });
});
