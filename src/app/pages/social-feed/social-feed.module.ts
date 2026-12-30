import { FeedVideoDirective } from '../../shared/feed-video.directive';
import { CommunityOpenGamesComponent } from './community-open-games.component';
import { FeedInvitesComponent } from './feed-invites.component';
import { CompanyPostsCardComponent } from '../../shared/company-posts/company-posts-card.component';
import { DuePaymentsCardComponent } from '../../shared/due-payments/due-payments-card.component';
import { EmailConfirmBannerComponent } from '../../shared/email-confirm-banner/email-confirm-banner.component';
import { FirstStepsPromptComponent } from '../first-steps/first-steps-prompt.component';
import { CommonModule } from '@angular/common';
import { CommunitySuggestionsComponent } from '../../shared/community-suggestions/community-suggestions.component';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ProtectedMediaDirective } from '../../shared/protected-media.directive';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SocialFeedComponent } from './social-feed.component';
import { SocialStoriesComponent } from './social-stories.component';
import { PostSaveShareComponent } from './post-save-share.component';
import { MovableTextComponent } from './movable-text.component';
import { PersonalLiveRoomComponent } from './personal-live-room.component';
import { VenueSportsBadgesComponent } from '../../shared/venue-sports-badges/venue-sports-badges.component';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';
import { MyLeagueCardComponent } from '../../shared/my-league-card/my-league-card.component';
import { MvpVoteCardComponent } from '../../shared/mvp-vote-card/mvp-vote-card.component';

// Load this screen only when its route is opened, not on the public home page.
@NgModule({
  declarations: [SocialFeedComponent],
  imports: [FeedVideoDirective, 
    CommunitySuggestionsComponent,SportNamePipe,FeedInvitesComponent, CommunityOpenGamesComponent, 
    CommonModule,
    ProtectedMediaDirective,
    FormsModule,
    ReactiveFormsModule,
    TranslatePipe,
    VenueSportsBadgesComponent,
    SocialStoriesComponent,
    PostSaveShareComponent,
    FirstStepsPromptComponent,
    MovableTextComponent,
    PersonalLiveRoomComponent,
    JyIconComponent,
    MyLeagueCardComponent, MvpVoteCardComponent,
    DuePaymentsCardComponent,
    EmailConfirmBannerComponent,
    CompanyPostsCardComponent,
    RouterModule.forChild([{ path: '', component: SocialFeedComponent }])
  ]
})
export class SocialFeedModule {}
