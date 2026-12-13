import { SessionSummaryComponent, decodeJwtSubject, gameWhen } from './session-summary.component';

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

describe('session summary: bring a friend', () => {
  const make = (over: any = {}) => {
    const c: any = Object.create(SessionSummaryComponent.prototype);
    c.me = 'ana'; c.roster = []; c.bringFriendDismissed = false; c.cdr = { markForCheck() {} };
    c.session = { id: 4242, status: 'OPEN', joined: true, creatorUsername: 'rui', maxParticipants: 10, participantCount: 6,
      gameDate: new Date(Date.now() + 86400000).toISOString(), canSharePublicly: true, ...over };
    return c;
  };
  afterEach(() => { try { localStorage.removeItem('jynlo.bringFriend.4242'); } catch {} });

  it('asks a player of an open public game with free places to share it', () => {
    const c = make();
    expect(c.spotsLeft).toBeGreaterThan(0);
    expect(c.bringFriendVisible).toBeTrue();
  });

  it('stays quiet for the organiser, a full or private game, and after «Agora não»', () => {
    expect(make({ creatorUsername: 'ana' }).bringFriendVisible).toBeFalse();
    expect(make({ canSharePublicly: false }).bringFriendVisible).toBeFalse();
    expect(make({ joined: false }).bringFriendVisible).toBeFalse();
    expect(make({ status: 'CANCELLED' }).bringFriendVisible).toBeFalse();
    const c = make();
    c.dismissBringFriend();
    expect(c.bringFriendVisible).toBeFalse();
    expect(make().bringFriendVisible).toBeFalse();
  });
});
