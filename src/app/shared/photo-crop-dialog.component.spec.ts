import { photoCropPlacement } from './photo-crop-dialog.component';

describe('photoCropPlacement', () => {
  it('covers the square frame and never leaves an empty edge', () => {
    const p = photoCropPlacement(1200, 800, 300, 1, 0, 0);
    expect(p.height).toBe(300);
    expect(p.width).toBe(450);
    expect(p.left).toBe(-75);
    expect(p.top).toBe(0);
    const dragged = photoCropPlacement(1200, 800, 300, 1, 500, 500);
    expect(dragged.offsetX).toBe(75);
    expect(dragged.offsetY).toBe(0);
  });

  it('zooms between 1x and 4x', () => {
    expect(photoCropPlacement(600, 600, 300, 10, 0, 0).zoom).toBe(4);
    expect(photoCropPlacement(600, 600, 300, 0.2, 0, 0).zoom).toBe(1);
    expect(photoCropPlacement(600, 600, 300, 2, 0, 0).width).toBe(600);
  });
});
