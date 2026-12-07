import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CommunityService } from '../../services/community.service';
import { PrivateGroupService } from '../../services/private-group.service';
import { ConversationDetailsPanelComponent } from './conversation-details-panel.component';

describe('ConversationDetailsPanelComponent', () => {
  let community: jasmine.SpyObj<CommunityService>;
  let groups: jasmine.SpyObj<PrivateGroupService>;

  beforeEach(async () => {
    community = jasmine.createSpyObj<CommunityService>('CommunityService', ['userBlockStatus', 'blockUser', 'unblockUser', 'reportUser']);
    groups = jasmine.createSpyObj<PrivateGroupService>('PrivateGroupService', ['removeMember']);
    community.userBlockStatus.and.returnValue(of({ blocked: false }));
    community.blockUser.and.returnValue(of({ blocked: true }));
    community.reportUser.and.returnValue(of(undefined));
    groups.removeMember.and.returnValue(of({} as any));
    await TestBed.configureTestingModule({
      imports: [ConversationDetailsPanelComponent],
      providers: [{ provide: CommunityService, useValue: community }, { provide: PrivateGroupService, useValue: groups }]
    }).compileComponents();
  });

  function create(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(ConversationDetailsPanelComponent);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture;
  }

  it('a private chat shows profile, search, mute and the block / report options at the bottom', () => {
    const fixture = create({ title: 'Vicente', directUsername: 'Vicente', canCall: true });
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Perfil');
    expect(text).toContain('Pesquisar');
    expect(text).toContain('Silenciar');
    expect(text).toContain('Ligar');
    expect(text).toContain('Bloquear Vicente');
    expect(text).toContain('Denunciar Vicente');
    expect(community.userBlockStatus).toHaveBeenCalledWith('Vicente');
  });

  it('blocking asks first (no browser dialog), then blocks', () => {
    const fixture = create({ title: 'Vicente', directUsername: 'Vicente' });
    const c = fixture.componentInstance;
    c.askBlock = true;
    c.toggleBlock();
    expect(community.blockUser).toHaveBeenCalledWith('Vicente');
    expect(c.blocked).toBeTrue();
  });

  it('a report needs a reason and is sent to the Jynlo team', () => {
    const fixture = create({ title: 'Vicente', directUsername: 'Vicente' });
    const c = fixture.componentInstance;
    c.sendReport();
    expect(community.reportUser).not.toHaveBeenCalled();
    c.reportText = 'Mensagens ofensivas';
    c.sendReport();
    expect(community.reportUser).toHaveBeenCalledWith('Vicente', 'Mensagens ofensivas');
  });

  it('a private group lists the members and lets a member leave', () => {
    const fixture = create({ title: 'Padel', group: true, privateGroupId: 9, me: 'miguel',
      members: [{ username: 'ana', fullName: 'Ana', photo: null }, { username: 'miguel', fullName: 'Miguel', photo: null }] });
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Ana');
    expect(text).toContain('Sair do grupo');
    let left = false;
    fixture.componentInstance.left.subscribe(() => left = true);
    fixture.componentInstance.leave();
    expect(groups.removeMember).toHaveBeenCalledWith(9, 'miguel');
    expect(left).toBeTrue();
  });
});
