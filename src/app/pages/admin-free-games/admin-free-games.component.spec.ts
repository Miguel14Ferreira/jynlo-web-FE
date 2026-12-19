import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminFreeGamesComponent } from './admin-free-games.component';

describe('AdminFreeGamesComponent', () => {
  it('lists organisers to reimburse and marks one as paid', () => {
    TestBed.configureTestingModule({ imports: [AdminFreeGamesComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const f = TestBed.createComponent(AdminFreeGamesComponent);
    const http = TestBed.inject(HttpTestingController);
    f.detectChanges();
    const month = { month: '2026-12', totalCents: 800, pendingCents: 800, capCents: 5000, organisers: [
      { organiser: 'rui', fullName: 'Rui Silva', email: null, games: 2, totalCents: 800, pendingCents: 800,
        items: [{ id: 1, sessionId: 9, player: 'ana', amountCents: 400, createdAt: '', reimbursedAt: null }],
        payout: { method: 'MBWAY', mbwayPhone: '912345678', iban: null, ibanHolder: null } }] };
    http.expectOne(r => r.url.endsWith('/api/admin/free-games')).flush(month);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Rui Silva');
    expect((f.nativeElement as HTMLElement).textContent).toContain('912345678');
    (f.nativeElement.querySelector('.afg__card > button') as HTMLButtonElement).click();
    const post = http.expectOne(r => r.url.endsWith('/api/admin/free-games/reimbursed'));
    expect(post.request.body).toEqual({ organiser: 'rui', month: f.componentInstance.month });
    post.flush({ ...month, pendingCents: 0, organisers: [] });
  });
});
