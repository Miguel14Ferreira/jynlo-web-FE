import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ProfileGamesDialogComponent } from './profile-games-dialog.component';

describe('ProfileGamesDialogComponent', () => {
  it('lists upcoming and played games with the result, and lets you hide your own', () => {
    TestBed.configureTestingModule({ imports: [ProfileGamesDialogComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const f = TestBed.createComponent(ProfileGamesDialogComponent);
    f.componentRef.setInput('username', 'TMF14');
    f.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/api/profile-games/TMF14')).flush({
      hidden: false, own: true, showGames: true,
      upcoming: [{ sessionId: 2, sport: 'Futsal', gameDate: '2026-12-20T20:00:00Z', place: 'CNG', status: 'OPEN', scoreA: null, scoreB: null, team: null, result: null }],
      played: [{ sessionId: 1, sport: 'Futebol', gameDate: '2026-12-01T20:00:00Z', place: 'InFoot', status: 'COMPLETED', scoreA: 5, scoreB: 3, team: 'A', result: 'WIN' }]
    });
    f.detectChanges();
    const text = (f.nativeElement as HTMLElement).textContent!;
    expect(text).toContain('Futsal');
    expect(text).toContain('5–3');
    expect(text).toContain('Vitória');
    const box = (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.pg-switch input')!;
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    const put = http.expectOne(r => r.url.endsWith('/api/profile-games/me/visibility'));
    expect(put.request.body).toEqual({ show: false });
  });
});
