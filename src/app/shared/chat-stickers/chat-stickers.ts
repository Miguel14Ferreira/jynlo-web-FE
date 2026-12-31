/**
 * Jynlo's own sports sticker pack for chats. A sticker travels as
 * "[JYNLO:STICKER:1]<id>" and is drawn locally from this catalogue, so nothing
 * is fetched and an unknown id simply shows as a plain message.
 * Keep in sync with the app (src/lib/chat-stickers.cjs).
 */
export interface ChatSticker { id: string; emoji: string; label: string; from: string; to: string; }

export const STICKER_MARKER = '[JYNLO:STICKER:1]';

export const CHAT_STICKERS: readonly ChatSticker[] = [
  { id: 'golo', emoji: '⚽', label: 'GOLO!', from: '#1fd1a5', to: '#0b7a6a' },
  { id: 'falta-1', emoji: '🙋', label: 'FALTA 1!', from: '#ffb347', to: '#e2672f' },
  { id: 'bora', emoji: '🔥', label: 'BORA JOGAR?', from: '#ff6b6b', to: '#c0392b' },
  { id: 'campeoes', emoji: '🏆', label: 'CAMPEÕES!', from: '#ffd84d', to: '#c99a06' },
  { id: 'bom-jogo', emoji: '🤝', label: 'BOM JOGO!', from: '#5fa8ff', to: '#2d5fc4' },
  { id: 'a-caminho', emoji: '🏃', label: 'A CAMINHO!', from: '#9b7bff', to: '#5a3fc0' },
  { id: 'atrasado', emoji: '⏰', label: 'VOU ATRASADO', from: '#ff8fb1', to: '#c23f6b' },
  { id: 'defesa', emoji: '🧤', label: 'QUE DEFESA!', from: '#4dd0e1', to: '#0f7f91' },
  { id: 'mvp', emoji: '⭐', label: 'MVP', from: '#ffe066', to: '#e0a800' },
  { id: 'revanche', emoji: '🔁', label: 'REVANCHE?', from: '#7ee08a', to: '#2f9e44' },
  { id: 'ace', emoji: '🎾', label: 'ACE!', from: '#d4f25c', to: '#8db600' },
  { id: 'cesto', emoji: '🏀', label: 'CESTO!', from: '#ff9f43', to: '#d35400' },
  { id: 'paguei', emoji: '💸', label: 'PAGUEI!', from: '#34d399', to: '#047857' },
  { id: 'dentro', emoji: '✅', label: 'ESTOU DENTRO!', from: '#22d3ee', to: '#0e7490' },
  { id: 'nao-posso', emoji: '😩', label: 'NÃO POSSO', from: '#a3a3c2', to: '#4b4b6b' },
  { id: 'smash', emoji: '🏓', label: 'SMASH!', from: '#f472b6', to: '#be185d' },
  { id: 'ponto', emoji: '🏐', label: 'PONTO!', from: '#60a5fa', to: '#1d4ed8' },
  { id: 'bora-correr', emoji: '👟', label: 'BORA CORRER!', from: '#fb923c', to: '#c2410c' },
  { id: 'valeu', emoji: '🙏', label: 'VALEU!', from: '#c4b5fd', to: '#6d28d9' },
];

export function encodeSticker(id: string): string | null {
  return CHAT_STICKERS.some(item => item.id === id) ? STICKER_MARKER + id : null;
}

export function readSticker(text: string | null | undefined): ChatSticker | null {
  if (!text || !text.startsWith(STICKER_MARKER)) return null;
  const id = text.slice(STICKER_MARKER.length);
  return CHAT_STICKERS.find(item => item.id === id) ?? null;
}
