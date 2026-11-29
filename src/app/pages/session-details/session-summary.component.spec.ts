import { decodeJwtSubject, gameWhen } from './session-summary.component';

describe('session summary helpers', () => {
  it('describes when the game is, in the words people use', () => {
    const now = new Date(2026, 10, 29, 20, 0);
    expect(gameWhen(new Date(2026, 10, 30, 21, 0).toISOString(), false, now))
      .toEqual({ date: 'Segunda, 30/11', time: '21:00', relative: 'Amanhã' });
    expect(gameWhen('not a date', false, now)).toBeNull();
  });

  it('reads the signed-in username from the token without trusting a broken one', () => {
    const payload = btoa(JSON.stringify({ sub: 'TMF14' })).replace(/=+$/, '');
    expect(decodeJwtSubject('x.' + payload + '.y')).toBe('TMF14');
    expect(decodeJwtSubject('garbage')).toBeNull();
    expect(decodeJwtSubject(null)).toBeNull();
  });
});
