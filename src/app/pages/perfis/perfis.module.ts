import { PeopleSuggestionsComponent } from './people-suggestions.component';
import { PlayerStatsComponent } from '../../shared/player-highlights/player-stats.component';
import { ProfileMessageActionComponent } from '../../shared/message-requests/profile-message-action.component';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ProtectedMediaDirective } from '../../shared/protected-media.directive';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { PerfisComponent } from './perfis.component';
import { PlayerStreakComponent } from '../../shared/player-streak/player-streak.component';
import { ProfileGamesDialogComponent } from './profile-games-dialog.component';
import { ProfilePostViewerComponent } from './profile-post-viewer.component';
import { ProfileStoryViewerComponent } from './profile-story-viewer.component';
import { ProfileHighlightsComponent } from './profile-highlights.component';
import { VenueSportsBadgesComponent } from '../../shared/venue-sports-badges/venue-sports-badges.component';
import { SportNamePipe } from '../../i18n/sport-name.pipe';

// Load this screen only when its route is opened, not on the public home page.
@NgModule({
  declarations: [PerfisComponent],
  imports: [ProfileGamesDialogComponent, SportNamePipe, ProfileMessageActionComponent, PlayerStatsComponent, 
    CommonModule,
    ProtectedMediaDirective,
    FormsModule,
    ReactiveFormsModule,
    TranslatePipe,
    VenueSportsBadgesComponent,
    PlayerStreakComponent,
    ProfilePostViewerComponent,
    ProfileStoryViewerComponent,
    ProfileHighlightsComponent,
    PeopleSuggestionsComponent,
    RouterModule.forChild([{ path: '', component: PerfisComponent }])
  ]
})
export class PerfisModule {}
