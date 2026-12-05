/** Presentation-only mapping for notification summaries and inbox list cards.
 * Never parse, render or fetch remote GIF payloads in previews. */
export type ChatMediaPreviewKind = 'sticker' | 'gif' | 'photo' | 'voice' | 'document' | 'attachment';

export function chatMediaPreviewKind(raw: string | null | undefined): ChatMediaPreviewKind | null {
  if (!raw) return null;
  if (raw.startsWith('[JYNLO:STICKER:1]') || raw === '🏷️ Sticker') return 'sticker';
  if (raw.startsWith('[JYNLO:GIPHY:1]') || raw === '🎞️ GIF') return 'gif';
  if (raw === '🖼️ Fotografia') return 'photo';
  if (raw === '🎤 Mensagem de voz') return 'voice';
  if (raw === '📄 Documento') return 'document';
  if (raw === '📎 Anexo') return 'attachment';
  return null;
}

export function chatMediaPreviewForAttachment(mime: string | null | undefined): ChatMediaPreviewKind | null {
  if (!mime) return null;
  const type = mime.toLowerCase();
  if (type === 'image/gif') return 'gif';
  if (type.startsWith('image/')) return 'photo';
  // The app records voice notes as AAC in MPEG-4 (audio/mp4); the site records WebM/Ogg Opus.
  if (type === 'audio/webm' || type === 'audio/ogg' || type === 'audio/mp4') return 'voice';
  if (type === 'application/pdf' || type === 'text/plain' || type === 'text/csv'
      || type.startsWith('application/vnd.openxmlformats-officedocument.')) return 'document';
  return 'attachment';
}

export function chatMediaPreviewKey(
  raw: string | null | undefined,
  username: string | null | undefined
): string | null {
  const kind = chatMediaPreviewKind(raw);
  if (!kind) return null;
  if (kind === 'gif') return username?.trim()
    ? 'notification.chatGifPreviewWithSender' : 'notification.chatGifPreview';
  return 'notification.chatMedia.' + kind + (username?.trim() ? '.withSender' : '');
}
