import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DemoVenueBookingService } from './demo-venue-booking.service';

describe('DemoVenueBookingService', () => {
  it('keeps the demonstration venue in memory: confirming and marking paid change only the local copy', async () => {
    TestBed.configureTestingModule({ providers: [DemoVenueBookingService] });
    const api = TestBed.inject(DemoVenueBookingService);
    const before = await firstValueFrom(api.venueRequests());
    const pending = before.filter(b => b.status === 'PENDING');
    expect(pending.length).toBe(3);
    const confirmed = await firstValueFrom(api.confirm(pending[0].id, 'Até já!'));
    expect(confirmed.status).toBe('CONFIRMED');
    const paid = await firstValueFrom(api.confirmPaid(confirmed.id, true));
    expect(paid.paidConfirmedAt).toBeTruthy();
    const managed = await firstValueFrom(api.managed());
    expect(managed[0].pendingRequests).toBe(2);
  });
});
