import { gameRecapMessage } from './session-result-share';

describe('gameRecapMessage', () => {
  const base = { id: 42, sport: 'Futebol', gameDate: '2026-11-28T19:00:00Z', place: 'Colégio Pio XII',
    status: 'OPEN', participantCount: 10, score: { a: 5, b: 3 }, goals: 8 };

  it('sums up a finished game without naming anyone', () => {
    const m = gameRecapMessage(base)!;
    expect(m).toContain('Futebol');
    expect(m).toContain('Colégio Pio XII');
    expect(m).toContain('5 — 3');
    expect(m).toContain('8');
    expect(m).toContain('https://jynlosports.com/sessions/42');
  });

  it('uses the winner when no score was typed', () => {
    expect(gameRecapMessage({ ...base, score: null, outcome: 'B' })).toContain('Equipa B');
  });

  it('is not offered before the game is over or without a result', () => {
    expect(gameRecapMessage({ ...base, status: 'CANCELLED' })).toBeNull();
    expect(gameRecapMessage({ ...base, gameDate: '2999-01-01T10:00:00Z' })).toBeNull();
    expect(gameRecapMessage({ ...base, score: null, outcome: null })).toBeNull();
    expect(gameRecapMessage(null)).toBeNull();
  });
});

