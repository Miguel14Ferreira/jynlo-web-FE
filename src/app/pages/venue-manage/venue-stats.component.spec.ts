import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { VenueStatsComponent } from './venue-stats.component';
import { VenueBookingService } from '../../services/venue-booking.service';
import { DemoVenueBookingService, DEMO_VENUE_ID } from './demo-venue-booking.service';

describe('VenueStatsComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [VenueStatsComponent],
    providers: [provideRouter([]), { provide: VenueBookingService, useClass: DemoVenueBookingService }],
  }));

  it('shows occupancy, revenue and per-court bars without naming players', async () => {
    const fixture = TestBed.createComponent(VenueStatsComponent);
    fixture.componentRef.setInput('venueId', DEMO_VENUE_ID);
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 300));
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('26%');
    expect(text).toContain('Campo 1');
    expect(fixture.nativeElement.querySelectorAll('.vs__bars li').length).toBe(3);
  });

  it('compares with the previous period and lists empty hours with a create-game link', async () => {
    const fixture = TestBed.createComponent(VenueStatsComponent);
    fixture.componentRef.setInput('venueId', DEMO_VENUE_ID);
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 300));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.vs__delta').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.vs__quiet li').length).toBe(2);
    expect(el.textContent).toContain('94');
    const c = fixture.componentInstance;
    expect(c.delta(110, 100)?.text).toBe('+10%');
    expect(c.delta(5, 0)).toBeNull();
    expect(c.pointsDelta(26, 23)?.text).toBe('+3 p.p.');
  });

  it('keeps the busiest hours in view', () => {
    const c = TestBed.createComponent(VenueStatsComponent).componentInstance;
    const hours = new Array(24).fill(0); hours[6] = 2;
    const visible = c.visibleHours({ confirmedByHour: hours } as any);
    expect(visible[0]).toBe(6);
    expect(visible[visible.length - 1]).toBe(23);
  });
});
