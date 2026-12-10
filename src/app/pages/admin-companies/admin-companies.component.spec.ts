import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminCompaniesComponent } from './admin-companies.component';

describe('AdminCompaniesComponent', () => {
  it('lists companies and verifies one', () => {
    TestBed.configureTestingModule({ imports: [AdminCompaniesComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const fixture = TestBed.createComponent(AdminCompaniesComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(r => r.url.endsWith('/api/admin/companies')).flush([
      { id: 3, name: 'Padel Lda', kind: 'COMPANY', nif: '500000000', createdBy: 'ana', createdAt: '2026-12-10T10:00:00Z', verified: false, venues: 2 },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Por verificar');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    const put = http.expectOne(r => r.url.endsWith('/api/admin/companies/3/verified'));
    expect(put.request.body).toEqual({ verified: true });
    put.flush({ id: 3, verified: true });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Verificada');
  });
});
