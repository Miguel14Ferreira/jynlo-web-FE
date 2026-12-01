import { DEFAULT_STANDINGS_SORT, nextStandingsSort, sortStandings } from './standings-sort';

describe('standings sort', () => {
  const rows = [
    { position: 1, name: 'Mestre', games: 12, wins: 7, losses: 5, winRate: 58, points: 21 },
    { position: 2, name: 'Borralho', games: 10, wins: 6, losses: 4, winRate: 60, points: 18 },
    { position: 3, name: 'Vasquinho', games: 6, wins: 4, losses: 2, winRate: 67, points: 12 },
  ];
  it('keeps the official order by default and sorts any column, highest first, then reversed', () => {
    expect(sortStandings(rows, DEFAULT_STANDINGS_SORT).map(r => r.name)).toEqual(['Mestre', 'Borralho', 'Vasquinho']);
    let sort = nextStandingsSort(DEFAULT_STANDINGS_SORT, 'winRate');
    expect(sortStandings(rows, sort).map(r => r.name)).toEqual(['Vasquinho', 'Borralho', 'Mestre']);
    sort = nextStandingsSort(sort, 'winRate');
    expect(sortStandings(rows, sort).map(r => r.name)).toEqual(['Mestre', 'Borralho', 'Vasquinho']);
    expect(sortStandings(rows, nextStandingsSort(sort, 'losses')).map(r => r.name)).toEqual(['Mestre', 'Borralho', 'Vasquinho']);
    expect(sortStandings(rows, nextStandingsSort(sort, 'name')).map(r => r.name)).toEqual(['Borralho', 'Mestre', 'Vasquinho']);
  });
});
