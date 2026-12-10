import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { AuthenticationService } from '../../services/authethication.service';
import { PublicCompanyComponent } from './public-company.component';
import { CompanyProfile } from '../../services/company.service';

function profile(over: Partial<CompanyProfile> = {}): CompanyProfile {
  return { id: 7, handle: 'clubeporto', name: 'Clube Porto', kind: 'CLUB', description: 'Padel no Porto', website: 'https://clube.pt',
    contactEmail: null, contactPhone: null, verified: true, visibility: 'PRIVATE', logoUrl: null, coverUrl: null,
    venues: [{ venueId: 3, name: 'Campo A', city: 'Porto', sports: 'Padel' }], followers: 4, memberCount: 2,
    members: null, posts: null, locked: true, relation: 'NONE', canManage: false, canEdit: false, ...over };
}

describe('PublicCompanyComponent', () => {
  function setup(signedIn: boolean) {
    TestBed.configureTestingModule({
      imports: [PublicCompanyComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: 'clubeporto' })) } },
        { provide: AuthenticationService, useValue: { hasSessionCandidate: () => signedIn } }]
    });
    const fixture = TestBed.createComponent(PublicCompanyComponent);
    return { fixture, http: TestBed.inject(HttpTestingController) };
  }

  it('uses the public endpoint when signed out and keeps venues visible on a private company', () => {
    const { fixture, http } = setup(false);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/api/public/companies/profile/clubeporto')).flush(profile());
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Clube Porto');
    expect(text).toContain('@clubeporto');
    expect(text).toContain('Campo A');
    (Array.from(fixture.nativeElement.querySelectorAll('[role=tab]')) as HTMLButtonElement[])
      .find(b => b.textContent?.includes('Publicações'))!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Esta empresa é privada');
    http.verify();
  });

  it('sends a follow request and shows it as pending', () => {
    const { fixture, http } = setup(true);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/api/companies/profile/clubeporto')).flush(profile());
    fixture.componentInstance.toggleFollow();
    http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/companies/7/follow')).flush({ relation: 'REQUESTED' });
    expect(fixture.componentInstance.company?.relation).toBe('REQUESTED');
    expect(fixture.componentInstance.company?.followers).toBe(4);
    expect(fixture.componentInstance.followLabel('REQUESTED')).toBe('Pedido enviado ✓');
    http.verify();
  });

  it('lets members publish and delete posts', () => {
    const { fixture, http } = setup(true);
    fixture.detectChanges();
    http.expectOne(r => r.url.endsWith('/api/companies/profile/clubeporto'))
      .flush(profile({ locked: false, relation: 'MEMBER', canManage: true, posts: [], members: [] }));
    const c = fixture.componentInstance;
    c.draft = 'Torneio sábado';
    c.publish();
    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/api/companies/7/posts'));
    expect(req.request.body).toEqual({ body: 'Torneio sábado' });
    req.flush({ id: 1, companyId: 7, companyName: 'Clube Porto', companyHandle: 'clubeporto', companyLogoUrl: null, body: 'Torneio sábado', createdAt: '2026-12-10T10:00:00Z', canDelete: true });
    expect(c.company?.posts?.length).toBe(1);
    c.removePost(c.company!.posts![0]);
    http.expectOne(r => r.method === 'DELETE' && r.url.endsWith('/api/companies/7/posts/1')).flush(null);
    expect(c.company?.posts?.length).toBe(0);
    http.verify();
  });
});
