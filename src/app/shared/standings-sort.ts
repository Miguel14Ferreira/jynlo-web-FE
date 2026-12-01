/** Sorting a standings table by any column (click the header; click again to reverse). */
export type StandingsSortKey = 'position' | 'games' | 'wins' | 'draws' | 'losses' | 'winRate' | 'points' | 'name';
export interface StandingsSort { key: StandingsSortKey; dir: 'asc' | 'desc'; }
export const DEFAULT_STANDINGS_SORT: StandingsSort = { key: 'position', dir: 'asc' };

type Row = { position?: number; games?: number; wins?: number; draws?: number; losses?: number; winRate?: number; points?: number;
  name?: string; fullName?: string | null; username?: string | null };

function value(row: Row, key: StandingsSortKey, index: number): number | string {
  if (key === 'name') return (row.name ?? row.fullName ?? row.username ?? '').toLowerCase();
  if (key === 'winRate') return row.winRate ?? (row.games ? (row.wins ?? 0) / row.games * 100 : 0);
  if (key === 'position') return row.position ?? index + 1;
  return (row[key] as number | undefined) ?? 0;
}

/** A new sorted copy; ties keep the official order (points, then win %, …). */
export function sortStandings<T extends Row>(rows: readonly T[], sort: StandingsSort): T[] {
  const indexed = rows.map((row, index) => ({ row, index }));
  if (sort.key === 'position' && sort.dir === 'asc') return indexed.map(x => x.row);
  const sign = sort.dir === 'asc' ? 1 : -1;
  return indexed.sort((a, b) => {
    const va = value(a.row, sort.key, a.index), vb = value(b.row, sort.key, b.index);
    const c = typeof va === 'string' ? va.localeCompare(String(vb), 'pt') : (va as number) - (vb as number);
    return c !== 0 ? sign * c : a.index - b.index;
  }).map(x => x.row);
}

/** Clicking a header: numbers start from the highest (names A→Z); clicking the same header again reverses. */
export function nextStandingsSort(current: StandingsSort, key: StandingsSortKey): StandingsSort {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'name' || key === 'position' ? 'asc' : 'desc' };
}

export function sortIndicator(current: StandingsSort, key: StandingsSortKey): string {
  return current.key !== key ? '' : current.dir === 'asc' ? ' ▲' : ' ▼';
}

/** Any table: sort by a column key with a value getter. Empty values ('—') always go last. */
export interface ColumnSort { key: string; dir: 'asc' | 'desc'; }
/** Columns where a smaller number is better (or text), so the first click sorts upwards. */
const ASC_FIRST = new Set(['position', 'name', 'bestFinish']);

export function sortRowsBy<T>(rows: readonly T[], sort: ColumnSort | undefined,
                              get: (row: T, key: string) => number | string | null | undefined): T[] {
  const indexed = rows.map((row, index) => ({ row, index }));
  if (!sort || (sort.key === 'position' && sort.dir === 'asc')) return indexed.map(x => x.row);
  const sign = sort.dir === 'asc' ? 1 : -1;
  return indexed.sort((a, b) => {
    const va = get(a.row, sort.key), vb = get(b.row, sort.key);
    const ea = va == null || va === '', eb = vb == null || vb === '';
    if (ea || eb) return ea === eb ? a.index - b.index : ea ? 1 : -1;
    const c = typeof va === 'string' || typeof vb === 'string'
      ? String(va).localeCompare(String(vb), 'pt') : (va as number) - (vb as number);
    return c !== 0 ? sign * c : a.index - b.index;
  }).map(x => x.row);
}

export function nextColumnSort(current: ColumnSort | undefined, key: string): ColumnSort {
  if (current?.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: ASC_FIRST.has(key) ? 'asc' : 'desc' };
}

export function columnIndicator(current: ColumnSort | undefined, key: string): string {
  return current?.key !== key ? '' : current.dir === 'asc' ? ' ▲' : ' ▼';
}
