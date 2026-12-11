import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { WhosGoingComponent } from './whos-going.component';

describe('WhosGoingComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [WhosGoingComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
  }));

  function render(signedIn: boolean, total: number) {
    const f = TestBed.createComponent(WhosGoingComponent);
    f.componentRef.setInput('sessionId', 9);
    f.componentRef.setInput('total', total);
    f.componentRef.setInput('signedIn', signedIn);
    f.detectChanges();
    return f;
  }

  it('shows faces and first names of who is playing to signed-in people', () => {
    const f = render(true, 5);
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/api/sessions/9/whos-going'))
      .flush({ total: 5, anonymous: 1, people: [
        { username: 'joao', firstName: 'João', photoUrl: null }, { username: 'ana', firstName: 'Ana', photoUrl: 'https://x/a.jpg' },
        { username: 'rui', firstName: 'Rui', photoUrl: null }, { username: 'eva', firstName: 'Eva', photoUrl: null }] });
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('João, Ana e mais 3 vão jogar.');
    expect(el.querySelectorAll('a.wg__face').length).toBe(4);
    expect(el.querySelector('a.wg__face')?.getAttribute('href')).toBe('/menu/profiles/joao');
  });

  it('only shows how many are playing to visitors, with a sign-in link, and never asks the server', () => {
    const f = render(false, 2);
    TestBed.inject(HttpTestingController).expectNone(r => r.url.includes('whos-going'));
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('2 pessoas já vão jogar.');
    expect(el.querySelector('a[href="/login"]')).not.toBeNull();
    expect(el.querySelectorAll('.wg__face--anon').length).toBe(2);
  });

  it('renders nothing for an empty game', () => {
    const f = render(true, 0);
    TestBed.inject(HttpTestingController).expectNone(r => r.url.includes('whos-going'));
    expect(f.nativeElement.querySelector('[data-test="whos-going"]')).toBeNull();
  });
});
