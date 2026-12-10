import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { VenueManageComponent } from './venue-manage.component';
import { VenueBookingService } from '../../services/venue-booking.service';
import { DemoVenueBookingService } from './demo-venue-booking.service';

describe('VenueManageComponent tabs', () => {
  function create(tab: string | null) {
    TestBed.configureTestingModule({
      imports: [VenueManageComponent],
      providers: [
        provideRouter([]),
        { provide: VenueBookingService, useClass: DemoVenueBookingService },
        { provide: ActivatedRoute, useValue: { snapshot: { data: { venueDemo: true }, paramMap: convertToParamMap({}),
          queryParamMap: convertToParamMap(tab ? { tab } : {}) } } },
      ],
    });
    return TestBed.createComponent(VenueManageComponent);
  }

  it('opens on requests and shows one section at a time', async () => {
    const fixture = create(null);
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 400));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('.vm__tab').length).toBeGreaterThanOrEqual(5);
    expect(el.querySelector('#vm-requests')).not.toBeNull();
    expect(el.querySelector('#vm-courts')).toBeNull();
    const nav = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture.componentInstance.selectTab('courts');
    fixture.detectChanges();
    expect(el.querySelector('#vm-courts')).not.toBeNull();
    expect(el.querySelector('#vm-hours')).not.toBeNull();
    expect(el.querySelector('#vm-requests')).toBeNull();
    expect(nav).toHaveBeenCalled();
  });

  it('opens the tab named in the address', async () => {
    const fixture = create('payments');
    fixture.detectChanges();
    await new Promise(r => setTimeout(r, 400));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('#vm-payment')).not.toBeNull();
  });
});
