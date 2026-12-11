import { appTranslate } from '../i18n/i18n.service';
import { SessionDetail } from '../pages/model/session-detail';

/** Result IDs and scores must originate from the authorised official-result API. */
export interface OfficialGameScore {
  sessionId: number;
  roundId: number;
  scoreA: number | null;
  scoreB: number | null;
}

/** Shares only a public final score; never participant names or private details. */
export function publicSessionResultMessage(
  game: SessionDetail | null | undefined, result: OfficialGameScore | null | undefined
): string | null {
  if (!game || game.canSharePublicly !== true || game.status !== 'COMPLETED'
      || !result || result.sessionId !== game.id
      || !Number.isSafeInteger(game.id) || game.id <= 0
      || !Number.isSafeInteger(result.roundId) || result.roundId <= 0
      || !Number.isSafeInteger(result.scoreA) || (result.scoreA ?? -1) < 0
      || !Number.isSafeInteger(result.scoreB) || (result.scoreB ?? -1) < 0) {
    return null;
  }
  const sport = typeof game.sport === 'string' ? game.sport.trim().slice(0, 60) : '';
  return appTranslate('🏆 Resultado oficial Jynlo') + '\n'
    + (sport ? sport + ' · ' : '') + appTranslate('Equipa A {{a}} — {{b}} Equipa B', {a: result.scoreA ?? '', b: result.scoreB ?? ''}) + '\n'
    + 'https://jynlosports.com/sessions/' + game.id;
}

/** What the post-game recap needs; only fields the viewer is already allowed to see. */
export interface GameRecapInput {
  id: number;
  sport?: string | null;
  gameDate?: string | null;
  place?: string | null;
  status?: string | null;
  participantCount?: number | null;
  score?: { a: number; b: number } | null;
  outcome?: 'A' | 'B' | 'DRAW' | null;
  goals?: number | null;
}

/**
 * Short recap a player sends to the group after the game. Never names players:
 * the link opens the full game for those who can see it. Plain text (no emoji)
 * so it survives every chat encoding.
 */
export function gameRecapMessage(g: GameRecapInput | null | undefined, locale = 'pt-PT', now = Date.now()): string | null {
  // Games are not moved to COMPLETED by the server: «over» = start time passed, not cancelled, result recorded.
  if (!g || g.status === 'CANCELLED' || !Number.isSafeInteger(g.id) || g.id <= 0) return null;
  const startsAt = g.gameDate ? Date.parse(g.gameDate) : NaN;
  if (!Number.isFinite(startsAt) || startsAt > now) return null;
  const okScore = !!g.score && Number.isSafeInteger(g.score.a) && Number.isSafeInteger(g.score.b)
    && g.score.a >= 0 && g.score.b >= 0;
  if (!okScore && !g.outcome) return null;
  const clean = (v: string | null | undefined) => (v || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
  const lines: string[] = [];
  const sport = clean(g.sport);
  lines.push(appTranslate('Jogo terminado') + (sport ? ' · ' + sport : ''));
  const start = g.gameDate ? Date.parse(g.gameDate) : NaN;
  const place = clean(g.place);
  const when = Number.isFinite(start)
    ? new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(start)) : '';
  if (when || place) lines.push([when, place].filter(Boolean).join(' · '));
  if (okScore) lines.push(appTranslate('Equipa A {{a}} — {{b}} Equipa B', { a: g.score!.a, b: g.score!.b }));
  else lines.push(appTranslate(g.outcome === 'A' ? 'Ganhou a Equipa A' : g.outcome === 'B' ? 'Ganhou a Equipa B' : 'Empate'));
  const extra: string[] = [];
  if (Number.isSafeInteger(g.goals) && (g.goals ?? 0) > 0) extra.push(appTranslate('{{n}} golos', { n: g.goals! }));
  if (Number.isSafeInteger(g.participantCount) && (g.participantCount ?? 0) > 0)
    extra.push(appTranslate('{{n}} jogadores', { n: g.participantCount! }));
  if (extra.length) lines.push(extra.join(' · '));
  lines.push(appTranslate('Vê o jogo na Jynlo:') + ' https://jynlosports.com/sessions/' + g.id);
  return lines.join('\n');
}
