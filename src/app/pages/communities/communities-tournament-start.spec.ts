import { CommunitiesComponent } from './communities.component';
import { CommunityGroup } from '../model/community-group';

describe('CommunitiesComponent «Criar → Torneio»', () => {
  function make(start: string | null): CommunitiesComponent {
    const c = Object.create(CommunitiesComponent.prototype) as CommunitiesComponent;
    (c as any).route = { snapshot: { paramMap: { get: () => null }, queryParamMap: { get: (k: string) => k === 'start' ? start : null } } };
    c.tournamentStartNotice = '';
    return c;
  }
  const group = (id: number, myRole: string | null) => ({ id, name: 'G' + id, myRole } as unknown as CommunityGroup);

  it('knows when the create menu asked for a tournament', () => {
    expect(make('tournament').tournamentStartRequested()).toBeTrue();
    expect(make(null).tournamentStartRequested()).toBeFalse();
  });

  it('offers only the communities the user manages', () => {
    const c = make('tournament');
    c.communities = [group(1, 'OWNER'), group(2, 'MEMBER'), group(3, 'ADMIN'), group(4, null)];
    expect(c.tournamentCommunities().map(g => g.id)).toEqual([1, 3]);
  });

  it('opens the tournaments start for a manager and explains it to a member', () => {
    const c = make('tournament');
    const open = spyOn(c, 'openTournamentsStart');
    const has = spyOn(c, 'hasCompetitions').and.returnValue(true);
    (c as any).startTournamentIfAsked(group(1, 'ADMIN'));
    expect(open).toHaveBeenCalled();
    expect(c.tournamentStartNotice).toBe('');
    has.and.returnValue(false);
    (c as any).startTournamentIfAsked(group(1, 'OWNER'));
    expect(c.tournamentStartNotice).toContain('ativa primeiro «Torneios individuais» ou «Torneios por equipas»');
    open.calls.reset();
    (c as any).startTournamentIfAsked(group(2, 'MEMBER'));
    expect(open).not.toHaveBeenCalled();
    expect(c.tournamentStartNotice).toContain('Só quem administra');
  });

  it('does nothing when opened normally', () => {
    const c = make(null);
    const open = spyOn(c, 'openTournamentsStart');
    (c as any).startTournamentIfAsked(group(1, 'OWNER'));
    expect(open).not.toHaveBeenCalled();
  });
});
