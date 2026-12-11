import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SessionDiscoveryMapComponent, venueArea } from './session-discovery-map.component';

describe('Discovery map venues', () => {
  it('keeps the requested area within the server limits', () => {
    const a = venueArea(80, -80, -170, 170, { latitude: 39.5, longitude: -8 });
    expect(a.maxLat - a.minLat).toBeLessThanOrEqual(25);
    expect(a.maxLon - a.minLon).toBeLessThanOrEqual(40);
    expect(venueArea(42, 37, -9.5, -6, { latitude: 39.5, longitude: -8 })).toEqual({ minLat: 37, maxLat: 42, minLon: -9.5, maxLon: -6 });
  });

  it('zoomed out it loads every venue of the country once and shows them all, hiding them on «Jogos»', async () => {
    TestBed.configureTestingModule({ imports: [SessionDiscoveryMapComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    const c = TestBed.runInInjectionContext(() => new SessionDiscoveryMapComponent());
    c.ngAfterViewInit();
    await new Promise(r => setTimeout(r, 400));
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne(r => r.url.endsWith('/api/venues/map'));
    expect(req.request.params.get('bookableOnly')).toBe('false');
    expect(req.request.params.get('minLon')).toBe('-31.8');
    req.flush([{ id: 7, name: 'Padel Lisboa', city: 'Lisboa', sports: 'Padel', latitude: 38.72, longitude: -9.14, acceptsBookings: true },
      { id: 8, name: 'Campo sem reservas', city: 'Lisboa', sports: 'Futebol', latitude: 38.73, longitude: -9.15, acceptsBookings: false }]);
    expect(c.venuePins.reduce((n, p) => n + p.venues.length, 0)).toBe(2);
    c.selectVenuePin(c.venuePins[0]);
    expect(c.selectedVenues.map(v => v.id)).toEqual([7, 8]);
    c.setLayer('games');
    expect(c.venuePins.length).toBe(0);
    c.ngOnDestroy();
  });

  it('zooms in on a big bubble instead of listing hundreds of venues', () => {
    TestBed.configureTestingModule({ imports: [SessionDiscoveryMapComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    const c = TestBed.runInInjectionContext(() => new SessionDiscoveryMapComponent());
    const venues = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, name: 'R' + i, city: 'Porto', sports: null, latitude: 41.15, longitude: -8.61, acceptsBookings: false }));
    const before = c.zoomedOut;
    c.selectVenuePin({ venue: venues[0], venues, left: 0, top: 0 });
    expect(before).toBeTrue();
    expect(c.selectedVenues.length).toBe(0);
    expect((c as unknown as { center: { latitude: number } }).center.latitude).toBeCloseTo(41.15, 2);
  });
});
