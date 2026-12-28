/**
 * Link to share on WhatsApp and other apps. On the production site it is jynlosports.com/s/…, which Render
 * rewrites to the API's share page: link previews get a real card (sport, place, time, free spots) and people
 * are sent straight on to the site. Elsewhere (development, previews) it is the plain site address.
 */
export const SHARE_API = 'https://jynlosports.com/s';
const PRODUCTION_API = 'https://api.jynlosports.com';

/** Post permalink with its own preview card; outside production it uses that environment's API share page. */
export function sharePostUrl(postId: number, apiUrl: string): string {
  const api = apiUrl.replace(/\/+$/, '');
  return api === PRODUCTION_API ? `${SHARE_API}/posts/${postId}` : `${api}/api/share/posts/${postId}`;
}

export function shareCardUrl(kind: 'sessions' | 'communities', id: number, origin: string): string {
  let host = '';
  try { host = new URL(origin).hostname; } catch { /* keep the plain link */ }
  if (host === 'jynlosports.com' || host === 'www.jynlosports.com') return `${SHARE_API}/${kind}/${id}`;
  const path = kind === 'sessions' ? '/sessions/' : '/menu/communities/';
  return new URL(path + id, origin).toString();
}
