import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ForVenuesComponent } from './for-venues.component';

describe('ForVenuesComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [ForVenuesComponent],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }));

  it('lists what we need and sends the onboarding form to the public endpoint', () => {
    const fixture = TestBed.createComponent(ForVenuesComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.fv__need li').length).toBe(6);
    expect(el.querySelector('#queremos-comecar form')).not.toBeNull();
    expect(el.textContent).not.toContain('peçam-nos para o criar');
    const c = fixture.componentInstance;
    Object.assign(c.form, { venueName: 'Clube X', address: 'Rua A', contactName: 'Ana', phone: '912345678', email: 'ana@x.pt' });
    c.submit();
    const req = TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/api/public/venue-onboarding'));
    expect(req.request.method).toBe('POST');
    expect(req.request.body.venueName).toBe('Clube X');
    req.flush({ ok: true });
    fixture.detectChanges();
    expect(c.sent()).toBeTrue();
  });
});
