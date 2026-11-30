import { formatDuration, gameResultFormat, parseDuration, raceRequest, resultRequest } from './session-result-entry.component';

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

describe('race results', () => {
  it('sends the finishing order of those who took part, with optional times', () => {
    const req = raceRequest([
      { username: 'bea', label: 'Bea', team: '', played: true, time: '25:40' },
      { username: 'ana', label: 'Ana', team: 'A', played: false },
      { username: 'guest:4', label: 'Rui', team: '', played: true, time: '' },
      { username: 'carla', label: 'Carla', team: '', played: true, time: '1:02:30' }
    ]);
    expect(req).toEqual({ outcome: null, players: [
      { username: 'bea', position: 1, elapsedSeconds: 1540 },
      { username: 'guest:4', position: 2, elapsedSeconds: null },
      { username: 'carla', position: 3, elapsedSeconds: 3750 }
    ] });
  });

  it('reads and writes times as h:mm:ss, m:ss or seconds', () => {
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('95')).toBe(95);
    expect(parseDuration('25:40')).toBe(1540);
    expect(parseDuration('1:02:30')).toBe(3750);
    expect(parseDuration('12,5')).toBe(12.5);
    expect(parseDuration('abc')).toBeNaN();
    expect(parseDuration('0')).toBeNaN();
    expect(formatDuration(1540)).toBe('25:40');
    expect(formatDuration(3750)).toBe('1:02:30');
    expect(formatDuration(null)).toBe('');
  });
});

describe('gameResultFormat', () => {
  it('records each sport family in its own way', () => {
    expect(gameResultFormat('Futebol')).toBe('teams');
    expect(gameResultFormat('Basquetebol')).toBe('teams');
    expect(gameResultFormat('Padel')).toBe('teams');
    expect(gameResultFormat('Judo')).toBe('teams');
    expect(gameResultFormat('Corrida')).toBe('race');
    expect(gameResultFormat('Natação')).toBe('race');
    expect(gameResultFormat('Atletismo')).toBe('placement');
    expect(gameResultFormat('Snowboard')).toBe('placement');
    expect(gameResultFormat('Golfe')).toBe('placement');
    expect(gameResultFormat('Surf')).toBe('placement');
    expect(gameResultFormat('Yoga')).toBe('none');
    expect(gameResultFormat('Caminhada')).toBe('none');
  });
});
