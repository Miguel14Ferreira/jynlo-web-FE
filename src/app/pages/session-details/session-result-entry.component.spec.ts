import { resultRequest } from './session-result-entry.component';

describe('resultRequest', () => {
  it('sends only who played, with their team, and the winner', () => {
    const req = resultRequest([
      { username: 'TMF14', label: 'Ferreirinha', team: 'B', played: true },
      { username: 'guest:1', label: 'Vasquinho', team: 'A', played: true },
      { username: 'guest:2', label: 'Tiago', team: 'A', played: false },
      { username: 'guest:3', label: 'Novo', team: '', played: true }
    ], 'DRAW');
    expect(req).toEqual({ outcome: 'DRAW', players: [{ username: 'TMF14', team: 'B' }, { username: 'guest:1', team: 'A' }] });
  });
});
