/** A person in a followers / following list (only the fields the search needs). */
export interface FollowListPerson { username: string; nickname?: string | null; fullName?: string | null }

const fold = (value: string | null | undefined) =>
  String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** People whose name, nickname or @username contain the search (accents and case ignored). */
export function filterFollowList<T extends FollowListPerson>(people: T[], query: string): T[] {
  const q = fold(query).replace(/^@/, '');
  if (!q) return people;
  return people.filter(p => [p.username, p.nickname, p.fullName].some(v => fold(v).includes(q)));
}
