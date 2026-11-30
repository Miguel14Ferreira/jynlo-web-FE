import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SessionTeamBuilderComponent } from './session-team-builder.component';
import { SessionService } from '../../services/session.service';

describe('SessionTeamBuilderComponent', () => {
  const player = (u: string) => ({ username: u, strengthScore: 0, statsAvailable: false, games: 0, wins: 0, goals: 0, assists: 0 });
  let sessions: jasmine.SpyObj<SessionService>;

  beforeEach(() => {
    sessions = jasmine.createSpyObj<SessionService>('SessionService', ['teamSuggestion', 'confirmTeams']);
    sessions.teamSuggestion.and.returnValue(of({ teamA: [player('a'), player('b')], teamB: [player('c'), player('d')],
      teamAScore: 0, teamBScore: 0, playersWithStats: 0, totalPlayers: 4 }));
    sessions.confirmTeams.and.returnValue(of({} as any));
    TestBed.configureTestingModule({ imports: [SessionTeamBuilderComponent], providers: [{ provide: SessionService, useValue: sessions }] });
  });

  it('moves players by hand, blocks unbalanced teams and confirms', () => {
    const fixture = TestBed.createComponent(SessionTeamBuilderComponent);
    const c = fixture.componentInstance;
    c.sessionId = 7;
    let done = false;
    c.confirmed.subscribe(() => done = true);
    c.generate('MANUAL');
    expect(sessions.teamSuggestion).toHaveBeenCalledWith(7, 'MANUAL');
    c.move('a', 'A');
    c.move('b', 'A');
    expect(c.suggestion!.teamB.length).toBe(4);
    expect(c.balanced).toBeFalse();
    c.confirm();
    expect(sessions.confirmTeams).not.toHaveBeenCalled();
    c.move('a', 'B');
    c.move('b', 'B');
    expect(c.balanced).toBeTrue();
    c.confirm();
    expect(sessions.confirmTeams).toHaveBeenCalled();
    expect(done).toBeTrue();
  });

  it('falls back to random when the community has no ranking', () => {
    const c = TestBed.createComponent(SessionTeamBuilderComponent).componentInstance;
    c.sessionId = 7;
    c.balanceSupported = false;
    c.generate('AUTO');
    expect(sessions.teamSuggestion).toHaveBeenCalledWith(7, 'RANDOM');
  });
});
