import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ProfileActivity } from '../../pages/model/my-profile';

/** Badge order and labels; the server decides which ones a player has. */
export const PLAYER_BADGES: ReadonlyArray<{ code: string; icon: string; label: string }> = [
  { code: 'FIRST_ACTIVITY', icon: '🏅', label: 'Primeiro jogo' },
  { code: 'TEN_ACTIVITIES', icon: '🔟', label: '10 jogos' },
  { code: 'REGULAR', icon: '📅', label: 'Habitual' },
  { code: 'STREAK_4', icon: '🔥', label: '4 semanas seguidas' },
  { code: 'ORGANIZER', icon: '📣', label: 'Organizador' },
  { code: 'EXPLORER', icon: '🌍', label: 'Explorador' },
  { code: 'COMMUNITY_BUILDER', icon: '🤝', label: 'Junta a malta' },
];

/** «🔥 N semanas seguidas» and the player's badges, on a profile. Same as the app. */
@Component({
  selector: 'app-player-streak',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (activity && (activity.weeklyStreak || badges.length)) {
      <section class="ps" data-test="player-streak">
        @if (activity.weeklyStreak) {
          <div class="ps__streak" [class.ps__streak--safe]="activity.playedThisWeek">
            <span class="ps__fire" aria-hidden="true">🔥</span>
            <div>
              <strong>{{ (activity.weeklyStreak === 1 ? '1 semana seguida' : '{{n}} semanas seguidas') | t:{ n: activity.weeklyStreak } }}</strong>
              <small>{{ (activity.playedThisWeek ? 'Já jogaste esta semana' : (own ? 'Joga esta semana para manteres a sequência' : 'A jogar todas as semanas')) | t }}</small>
            </div>
            @if (activity.bestWeeklyStreak && activity.bestWeeklyStreak > activity.weeklyStreak) {
              <span class="ps__best">{{ 'Recorde: {{n}}' | t:{ n: activity.bestWeeklyStreak } }}</span>
            }
          </div>
        }
        @if (badges.length) {
          <ul class="ps__badges" [attr.aria-label]="'Medalhas' | t">
            @for (b of badges; track b.code) {
              <li><span aria-hidden="true">{{ b.icon }}</span> {{ b.label | t }}</li>
            }
          </ul>
        }
      </section>
    }
  `,
  styles: [`
    .ps { display: grid; gap: 10px; margin: 12px 0 4px; }
    .ps__streak { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 14px;
      background: rgba(245, 165, 36, .08); border: 1px solid rgba(245, 165, 36, .35); }
    .ps__streak--safe { background: rgba(46, 230, 200, .08); border-color: rgba(46, 230, 200, .35); }
    .ps__fire { font-size: 26px; line-height: 1; }
    .ps__streak div { display: grid; gap: 2px; flex: 1; }
    .ps__streak small { opacity: .75; }
    .ps__best { font-size: 12px; opacity: .7; white-space: nowrap; }
    .ps__badges { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .ps__badges li { padding: 5px 10px; border-radius: 999px; font-size: 13px; font-weight: 600;
      background: rgba(124, 245, 200, .07); border: 1px solid rgba(124, 245, 200, .25); }
  `]
})
export class PlayerStreakComponent {
  @Input() activity?: ProfileActivity | null;
  @Input() own = false;

  get badges() {
    const have = new Set(this.activity?.achievements ?? []);
    return PLAYER_BADGES.filter(b => have.has(b.code));
  }
}
