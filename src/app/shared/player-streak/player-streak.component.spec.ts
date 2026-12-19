import { TestBed } from '@angular/core/testing';
import { PlayerStreakComponent } from './player-streak.component';

describe('PlayerStreakComponent', () => {
  it('shows the streak and only the badges the player earned', () => {
    const f = TestBed.createComponent(PlayerStreakComponent);
    f.componentInstance.activity = { activitiesCompleted: 12, peoplePlayedWith: 8, sportsPractised: 2, eventsCreated: 1,
      participantsMobilized: 3, communitiesJoined: 1, achievements: ['FIRST_ACTIVITY', 'STREAK_4'],
      weeklyStreak: 5, bestWeeklyStreak: 7, playedThisWeek: false };
    f.componentInstance.own = true;
    f.detectChanges();
    const text = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('5 semanas seguidas');
    expect(text).toContain('Joga esta semana');
    expect(text).toContain('Recorde: 7');
    expect(f.nativeElement.querySelectorAll('.ps__badges li').length).toBe(2);
  });

  it('shows nothing for a player with no games', () => {
    const f = TestBed.createComponent(PlayerStreakComponent);
    f.componentInstance.activity = { activitiesCompleted: 0, peoplePlayedWith: 0, sportsPractised: 0, eventsCreated: 0,
      participantsMobilized: 0, communitiesJoined: 0, achievements: [], weeklyStreak: 0 };
    f.detectChanges();
    expect(f.nativeElement.querySelector('[data-test="player-streak"]')).toBeNull();
  });
});
