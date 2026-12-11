import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminErrorsComponent } from './admin-errors.component';

describe('AdminErrorsComponent', () => {
  const err = (id: number) => ({ id, platform: id === 1 ? 'server' : 'android', appVersion: '1.6.55', route: '/api/x/{id}', message: 'Boom ' + id,
    stack: 'a\nb', fatal: id === 2, occurrences: 3, firstSeen: '2026-12-10T10:00:00Z', lastSeen: '2026-12-11T10:00:00Z', resolvedAt: null });

  it('lists errors and marks one as resolved', () => {
    TestBed.configureTestingModule({ imports: [AdminErrorsComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const fixture = TestBed.createComponent(AdminErrorsComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(r => r.url.includes('/api/admin/errors?days=7&resolved=false')).flush([err(1), err(2)]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Servidor');
    expect(text).toContain('App Android');
    expect(text).toContain('Bloqueou o ecrã');
    fixture.componentInstance.resolve(fixture.componentInstance.list[0]);
    http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/admin/errors/1/resolve')).flush(null);
    expect(fixture.componentInstance.list.map(e => e.id)).toEqual([2]);
    fixture.componentInstance.setDays(30);
    http.expectOne(r => r.url.includes('days=30')).flush([]);
    http.verify();
  });
});
