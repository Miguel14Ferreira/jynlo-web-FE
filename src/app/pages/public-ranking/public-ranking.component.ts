import { DEFAULT_STANDINGS_SORT, StandingsSort, StandingsSortKey, nextStandingsSort, sortIndicator, sortStandings } from '../../shared/standings-sort';
import { appTranslate } from '../../i18n/i18n.service';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Subscription, timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { PublicRankingPage, PublicRankingService } from '../../services/public-ranking.service';
import { SportNamePipe } from '../../i18n/sport-name.pipe';

/** /rankings/:id — the community's season ranking, readable without an account. */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-public-ranking',
  standalone: true,
  imports: [SportNamePipe, CommonModule, RouterModule, TranslatePipe],
  templateUrl: './public-ranking.component.html',
  styleUrls: ['../public-tournament/public-tournament.component.css']
})
export class PublicRankingComponent implements OnInit, OnDestroy {
  /** Click a column header to sort by it (again to reverse); # is always the official position. */
  sort: StandingsSort = DEFAULT_STANDINGS_SORT;
  sortBy(key: StandingsSortKey): void { this.sort = nextStandingsSort(this.sort, key); }
  sorted<T extends { position?: number; name?: string }>(rows: readonly T[]): T[] { return sortStandings(rows, this.sort); }
  mark(key: StandingsSortKey): string { return sortIndicator(this.sort, key); }
  aria(key: StandingsSortKey): string | null { return this.sort.key === key ? (this.sort.dir === 'asc' ? 'ascending' : 'descending') : null; }

  page: PublicRankingPage | null = null;
  loading = true;
  notFound = false;
  failed = false;
  private communityId = 0;
  private sub?: Subscription;
  private routeSub?: Subscription;

  constructor(private readonly route: ActivatedRoute, private readonly api: PublicRankingService,
              private readonly title: Title, private readonly cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe(params => {
      const id = Number(params.get('id'));
      if (!Number.isSafeInteger(id) || id <= 0) { this.loading = false; this.notFound = true; return; }
      this.communityId = id;
      const season = Number(this.route.snapshot.queryParamMap.get('epoca'));
      this.load(Number.isSafeInteger(season) && season > 0 ? season : null);
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); this.routeSub?.unsubscribe(); }

  load(seasonId: number | null): void {
    this.sub?.unsubscribe();
    this.loading = !this.page; this.notFound = false; this.failed = false;
    this.sub = this.api.page(this.communityId, seasonId).pipe(timeout(15000)).subscribe({
      next: page => {
        this.page = page; this.loading = false;
        this.title.setTitle(appTranslate('{{name}} · Classificação · Jynlo', {name: this.t(page.communityName)}));
        this.cdr.markForCheck();
      },
      error: failure => {
        this.loading = false;
        if (failure?.status === 404) this.notFound = true; else this.failed = true;
        this.cdr.markForCheck();
      }
    });
  }

  selectSeason(value: string): void {
    const id = Number(value);
    this.load(Number.isSafeInteger(id) && id > 0 ? id : null);
  }

  selectedSeasonName(): string | null {
    return this.page?.seasons.find(s => s.id === this.page?.selectedSeasonId)?.name ?? null;
  }

  private t(value: string | null): string { return value ?? 'Jynlo'; }
}
