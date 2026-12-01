import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ProfileQuickViewService } from '../../services/profile-quick-view.service';
import { CommunityStanding } from '../model/community-group';

/** Statistics table. Like the standings, a name opens the profile (or the historical player's card). */
@Component({
  selector: 'app-community-stats-table',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './community-stats-table.component.html',
  styleUrls: ['./community-stats-table.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CommunityStatsTableComponent {
  @Input() rows: readonly CommunityStanding[] = [];
  @Output() historicalSelected = new EventEmitter<CommunityStanding>();

  constructor(private readonly quickView: ProfileQuickViewService) {}

  openPlayer(row: CommunityStanding): void {
    if (row.username?.trim()) {
      this.quickView.open(row.username);
    } else {
      this.historicalSelected.emit(row);
    }
  }
}
