import { TestBed } from '@angular/core/testing';
import { GiphyEmbedComponent } from './giphy-embed.component';

describe('GiphyEmbedComponent', () => {
  function render(id: string): HTMLElement {
    TestBed.configureTestingModule({ imports: [GiphyEmbedComponent] });
    const f = TestBed.createComponent(GiphyEmbedComponent);
    f.componentRef.setInput('id', id);
    f.componentRef.setInput('pageUrl', 'https://giphy.com/gifs/x-' + id);
    f.componentRef.setInput('creator', 'alguem');
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it('shows the GIF as an image from GIPHY (no embedded player) with the credit', () => {
    const el = render('abc123');
    expect(el.querySelector('iframe')).toBeNull();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('https://media.giphy.com/media/abc123/giphy.gif');
    expect(el.textContent).toContain('via GIPHY · alguem');
  });

  it('shows nothing for an unexpected id', () => {
    expect(render('bad id/../x').querySelector('img')).toBeNull();
  });
});
