/** Instagram-style Story stickers. Positions are percentages of the Story frame (same as the app). */
export type StickerType = 'TEXT' | 'COUNTDOWN' | 'GAME' | 'MENTION' | 'POLL' | 'QUESTION';
export interface StorySticker {
  type: StickerType; x: number; y: number; rotation?: number; scale?: number;
  color?: string; style?: string; text?: string; endsAt?: string; sessionId?: number; username?: string; options?: string[];
}

/** Poll totals and question answers (answers are only returned to the author). */
export interface StickerResults {
  polls: Array<{ index: number; counts: number[]; myVote: number | null }>;
  answered: number[];
  answers: Array<{ index: number; username: string; displayName: string; text: string; createdAt: string }>;
  author?: boolean;
}
export const STICKER_COLORS: Record<string, string> = {
  white: '#FFFFFF', black: '#111111', mint: '#3DCDA5', yellow: '#F5C542', red: '#F2564B', blue: '#4C8DF6'
};
const TYPES: StickerType[] = ['TEXT', 'COUNTDOWN', 'GAME', 'MENTION', 'POLL', 'QUESTION'];

export function parseStickers(raw: unknown): StorySticker[] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((s): s is StorySticker => !!s && typeof s === 'object' && TYPES.includes((s as StorySticker).type))
      .map(s => ({ ...s, x: clamp(s.x, 50), y: clamp(s.y, 50) }));
  } catch { return []; }
}

function clamp(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : fallback;
}

export function countdownLabel(endsAt: string | undefined, now = Date.now()): string {
  const end = Date.parse(endsAt || '');
  if (!Number.isFinite(end)) return '';
  let left = Math.max(0, Math.floor((end - now) / 1000));
  if (left === 0) return '';
  const d = Math.floor(left / 86400); left -= d * 86400;
  const h = Math.floor(left / 3600); left -= h * 3600;
  const m = Math.floor(left / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function hasInteractiveStickers(list: StorySticker[]): boolean {
  return list.some(s => s.type === 'POLL' || s.type === 'QUESTION');
}
