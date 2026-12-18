import { of } from 'rxjs';
import { SessionPaymentsPanelComponent } from './session-payments-panel.component';

describe('SessionPaymentsPanelComponent «Não recebi» and confirm-claimed', () => {
  function make(players: any[]) {
    const payments = {
      notReceived: jasmine.createSpy('notReceived').and.returnValue(of({ players: [] })),
      confirmMany: jasmine.createSpy('confirmMany').and.returnValue(of({ players: [] })),
    } as any;
    const c = new SessionPaymentsPanelComponent(payments, { markForCheck() {}, detectChanges() {} } as any);
    c.sessionId = 9;
    c.data = { method: 'MBWAY', players, playerCount: players.length, confirmedCount: 0 } as any;
    return { c, payments };
  }

  it('confirms only the players who said they paid', () => {
    const { c, payments } = make([
      { username: 'joao', claimedAt: '2026-12-18T10:00:00Z' },
      { username: 'vasco', claimedAt: '2026-12-18T10:01:00Z' },
      { username: 'tomas' },
      { username: 'rui', claimedAt: '2026-12-18T10:02:00Z', confirmedAt: '2026-12-18T10:05:00Z' },
    ]);
    expect(c.claimedPending()).toEqual(['joao', 'vasco']);
    c.confirmClaimed();
    expect(payments.confirmMany).toHaveBeenCalledWith(9, ['joao', 'vasco'], true);
    expect(c.lastBatch).toEqual(['joao', 'vasco']);
  });

  it('«Não recebi» calls the server for that player', () => {
    const { c, payments } = make([{ username: 'joao', claimedAt: '2026-12-18T10:00:00Z' }]);
    c.notReceived('joao');
    expect(payments.notReceived).toHaveBeenCalledWith(9, 'joao');
  });
});
