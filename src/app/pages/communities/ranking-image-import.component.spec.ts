import { rankingTableToCsv } from './ranking-image-import.component';

describe('rankingTableToCsv', () => {
  it('builds a CSV the spreadsheet import understands, quoting what needs quoting', () => {
    const csv = rankingTableToCsv(['Nome', 'Pontos'], [['Ferreirinha', '12'], ['Silva, J.', '9'], ['O "Mestre"', '7']]);
    expect(csv).toBe('Nome,Pontos\nFerreirinha,12\n"Silva, J.",9\n"O ""Mestre""",7\n');
  });
});
