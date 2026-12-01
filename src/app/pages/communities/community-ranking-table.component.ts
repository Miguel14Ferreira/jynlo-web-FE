import { DecimalPipe } from '@angular/common';
import { DEFAULT_STANDINGS_SORT, StandingsSort, StandingsSortKey, nextStandingsSort, sortIndicator, sortStandings } from '../../shared/standings-sort';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ProfileQuickViewService } from '../../services/profile-quick-view.service';
import { environment } from 'src/environment/environment';
import { playerAvatarInitials, playerAvatarUrl } from '../../shared/player-avatar';
import { CommunityStanding } from '../model/community-group';

/** Ranking is read-only; selecting a name opens an existing profile or asks the parent to confirm a self-claim. */
@Component({
  selector: 'app-community-ranking-table',
  standalone: true,
  imports: [TranslatePipe, DecimalPipe],
  templateUrl: './community-ranking-table.component.html',
  styleUrls: ['./community-ranking-table.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CommunityRankingTableComponent {
  @Input() rows: readonly CommunityStanding[] = [];
  /** Click a column header to sort by it (again to reverse); # stays the official position. */
  sort: StandingsSort = DEFAULT_STANDINGS_SORT;
  get sortedRows(): CommunityStanding[] { return sortStandings(this.rows, this.sort); }
  /** The official place in the table, whatever column it is sorted by. */
  rank(row: CommunityStanding): number { return this.rows.indexOf(row) + 1; }
  sortBy(key: StandingsSortKey): void { this.sort = nextStandingsSort(this.sort, key); }
  mark(key: StandingsSortKey): string { return sortIndicator(this.sort, key); }
  aria(key: StandingsSortKey): string | null { return this.sort.key === key ? (this.sort.dir === 'asc' ? 'ascending' : 'descending') : null; }
  @Output() historicalSelected = new EventEmitter<CommunityStanding>();

  constructor(private readonly quickView: ProfileQuickViewService) {}

  avatarUrl(row: CommunityStanding): string | null {
    return row.username ? playerAvatarUrl(row.profilePicUrl, environment.apiUrl) : null;
  }

  initials(row: CommunityStanding): string {
    return playerAvatarInitials(row.fullName || row.username);
  }

  avatarFailed(event: Event): void {
    (event.target as HTMLImageElement).remove();
  }

  openPlayer(row: CommunityStanding): void {
    if (row.username?.trim()) {
      this.quickView.open(row.username);
    } else {
      this.historicalSelected.emit(row);
    }
  }
}
