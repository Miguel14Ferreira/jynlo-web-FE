import { TestBed } from '@angular/core/testing';
import { ZoomableImageComponent } from './zoomable-image.component';

describe('ZoomableImageComponent', () => {
  it('zooms in and out with the buttons, up to 5× and back to 1:1', () => {
    TestBed.configureTestingModule({ imports: [ZoomableImageComponent] });
    const f = TestBed.createComponent(ZoomableImageComponent);
    f.componentRef.setInput('src', 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const zoomIn = el.querySelector<HTMLButtonElement>('[data-test="zoom-in"]')!;
    for (let i = 0; i < 6; i++) { zoomIn.click(); f.detectChanges(); }
    expect(f.componentInstance.scale).toBe(5);
    expect(zoomIn.disabled).toBeTrue();
    el.querySelector<HTMLButtonElement>('[data-test="zoom-reset"]')!.click();
    f.detectChanges();
    expect(f.componentInstance.scale).toBe(1);
    expect(el.querySelector<HTMLImageElement>('[data-test="zoom-image"]')!.style.transform).toContain('scale(1)');
  });

  it('the mouse wheel zooms without scrolling the page', () => {
    TestBed.configureTestingModule({ imports: [ZoomableImageComponent] });
    const f = TestBed.createComponent(ZoomableImageComponent);
    f.componentRef.setInput('src', 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
    f.detectChanges();
    const event = new WheelEvent('wheel', { deltaY: -100, cancelable: true });
    f.componentInstance.onWheel(event);
    expect(event.defaultPrevented).toBeTrue();
    expect(f.componentInstance.scale).toBeGreaterThan(1);
  });
});
