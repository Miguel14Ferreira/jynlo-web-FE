import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UnpaidJoinGuardComponent } from './unpaid-join-guard.component';
import { SessionPaymentService } from '../../services/session-payment.service';
import { of } from 'rxjs';

describe('UnpaidJoinGuardComponent', () => {
  let http: HttpTestingController;
  const checkout = jasmine.createSpy('checkout').and.returnValue(of({ url: 'about:blank' }));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [UnpaidJoinGuardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: SessionPaymentService, useValue: { checkout } }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render(active: boolean) {
    const f = TestBed.createComponent(UnpaidJoinGuardComponent);
    f.componentRef.setInput('sessionId', 8);
    f.componentRef.setInput('active', active);
    f.detectChanges();
    return f;
  }

  it('blocks with a pay button when a game of this group is owed', () => {
    const f = render(true);
    http.expectOne(r => r.url.endsWith('/api/sessions/8/payments/unpaid-check')).flush({
      blocking: [{ sessionId: 7, sport: 'Futsal', gameDate: '2026-12-18T20:00:00Z', amount: 5, method: 'ONLINE' }], others: []
    });
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('.ujg--block')).not.toBeNull();
    expect(el.textContent).toContain('Futsal');
    (el.querySelector('button') as HTMLButtonElement).click();
    expect(checkout).toHaveBeenCalledWith(7, '/menu/events/8');
  });

  it('only reminds when the debt is in another group, and asks nothing when it cannot join', () => {
    const f = render(true);
    http.expectOne(r => r.url.endsWith('/unpaid-check')).flush({
      blocking: [], others: [{ sessionId: 3, sport: 'Padel', gameDate: '2026-12-18T20:00:00Z', amount: 4, method: 'ONLINE' }]
    });
    f.detectChanges();
    expect(f.nativeElement.querySelector('.ujg')).not.toBeNull();
    expect(f.nativeElement.querySelector('.ujg--block')).toBeNull();
    render(false);
    http.expectNone(r => r.url.endsWith('/unpaid-check'));
  });
});
