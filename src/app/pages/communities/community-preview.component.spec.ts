import { previewAge, previewFriendsLine, CommunityPreview } from './community-preview.component';

const p: CommunityPreview = { publicCommunity: true, memberCount: 24, createdAt: null, city: null, gamesLast30Days: 3,
  friendCount: 1, members: [{ username: 'joao', fullName: 'João', nickname: null, profilePicUrl: null, friend: true, role: 'MEMBER' }],
  admins: [], upcoming: [] };

describe('community preview helpers', () => {
  it('names a friend first', () => {
    expect(previewFriendsLine(p)).toBe('João e mais 23 jogam aqui');
    expect(previewFriendsLine({ ...p, friendCount: 3 })).toBe('João e mais 2 contactos estão aqui');
    expect(previewFriendsLine({ ...p, members: [] })).toBeNull();
  });

  it('says how old the community is', () => {
    const now = Date.parse('2026-11-29T12:00:00Z');
    expect(previewAge('2026-11-20T12:00:00Z', now)).toBe('Criada este mês');
    expect(previewAge('2026-08-20T12:00:00Z', now)).toBe('Existe há 3 meses');
    expect(previewAge('2024-10-01T12:00:00Z', now)).toBe('Existe há 2 anos');
    expect(previewAge(null, now)).toBeNull();
  });
});
