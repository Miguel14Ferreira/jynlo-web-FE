/** A location deliberately shared in chat: "📍 … (±N m)" plus a Google Maps link with coordinates. */
export interface ChatLocation { lat: number; lng: number; url: string; label: string; accuracy: number | null; }

const LINK = /https:\/\/www\.google\.com\/maps\?q=(-?\d{1,3}(?:\.\d{1,8})?),(-?\d{1,3}(?:\.\d{1,8})?)(?=$|\s)/g;

/** The text sent for a position (also understood by the app, which already shares this link). */
export function chatLocationText(lat: number, lng: number, accuracy: number | null): string {
  const acc = accuracy != null && Number.isFinite(accuracy) ? ` (±${Math.max(1, Math.round(accuracy))} m)` : '';
  return `📍 A minha localização${acc}\nhttps://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** Only messages that are just a location (label + link) become a map card; other text stays text. */
export function readChatLocation(text: string | null | undefined): ChatLocation | null {
  if (typeof text !== 'string' || text.length > 400) return null;
  const links = [...text.matchAll(LINK)];
  if (links.length !== 1) return null;
  const [url, la, ln] = links[0];
  const lat = Number(la), lng = Number(ln);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const rest = text.replace(url, '').trim();
  if (rest.length > 120 || rest.includes('http')) return null;
  const accMatch = rest.match(/\(±(\d{1,5}) m\)/);
  return { lat, lng, url, label: rest || '📍', accuracy: accMatch ? Number(accMatch[1]) : null };
}

/** OpenStreetMap embed centred on the point with a marker (numbers only, never user text). */
export function osmEmbedUrl(lat: number, lng: number): string {
  const dLat = 0.0025, dLng = 0.004;
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map(n => n.toFixed(6)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
