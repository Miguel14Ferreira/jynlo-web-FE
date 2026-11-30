import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../i18n/translate.pipe';

export const PHOTO_CROP_SIZE = 640;
export const PHOTO_CROP_MAX_ZOOM = 4;

/**
 * Where the image sits inside a square frame of `frame` px, at `zoom` (1 = covers the frame)
 * and an offset in px from the centre, kept inside so the frame never shows an empty edge.
 */
export function photoCropPlacement(imageWidth: number, imageHeight: number, frame: number,
                                   zoom: number, offsetX: number, offsetY: number) {
  const z = Math.max(1, Math.min(PHOTO_CROP_MAX_ZOOM, Number.isFinite(zoom) ? zoom : 1));
  const scale = Math.max(frame / imageWidth, frame / imageHeight) * z;
  const width = imageWidth * scale, height = imageHeight * scale;
  const maxX = (width - frame) / 2, maxY = (height - frame) / 2;
  const x = Math.max(-maxX, Math.min(maxX, Number.isFinite(offsetX) ? offsetX : 0));
  const y = Math.max(-maxY, Math.min(maxY, Number.isFinite(offsetY) ? offsetY : 0));
  return { zoom: z, width, height, offsetX: x, offsetY: y,
    left: (frame - width) / 2 + x, top: (frame - height) / 2 + y };
}

/** A big preview of a new photo: zoom with the slider or the wheel, drag to frame it, then save. */
@Component({
  selector: 'app-photo-crop-dialog',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (file) {
      <div class="photo-crop" role="dialog" aria-modal="true" [attr.aria-label]="title | t" (click)="cancel()">
        <div class="photo-crop__card" (click)="$event.stopPropagation()">
          <h2>{{ title | t }}</h2>
          <p class="photo-crop__hint">{{ 'Arrasta para enquadrar e usa o zoom para aproximar.' | t }}</p>
          <div class="photo-crop__frame" [class.round]="round" [style.width.px]="frame" [style.height.px]="frame"
               (pointerdown)="dragStart($event)" (pointermove)="dragMove($event)" (pointerup)="dragEnd()"
               (pointercancel)="dragEnd()" (wheel)="wheel($event)">
            @if (url && placement; as p) {
              <img [src]="url" alt="" draggable="false"
                   [style.width.px]="p.width" [style.height.px]="p.height"
                   [style.left.px]="p.left" [style.top.px]="p.top">
            } @else {
              <span class="photo-crop__loading">{{ 'A carregar…' | t }}</span>
            }
          </div>
          <label class="photo-crop__zoom">
            <span aria-hidden="true">−</span>
            <input type="range" min="1" [max]="maxZoom" step="0.01" [value]="zoom"
                   [attr.aria-label]="'Zoom' | t" (input)="setZoom(+$any($event.target).value)">
            <span aria-hidden="true">+</span>
          </label>
          @if (error) { <p class="photo-crop__error" role="alert">{{ error | t }}</p> }
          <div class="photo-crop__actions">
            <button type="button" class="jynlo-action jynlo-action--neutral" (click)="cancel()">{{ 'common.cancel' | t }}</button>
            <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="!placement || busy" (click)="save()">
              {{ (busy ? 'A preparar…' : 'Usar esta fotografia') | t }}</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .photo-crop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px;
      background: rgba(2, 10, 16, .78); }
    .photo-crop__card { width: min(100%, 420px); display: grid; gap: 12px; justify-items: center; padding: 20px;
      border-radius: 18px; border: 1px solid rgba(96, 176, 182, .45); background: #0b2230; color: #ecfffa; }
    .photo-crop__card h2 { margin: 0; font-size: 1.1rem; }
    .photo-crop__hint { margin: 0; font-size: .82rem; color: #9fc4c9; text-align: center; }
    .photo-crop__frame { position: relative; overflow: hidden; border-radius: 16px; background: #061820;
      touch-action: none; cursor: grab; user-select: none; box-shadow: 0 0 0 2px rgba(124, 246, 223, .55); }
    .photo-crop__frame.round { border-radius: 50%; }
    .photo-crop__frame:active { cursor: grabbing; }
    .photo-crop__frame img { position: absolute; max-width: none; pointer-events: none; }
    .photo-crop__loading { position: absolute; inset: 0; display: grid; place-items: center; font-size: .85rem; color: #9fc4c9; }
    .photo-crop__zoom { width: 100%; display: flex; align-items: center; gap: 10px; font-weight: 800; color: #7cf6df; }
    .photo-crop__zoom input { flex: 1; accent-color: #2ce0c6; }
    .photo-crop__error { margin: 0; color: #ffbdc0; font-size: .85rem; }
    .photo-crop__actions { width: 100%; display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
  `]
})
export class PhotoCropDialogComponent implements OnChanges, OnDestroy {
  /** The chosen photo; the dialog opens while it is set. */
  @Input() file: File | null = null;
  @Input() title = 'Ajustar fotografia';
  @Input() round = true;
  @Output() cropped = new EventEmitter<File>();
  @Output() cancelled = new EventEmitter<void>();

  readonly maxZoom = PHOTO_CROP_MAX_ZOOM;
  frame = 300;
  url = '';
  zoom = 1;
  offsetX = 0;
  offsetY = 0;
  busy = false;
  error = '';
  private image: HTMLImageElement | null = null;
  private drag: { x: number; y: number; ox: number; oy: number; id: number } | null = null;

  constructor(private readonly cdr: ChangeDetectorRef) {}

  get placement() {
    return this.image ? photoCropPlacement(this.image.naturalWidth, this.image.naturalHeight, this.frame,
      this.zoom, this.offsetX, this.offsetY) : null;
  }

  ngOnChanges(): void {
    this.release();
    this.zoom = 1; this.offsetX = 0; this.offsetY = 0; this.error = ''; this.busy = false;
    if (!this.file) return;
    this.frame = typeof window !== 'undefined' ? Math.max(200, Math.min(320, window.innerWidth - 100)) : 300;
    this.url = URL.createObjectURL(this.file);
    const img = new Image();
    img.onload = () => { if (img.src === this.url) { this.image = img; this.cdr.markForCheck(); } };
    img.onerror = () => { this.error = 'feedback.image.choose'; this.cdr.markForCheck(); };
    img.src = this.url;
  }

  ngOnDestroy(): void { this.release(); }

  @HostListener('document:keydown.escape')
  onEscape(): void { if (this.file) this.cancel(); }

  setZoom(value: number): void {
    this.zoom = Math.max(1, Math.min(PHOTO_CROP_MAX_ZOOM, value));
    this.keepInside();
  }

  wheel(event: WheelEvent): void {
    event.preventDefault();
    this.setZoom(this.zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08));
  }

  dragStart(event: PointerEvent): void {
    if (!this.image) return;
    this.drag = { x: event.clientX, y: event.clientY, ox: this.offsetX, oy: this.offsetY, id: event.pointerId };
    try { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); } catch { /* old browsers */ }
  }

  dragMove(event: PointerEvent): void {
    if (!this.drag || event.pointerId !== this.drag.id) return;
    this.offsetX = this.drag.ox + event.clientX - this.drag.x;
    this.offsetY = this.drag.oy + event.clientY - this.drag.y;
    this.keepInside();
  }

  dragEnd(): void { this.drag = null; }

  cancel(): void { this.release(); this.cancelled.emit(); }

  save(): void {
    const p = this.placement;
    if (!p || !this.image || this.busy) return;
    this.busy = true;
    const ratio = PHOTO_CROP_SIZE / this.frame;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PHOTO_CROP_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) { this.busy = false; this.error = 'feedback.image.choose'; return; }
    ctx.fillStyle = '#061820';
    ctx.fillRect(0, 0, PHOTO_CROP_SIZE, PHOTO_CROP_SIZE);
    ctx.drawImage(this.image, p.left * ratio, p.top * ratio, p.width * ratio, p.height * ratio);
    const name = (this.file?.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
    canvas.toBlob(blob => {
      this.busy = false;
      if (!blob) { this.error = 'feedback.image.choose'; this.cdr.markForCheck(); return; }
      this.cropped.emit(new File([blob], name, { type: 'image/jpeg' }));
      this.release();
      this.cdr.markForCheck();
    }, 'image/jpeg', 0.9);
  }

  private keepInside(): void {
    const p = this.placement;
    if (p) { this.offsetX = p.offsetX; this.offsetY = p.offsetY; }
    this.cdr.markForCheck();
  }

  private release(): void {
    if (this.url) { try { URL.revokeObjectURL(this.url); } catch { /* ignore */ } }
    this.url = '';
    this.image = null;
    this.drag = null;
  }
}
