import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaymentMethodGuideComponent } from './payment-method-guide.component';

describe('PaymentMethodGuideComponent', () => {
  let fixture: ComponentFixture<PaymentMethodGuideComponent>;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PaymentMethodGuideComponent] }).compileComponents();
    fixture = TestBed.createComponent(PaymentMethodGuideComponent);
  });

  it('compares the four options and highlights the chosen one', () => {
    fixture.componentRef.setInput('method', 'ONLINE');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelectorAll('.pmg__card').length).toBe(4);
    expect(host.querySelector('.pmg__card.is-selected')?.textContent).toContain('Stripe');
    expect(host.textContent).toContain('1,5% + 0,25 €');
    expect(host.querySelector('.pmg__honest')).toBeNull();
  });

  it('warns that MB WAY and transfers need the organiser to confirm', () => {
    fixture.componentRef.setInput('method', 'MBWAY');
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.pmg__honest')?.textContent).toContain('confirmar tu');
  });
});
