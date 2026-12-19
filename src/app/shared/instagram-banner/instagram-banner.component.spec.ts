import { TestBed } from '@angular/core/testing';
import { InstagramBannerComponent } from './instagram-banner.component';

describe('InstagramBannerComponent', () => {
  beforeEach(() => { try { localStorage.removeItem('jynlo.instagram-banner.dismissed'); } catch { /* */ } });

  it('shows the Instagram link until closed, then stays hidden', () => {
    const fixture = TestBed.createComponent(InstagramBannerComponent);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(link.href).toBe('https://www.instagram.com/jynlosports/');
    expect(link.rel).toContain('noopener');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-test="instagram-banner"]')).toBeNull();
    const again = TestBed.createComponent(InstagramBannerComponent);
    again.detectChanges();
    expect(again.nativeElement.querySelector('[data-test="instagram-banner"]')).toBeNull();
  });
});
