import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ConversationDetailsPanelComponent } from './conversation-details-panel.component';
import { CommunityService } from '../../services/community.service';
import { PrivateGroupService } from '../../services/private-group.service';

describe('ConversationDetailsPanelComponent game link', () => {
  let fixture: ComponentFixture<ConversationDetailsPanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConversationDetailsPanelComponent],
      providers: [{ provide: CommunityService, useValue: {} }, { provide: PrivateGroupService, useValue: {} }],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
    fixture = TestBed.createComponent(ConversationDetailsPanelComponent);
  });

  it('shows the game button and a clickable date only for a game chat', () => {
    const component = fixture.componentInstance;
    component.title = 'Futsal · Campo Grande';
    component.subtitle = 'sáb., 20/12 · 21:00';
    component.group = true;
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.cdp__game')).toBeNull();
    expect(host.querySelector('.cdp__sub-link')).toBeNull();

    fixture.componentRef.setInput('gameId', 3453);
    fixture.detectChanges();
    const opened: number[] = [];
    component.openGame.subscribe(id => opened.push(id));
    (host.querySelector('.cdp__game') as HTMLButtonElement).click();
    (host.querySelector('.cdp__sub-link') as HTMLButtonElement).click();
    expect(opened).toEqual([3453, 3453]);
    expect(host.querySelector('.cdp__sub-link')?.textContent).toContain('20/12');
  });
});
