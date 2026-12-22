import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MvpVoteCardComponent, MvpVote } from './mvp-vote-card.component';
import { AuthenticationService } from '../../services/authethication.service';
import { environment } from 'src/environment/environment';

describe('MvpVoteCardComponent', () => {
  let http: HttpTestingController;
  const api = environment.apiUrl;

  const open = (over: Partial<MvpVote> = {}): MvpVote => ({
    sessionId: 7, sport: 'Futebol', gameDate: '2026-12-21T19:00:00Z', status: 'OPEN', closesAt: null,
    canVote: true, answered: false, myChoice: null,
    candidates: [{ username: 'rui', name: 'Rui Costa', profilePicUrl: null }, { username: 'joao', name: 'João', profilePicUrl: null }],
    votes: null, winners: [], ...over,
  });

  function create(sessionId: number | null = null) {
    TestBed.configureTestingModule({
      imports: [MvpVoteCardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: AuthenticationService, useValue: { isLoggedIn: () => true } }],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(MvpVoteCardComponent);
    fixture.componentInstance.sessionId = sessionId;
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => http.verify());

  it('feed: offers the players and an «Agora não» button', () => {
    const f = create();
    http.expectOne(api + '/api/sessions/mvp/pending').flush(open());
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('Quem foi o MVP?');
    expect(el.querySelectorAll('.mvp__player').length).toBe(2);
    expect(el.textContent).toContain('Agora não');
  });

  it('feed: renders nothing when there is no game waiting', () => {
    const f = create();
    http.expectOne(api + '/api/sessions/mvp/pending').flush(null, { status: 204, statusText: 'No Content' });
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('.mvp')).toBeNull();
  });

  it('feed: «Agora não» skips and hides the card', () => {
    const f = create();
    http.expectOne(api + '/api/sessions/mvp/pending').flush(open());
    f.detectChanges();
    (f.nativeElement.querySelector('.mvp__later') as HTMLButtonElement).click();
    const req = http.expectOne(api + '/api/sessions/7/mvp/skip');
    expect(req.request.method).toBe('PUT');
    req.flush(open({ answered: true }));
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('.mvp')).toBeNull();
  });

  it('feed: picking a player votes and thanks', () => {
    const f = create();
    http.expectOne(api + '/api/sessions/mvp/pending').flush(open());
    f.detectChanges();
    (f.nativeElement.querySelector('.mvp__player') as HTMLButtonElement).click();
    const req = http.expectOne(api + '/api/sessions/7/mvp/vote');
    expect(req.request.body).toEqual({ candidate: 'rui' });
    req.flush(open({ answered: true, myChoice: 'rui' }));
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Obrigado!');
  });

  it('game page: shows my vote and lets me change it', () => {
    const f = create(7);
    http.expectOne(api + '/api/sessions/7/mvp').flush(open({ answered: true, myChoice: 'rui' }));
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Rui Costa');
    (f.nativeElement.querySelector('.mvp__later') as HTMLButtonElement).click();
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.mvp__player').length).toBe(2);
  });

  it('game page: shows the MVP after the vote closes', () => {
    const f = create(7);
    http.expectOne(api + '/api/sessions/7/mvp').flush(open({
      status: 'CLOSED', canVote: false, candidates: [], votes: 5,
      winners: [{ username: 'rui', name: 'Rui Costa', profilePicUrl: null }],
    }));
    f.detectChanges();
    const text = f.nativeElement.textContent;
    expect(text).toContain('Rui Costa');
    expect(text).toContain('5 votos');
  });
});
