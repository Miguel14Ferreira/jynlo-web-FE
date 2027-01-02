import { TestBed } from '@angular/core/testing';
import { StripeOnboardingTipsComponent } from './stripe-onboarding-tips.component';

describe('StripeOnboardingTipsComponent', () => {
  it('explains the account type, the activity text and what not to write', () => {
    TestBed.configureTestingModule({ imports: [StripeOnboardingTipsComponent] });
    const f = TestBed.createComponent(StripeOnboardingTipsComponent);
    f.detectChanges();
    const text = (f.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('«Individual»');
    expect(text).toContain('Organizo jogos amadores de desporto');
    expect(text).toContain('angariação de fundos ou apostas');
    expect(text).toContain('O que vais precisar (5 a 10 minutos)');
    expect(text).toContain('descrever a atividade em vez do site');
  });

  it('copies the suggested activity description', async () => {
    TestBed.configureTestingModule({ imports: [StripeOnboardingTipsComponent] });
    const f = TestBed.createComponent(StripeOnboardingTipsComponent);
    const write = jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
    spyOnProperty(navigator, 'clipboard', 'get').and.returnValue({ writeText: write } as unknown as Clipboard);
    f.detectChanges();
    (f.nativeElement.querySelector('.sot__copy') as HTMLButtonElement).click();
    await Promise.resolve();
    expect(write).toHaveBeenCalledWith(jasmine.stringContaining('aluguer do campo'));
  });
});
