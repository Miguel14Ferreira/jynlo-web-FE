/** Skin tones in the same order as WhatsApp: none, then light to dark. */
export const SKIN_TONES = ['', '\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'] as const;

/** Puts the skin tone after the first character (dropping a following variation selector). */
export function withSkinTone(emoji: string, tone: string): string {
  if (!tone) return emoji;
  const first = String.fromCodePoint(emoji.codePointAt(0)!);
  const rest = emoji.slice(first.length).replace(/^️/, '');
  return first + tone + rest;
}

const PICTOGRAPHIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u;
const ALLOWED_PART = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[‍️⃣#*0-9]|[\u{E0020}-\u{E007F}])+$/u;

/** One emoji only (as the server accepts for reactions): no text and never two emojis. */
export function isSingleEmoji(value: string | null | undefined): boolean {
  if (!value || value.length > 16 || !PICTOGRAPHIC.test(value) || !ALLOWED_PART.test(value)) return false;
  const Segmenter = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<unknown> } }).Segmenter;
  if (!Segmenter) return true;
  return Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(value)).length === 1;
}
