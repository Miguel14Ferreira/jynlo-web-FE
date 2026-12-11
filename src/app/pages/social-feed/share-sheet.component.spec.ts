import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ShareSheetComponent } from './share-sheet.component';

describe('ShareSheetComponent', () => {
  it('lists conversations with names, sends to several at once with the note, and shows the result', fakeAsync(() => {
    TestBed.configureTestingModule({ imports: [ShareSheetComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(ShareSheetComponent);
    const c = fixture.componentInstance;
    c.message = 'Miguel: «Jogo»\nhttps://jynlosports.com/posts/42';
    c.link = 'https://jynlosports.com/posts/42';
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    tick(300);
    http.expectOne(r => r.url.endsWith('/api/share/targets') && r.params.get('q') === '').flush([
      { kind: 'direct', id: 'rui', title: 'Rui Costa', subtitle: '@rui', photoUrl: null },
      { kind: 'private', id: '4', title: 'Padel de quinta', subtitle: '5 pessoas', photoUrl: null },
      { kind: 'community', id: '7', title: 'Padel Porto', subtitle: 'Comunidade', photoUrl: null }]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Rui Costa');
    expect(text).toContain('@rui');
    expect(text).toContain('Padel de quinta');
    c.toggle(c.targets[0]); c.toggle(c.targets[2]);
    c.note = 'Olha isto';
    c.send();
    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/share/send'));
    expect(req.request.body.text).toBe('Olha isto\n\n' + c.message);
    expect(req.request.body.targets).toEqual([{ kind: 'direct', id: 'rui' }, { kind: 'community', id: '7' }]);
    req.flush([{ kind: 'direct', id: 'rui', sent: true, error: null }, { kind: 'community', id: '7', sent: true, error: null }]);
    expect(c.done).toBeTrue();
    expect(c.doneText).toContain('2');
    expect(c.whatsappUrl).toBe('https://wa.me/?text=' + encodeURIComponent(c.link));
    http.verify();
  }));
});
