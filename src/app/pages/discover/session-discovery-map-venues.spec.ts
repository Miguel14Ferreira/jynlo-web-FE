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

  it('loads venues of the visible area (only bookable ones when zoomed out) and hides them on «Jogos»', async () => {
    TestBed.configureTestingModule({ imports: [SessionDiscoveryMapComponent], providers: [provideHttpClient(), provideHttpClientTesting()] });
    const c = TestBed.runInInjectionContext(() => new SessionDiscoveryMapComponent());
    c.ngAfterViewInit();
    await new Promise(r => setTimeout(r, 400));
    const http = TestBed.inject(HttpTestingController);
    const req = http.expectOne(r => r.url.endsWith('/api/venues/map'));
    expect(req.request.params.get('bookableOnly')).toBe('true');
    req.flush([{ id: 7, name: 'Padel Lisboa', city: 'Lisboa', sports: 'Padel', latitude: 38.72, longitude: -9.14, acceptsBookings: true },
      { id: 8, name: 'Campo sem reservas', city: 'Lisboa', sports: 'Futebol', latitude: 38.73, longitude: -9.15, acceptsBookings: false }]);
    expect(c.venuePins.length).toBe(1);
    c.selectVenuePin(c.venuePins[0]);
    expect(c.selectedVenues.map(v => v.id)).toEqual([7]);
    c.setLayer('games');
    expect(c.venuePins.length).toBe(0);
    c.ngOnDestroy();
  });
});
