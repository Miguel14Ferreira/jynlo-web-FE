import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AccountOnlinePaymentsComponent } from './account-online-payments.component';
import { OnlinePaymentStatus, SessionPaymentService } from 'src/app/services/session-payment.service';

describe('AccountOnlinePaymentsComponent', () => {
  function render(status: OnlinePaymentStatus): string {
    TestBed.configureTestingModule({
      imports: [AccountOnlinePaymentsComponent],
      providers: [{ provide: SessionPaymentService, useValue: { onlineStatus: () => of(status), onlineOnboarding: () => of({ url: '' }) } }],
    });
    const f = TestBed.createComponent(AccountOnlinePaymentsComponent);
    f.detectChanges();
    return (f.nativeElement as HTMLElement).textContent || '';
  }

  it('says Stripe is optional and lists what is needed before the first sign-up', () => {
    const text = render({ available: true, connected: false, chargesEnabled: false });
    expect(text).toContain('É opcional.');
    expect(text).toContain('O que vais precisar (5 a 10 minutos)');
    expect(text).toContain('Ativar pagamentos na app');
  });

  it('offers to finish the sign-up without the optional note when it was started', () => {
    const text = render({ available: true, connected: true, chargesEnabled: false });
    expect(text).not.toContain('É opcional.');
    expect(text).toContain('Terminar registo na Stripe');
  });
});
