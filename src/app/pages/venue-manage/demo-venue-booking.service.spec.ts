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

  it('lets the demo venue team approve a request, add someone and never lose its last member', async () => {
    TestBed.configureTestingModule({ providers: [DemoVenueBookingService] });
    const api = TestBed.inject(DemoVenueBookingService);
    const team = await firstValueFrom(api.team());
    expect(team.pendingClaims.length).toBe(1);
    const approved = await firstValueFrom(api.decideTeamClaim(0, team.pendingClaims[0].id, true));
    expect(approved.pendingClaims.length).toBe(0);
    expect(approved.members.map(m => m.username)).toContain('rita.rececao');
    const added = await firstValueFrom(api.addTeamMember(0, '@joao'));
    expect(added.members.length).toBe(3);
    await firstValueFrom(api.removeTeamMember(0, 'joao'));
    await firstValueFrom(api.removeTeamMember(0, 'rita.rececao'));
    await expectAsync(firstValueFrom(api.removeTeamMember(0, 'demo.gestor'))).toBeRejected();
  });
});
