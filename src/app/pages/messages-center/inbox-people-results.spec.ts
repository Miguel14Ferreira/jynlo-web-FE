import { rankPeople } from './inbox-people-results.component';

describe('inbox "Mais contas" ranking', () => {
  const p = (username: string, fullName: string) => ({ username, fullName } as any);
  it('puts username matches first and leaves out yourself and people already in the list', () => {
    const list = [p('ana.cris', 'Ana Cristina'), p('cristiano', 'Cristiano R'), p('tmf14', 'Cristiano Eu'), p('joao', 'Cris Silva'), p('rui', 'Rui Costa')];
    const ranked = rankPeople(list, 'cris', ['rui'], 'TMF14').map(x => x.username);
    expect(ranked).toEqual(['cristiano', 'ana.cris', 'joao']);
  });
});
