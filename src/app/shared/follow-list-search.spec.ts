import { filterFollowList } from './follow-list-search';

describe('filterFollowList', () => {
  const people = [
    { username: 'rui_v', nickname: 'Rui', fullName: 'Rui Varela' },
    { username: 'mariaj', nickname: null, fullName: 'Maria João' },
    { username: 'zé', fullName: 'José Lopes' },
  ];
  it('finds people by name, nickname or @username, ignoring accents and case', () => {
    expect(filterFollowList(people, '').length).toBe(3);
    expect(filterFollowList(people, 'varela').map(p => p.username)).toEqual(['rui_v']);
    expect(filterFollowList(people, '@MARIA').map(p => p.username)).toEqual(['mariaj']);
    expect(filterFollowList(people, 'joao').map(p => p.username)).toEqual(['mariaj']);
    expect(filterFollowList(people, 'jose').map(p => p.username)).toEqual(['zé']);
    expect(filterFollowList(people, 'xyz')).toEqual([]);
  });
});
