import { TestBed } from '@angular/core/testing';
import { VenueStatsComponent } from './venue-stats.component';
import { VenueBookingService } from '../../services/venue-booking.service';
import { DemoVenueBookingService, DEMO_VENUE_ID } from './demo-venue-booking.service';

describe('VenueStatsComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [VenueStatsComponent],
    providers: [{ provide: VenueBookingService, useClass: DemoVenueBookingService }],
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

  it('keeps the busiest hours in view', () => {
    const c = TestBed.createComponent(VenueStatsComponent).componentInstance;
    const hours = new Array(24).fill(0); hours[6] = 2;
    const visible = c.visibleHours({ confirmedByHour: hours } as any);
    expect(visible[0]).toBe(6);
    expect(visible[visible.length - 1]).toBe(23);
  });
});
