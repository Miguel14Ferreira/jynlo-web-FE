import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DuePaymentsCardComponent } from './due-payments-card.component';

describe('DuePaymentsCardComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [DuePaymentsCardComponent],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
  }));

  it('shows nothing when there is nothing to pay and a Pagar link per game otherwise', () => {
    const fixture = TestBed.createComponent(DuePaymentsCardComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/api/payments/due')).flush([
      { sessionId: 2852, sport: 'Padel', gameDate: '2026-12-10T15:10:00Z', amount: 1, method: 'ONLINE' },
    ]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('1 jogo por pagar');
    expect(el.querySelector('a')?.getAttribute('href')).toContain('/menu/events/2852');
  });

  it('stays hidden when the list is empty', () => {
    const fixture = TestBed.createComponent(DuePaymentsCardComponent);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/api/payments/due')).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.dp')).toBeNull();
  });
});
