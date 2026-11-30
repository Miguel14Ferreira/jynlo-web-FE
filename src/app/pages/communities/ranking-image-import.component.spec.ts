import { rankingTableToCsv } from './ranking-image-import.component';

describe('rankingTableToCsv', () => {
  it('builds a CSV the spreadsheet import understands, quoting what needs quoting', () => {
    const csv = rankingTableToCsv(['Nome', 'Pontos'], [['Ferreirinha', '12'], ['Silva, J.', '9'], ['O "Mestre"', '7']]);
    expect(csv).toBe('Nome,Pontos\nFerreirinha,12\n"Silva, J.",9\n"O ""Mestre""",7\n');
  });
});

import { wideToRounds } from './ranking-image-import.component';

describe('wideToRounds', () => {
  it('turns one column per game into one row per player and game', () => {
    const out = wideToRounds(['Row Labels', '31 Ago', '7 Set', '14 Set', 'Grand Total', 'Win %', '23 Nov CNG'],
      [['Mestre', '3', '', '3', '18', '60%', ''], ['Estanqueiro', '0', '3', '0', '15', '50%', '']]);
    expect(out).toEqual({ columns: ['Jogador', 'Data', 'Resultado'], rows: [
      ['Mestre', '31 Ago', 'V'], ['Mestre', '14 Set', 'V'],
      ['Estanqueiro', '31 Ago', 'D'], ['Estanqueiro', '7 Set', 'V'], ['Estanqueiro', '14 Set', 'D']] });
  });

  it('leaves an ordinary standings table alone', () => {
    expect(wideToRounds(['Nome', 'J', 'V', 'Pts'], [['Mestre', '6', '4', '13']])).toBeNull();
  });
});
