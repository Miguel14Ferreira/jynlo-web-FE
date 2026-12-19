import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { DuePaymentsCardComponent } from './due-payments-card.component';
import { SessionPaymentService } from '../../services/session-payment.service';

describe('DuePaymentsCardComponent', () => {
  let fixture: ComponentFixture<DuePaymentsCardComponent>;
  const payments = { claim: jasmine.createSpy('claim').and.returnValue(of({})), checkout: jasmine.createSpy('checkout') };
  const due = [{ sessionId: 3552, sport: 'Futsal', gameDate: '2026-12-19T11:35:00Z', amount: 1, method: 'MBWAY', mbwayPhone: '912345678' }];

  beforeEach(async () => {
    payments.claim.calls.reset();
    await TestBed.configureTestingModule({
      imports: [DuePaymentsCardComponent],
      providers: [provideRouter([]),
        { provide: HttpClient, useValue: { get: () => of(due) } },
        { provide: SessionPaymentService, useValue: payments }]
    }).compileComponents();
    fixture = TestBed.createComponent(DuePaymentsCardComponent);
    fixture.detectChanges();
  });

  it('shows the MB WAY number and pays from the feed', () => {
    const host: HTMLElement = fixture.nativeElement;
    expect(host.textContent).toContain('912 345 678');
    const link = host.querySelector('a.dp__link') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toContain('/menu/events/3552#session-payments');
  });

  it('asks «Já pagaste?» on return and removes the game once claimed', () => {
    const c = fixture.componentInstance;
    (c as any).awaitingReturn = 3552;
    c.onReturn();
    fixture.detectChanges();
    expect(c.asking).toBe(3552);
    c.claim(c.due[0]);
    expect(payments.claim).toHaveBeenCalledWith(3552, true);
    expect(c.due.length).toBe(0);
  });
});
