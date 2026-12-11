import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { RequestComposePaneComponent } from './request-compose-pane.component';
import { MessageRequestsService } from '../../services/message-requests.service';
import { MessageComposeService } from '../../services/message-compose.service';
import { CommunityService } from '../../services/community.service';

describe('RequestComposePaneComponent', () => {
  function setup() {
    const api = { availability: () => of({ mode: 'REQUEST', reason: null, displayName: 'Pedro Lopes', photoUrl: null }), sent: () => of([]),
      send: jasmine.createSpy('send').and.returnValue(of({})) };
    const people = { searchProfiles: jasmine.createSpy('search').and.returnValue(of([
      { username: 'ana.r', fullName: 'Ana Rocha' }, { username: 'zeca', fullName: 'José' }])), findProfiles: () => of([]) };
    TestBed.configureTestingModule({
      imports: [RequestComposePaneComponent],
      providers: [provideRouter([]), { provide: MessageRequestsService, useValue: api },
        { provide: MessageComposeService, useValue: { changed$: { next: () => {} } } }, { provide: CommunityService, useValue: people }]
    });
    const fixture = TestBed.createComponent(RequestComposePaneComponent);
    fixture.componentInstance.username = 'pedrolopes';
    fixture.componentInstance.ngOnChanges();
    fixture.detectChanges();
    return { fixture, api, people };
  }

  it('shows the name with the @username below, not "@Name"', () => {
    const { fixture } = setup();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Pedro Lopes');
    expect(text).toContain('@pedrolopes');
    expect(text).not.toContain('@Pedro Lopes');
  });

  it('suggests people after @ and inserts the chosen username', fakeAsync(() => {
    const { fixture, people } = setup();
    const c = fixture.componentInstance;
    c.text = 'Boas @an';
    c.onInput();
    tick(300);
    expect(people.searchProfiles).toHaveBeenCalledWith('an');
    expect(c.mentionMatches.map(p => p.username)).toEqual(['ana.r']);
    c.selectMention('ana.r');
    expect(c.text).toBe('Boas @ana.r ');
    expect(c.mentionOpen).toBeFalse();
  }));
});
