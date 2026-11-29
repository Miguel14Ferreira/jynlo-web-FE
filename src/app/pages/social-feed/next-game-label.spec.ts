import { nextGameWhen } from './next-game-label';

describe('nextGameWhen', () => {
  const now = new Date(2026, 10, 29, 18, 0).getTime();
  it('says tomorrow, today, weekday or soon', () => {
    expect(nextGameWhen(new Date(2026, 10, 30, 21, 0).toISOString(), now)).toEqual({ day: 'Amanhã', time: 'às 21:00' });
    expect(nextGameWhen(new Date(2026, 10, 29, 23, 30).toISOString(), now)).toEqual({ day: 'Hoje', time: 'às 23:30' });
    expect(nextGameWhen(new Date(2026, 10, 29, 20, 0).toISOString(), now).day).toBe('Daqui a 2 h');
    expect(nextGameWhen(new Date(2026, 11, 3, 20, 0).toISOString(), now).day).toBe('Quinta');
    expect(nextGameWhen(new Date(2026, 11, 3, 20, 0).toISOString(), now, 'en').day).toBe('Thursday');
  });
});
