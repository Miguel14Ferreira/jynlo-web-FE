/** Virtual backgrounds offered in calls (sport scenes plus calm options). */
export interface CallBackgroundImage { id: string; label: string; file: string; }

export const CALL_BACKGROUND_IMAGES: readonly CallBackgroundImage[] = [
  { id: 'jynlo', label: 'Jynlo Connect', file: 'assets/jynlo-connect-background.svg' },
  { id: 'jynlo-suave', label: 'Jynlo suave', file: 'assets/call-backgrounds/jynlo-suave.svg' },
  { id: 'estadio', label: 'Estádio', file: 'assets/call-backgrounds/estadio.svg' },
  { id: 'relvado', label: 'Relvado', file: 'assets/call-backgrounds/relvado.svg' },
  { id: 'padel', label: 'Padel', file: 'assets/call-backgrounds/padel.svg' },
  { id: 'terra-batida', label: 'Terra batida', file: 'assets/call-backgrounds/terra-batida.svg' },
  { id: 'pavilhao', label: 'Pavilhão', file: 'assets/call-backgrounds/pavilhao.svg' },
  { id: 'pista', label: 'Pista', file: 'assets/call-backgrounds/pista.svg' },
  { id: 'balneario', label: 'Balneário', file: 'assets/call-backgrounds/balneario.svg' },
  { id: 'praia', label: 'Praia', file: 'assets/call-backgrounds/praia.svg' },
  { id: 'montanha', label: 'Montanha', file: 'assets/call-backgrounds/montanha.svg' },
  { id: 'sala', label: 'Sala', file: 'assets/call-backgrounds/sala.svg' },
];

export function callBackgroundImage(id: string): CallBackgroundImage | undefined {
  return CALL_BACKGROUND_IMAGES.find(item => item.id === id);
}
/** A background from the user's own photo, kept only in this browser (never uploaded). */
export const CUSTOM_BACKGROUND_ID = 'custom';
const CUSTOM_BACKGROUND_KEY = 'jynlo:call-bg-custom';
export function customBackgroundUrl(): string | null {
  try {
    const value = typeof localStorage === 'undefined' ? null : localStorage.getItem(CUSTOM_BACKGROUND_KEY);
    return value && value.startsWith('data:image/') ? value : null;
  } catch { return null; }
}
export function saveCustomBackground(dataUrl: string): boolean {
  try { localStorage.setItem(CUSTOM_BACKGROUND_KEY, dataUrl); return true; } catch { return false; }
}
export function removeCustomBackground(): void {
  try { localStorage.removeItem(CUSTOM_BACKGROUND_KEY); } catch { /* private mode */ }
}
/** Shrinks a photo to 1280x720 (cover) as JPEG so it fits in the browser and processes fast. */
export function photoToBackground(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) { reject(new Error('not an image')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w = 1280, h = 720;
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('no canvas');
        const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch (e) { reject(e); } finally { URL.revokeObjectURL(url); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable image')); };
    img.src = url;
  });
}
export function isCallBackground(value: unknown): boolean {
  return value === 'none' || value === 'blur' || (typeof value === 'string' && !!callBackgroundImage(value))
    || (value === CUSTOM_BACKGROUND_ID && !!customBackgroundUrl());
}
