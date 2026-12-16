import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, Input, ViewChild, inject } from '@angular/core';
import { TranslatePipe } from '../i18n/translate.pipe';

const MIN = 1;
const MAX = 5;

/**
 * Full-screen chat image you can actually read: click to zoom in (2×) and again to go back, mouse wheel or
 * pinch up to 5×, drag to move, double click or «1:1» to reset, plus +/− buttons. Clicks never close the viewer.
 */
@Component({
  selector: 'app-zoomable-image',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #stage class="zoom-stage" [class.is-zoomed]="scale > 1" [class.is-dragging]="dragging"
      (click)="$event.stopPropagation()" (wheel)="onWheel($event)"
      (pointerdown)="onPointerDown($event)" (pointermove)="onPointerMove($event)"
      (pointerup)="onPointerUp($event)" (pointercancel)="onPointerUp($event)" (dblclick)="reset()">
      <img [src]="src" [alt]="alt" draggable="false" data-test="zoom-image"
        [style.transform]="'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')'">
    </div>
    <div class="zoom-controls" role="toolbar" [attr.aria-label]="'Zoom da imagem' | t" (click)="$event.stopPropagation()">
      <button type="button" data-test="zoom-out" [disabled]="scale <= 1" (click)="zoomBy(1 / 1.5)" [attr.aria-label]="'Afastar' | t" [title]="'Afastar' | t">−</button>
      <span aria-live="polite">{{ percent }}%</span>
      <button type="button" data-test="zoom-in" [disabled]="scale >= 5" (click)="zoomBy(1.5)" [attr.aria-label]="'Aproximar' | t" [title]="'Aproximar' | t">+</button>
      <button type="button" data-test="zoom-reset" [disabled]="scale === 1" (click)="reset()" [attr.aria-label]="'Tamanho original' | t" [title]="'Tamanho original' | t">1:1</button>
    </div>
  `,
  styles: [`
    :host{display:flex;align-items:center;justify-content:center;width:100%;height:100%;position:relative}
    .zoom-stage{width:100%;height:92vh;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:zoom-in;touch-action:none;user-select:none}
    .zoom-stage.is-zoomed{cursor:grab}
    .zoom-stage.is-dragging{cursor:grabbing}
    img{display:block;max-width:100%;max-height:92vh;object-fit:contain;border-radius:10px;box-shadow:0 16px 75px #0008;transform-origin:center center;transition:transform .12s ease-out;will-change:transform}
    .is-dragging img{transition:none}
    .zoom-controls{position:absolute;bottom:18px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:999px;background:#0b2a35e6;border:1px solid #ffffff30;box-shadow:0 8px 30px #0008}
    .zoom-controls button{min-width:40px;min-height:36px;border:1px solid #ffffff40;border-radius:999px;background:#173b45;color:#fff;font:inherit;font-weight:800;cursor:pointer}
    .zoom-controls button:disabled{opacity:.45;cursor:default}
    .zoom-controls button:focus-visible{outline:2px solid #91f5df;outline-offset:2px}
    .zoom-controls span{min-width:52px;text-align:center;color:#e6fbf7;font-weight:800;font-size:.9rem}
  `]
})
export class ZoomableImageComponent {
  @Input({ required: true }) src = '';
  @Input() alt = '';
  @ViewChild('stage', { static: true }) stage!: ElementRef<HTMLElement>;
  private readonly cdr = inject(ChangeDetectorRef);

  scale = 1;
  tx = 0;
  ty = 0;
  dragging = false;
  private pointers = new Map<number, { x: number; y: number }>();
  private moved = false;
  private pinchDistance = 0;
  private downAt = { x: 0, y: 0 };

  get percent(): number { return Math.round(this.scale * 100); }

  reset(): void { this.scale = 1; this.tx = 0; this.ty = 0; this.cdr.markForCheck(); }

  /** Zoom keeping the given point (relative to the stage centre) under the cursor. */
  zoomBy(factor: number, at?: { x: number; y: number }): void {
    const next = Math.min(MAX, Math.max(MIN, this.scale * factor));
    if (next === this.scale) return;
    if (next === 1) { this.reset(); return; }
    const p = at ?? { x: 0, y: 0 };
    const ratio = next / this.scale;
    this.tx = p.x - (p.x - this.tx) * ratio;
    this.ty = p.y - (p.y - this.ty) * ratio;
    this.scale = next;
    this.clamp();
    this.cdr.markForCheck();
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    this.zoomBy(event.deltaY < 0 ? 1.2 : 1 / 1.2, this.fromCentre(event.clientX, event.clientY));
  }

  onPointerDown(event: PointerEvent): void {
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try { (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId); } catch { /* not capturable */ }
    this.moved = false;
    this.downAt = { x: event.clientX, y: event.clientY };
    if (this.pointers.size === 2) this.pinchDistance = this.distance();
  }

  onPointerMove(event: PointerEvent): void {
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;
    const current = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, current);
    if (this.pointers.size === 2) {
      const d = this.distance();
      if (this.pinchDistance > 0 && d > 0) {
        const [a, b] = [...this.pointers.values()];
        this.zoomBy(d / this.pinchDistance, this.fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2));
      }
      this.pinchDistance = d;
      this.moved = true;
      return;
    }
    if (Math.abs(current.x - this.downAt.x) + Math.abs(current.y - this.downAt.y) > 4) this.moved = true;
    if (this.scale > 1 && this.moved) {
      this.dragging = true;
      this.tx += current.x - previous.x;
      this.ty += current.y - previous.y;
      this.clamp();
      this.cdr.markForCheck();
    }
  }

  onPointerUp(event: PointerEvent): void {
    const wasTap = this.pointers.size === 1 && !this.moved && event.type === 'pointerup';
    this.pointers.delete(event.pointerId);
    if (this.pointers.size < 2) this.pinchDistance = 0;
    this.dragging = false;
    // A plain click: 2× at that point, or back to fit when already zoomed.
    if (wasTap) {
      if (this.scale > 1) this.reset();
      else this.zoomBy(2, this.fromCentre(event.clientX, event.clientY));
    }
    this.cdr.markForCheck();
  }

  private distance(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private fromCentre(x: number, y: number): { x: number; y: number } {
    const box = this.stage?.nativeElement?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return { x: x - (box.left + box.width / 2), y: y - (box.top + box.height / 2) };
  }

  /** Never lets the picture slide completely out of view. */
  private clamp(): void {
    const box = this.stage?.nativeElement?.getBoundingClientRect();
    const w = box?.width || 800, h = box?.height || 600;
    const maxX = (w * (this.scale - 1)) / 2 + w * 0.25;
    const maxY = (h * (this.scale - 1)) / 2 + h * 0.25;
    this.tx = Math.max(-maxX, Math.min(maxX, this.tx));
    this.ty = Math.max(-maxY, Math.min(maxY, this.ty));
  }
}
