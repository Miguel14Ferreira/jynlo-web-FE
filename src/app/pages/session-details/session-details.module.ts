import { StripeOnboardingTipsComponent } from '../../shared/stripe-onboarding-tips/stripe-onboarding-tips.component';
import { MvpVoteCardComponent } from '../../shared/mvp-vote-card/mvp-vote-card.component';
import { UnpaidJoinGuardComponent } from '../../shared/unpaid-join-guard/unpaid-join-guard.component';
import { PaymentMethodGuideComponent } from '../../shared/payment-method-guide/payment-method-guide.component';
import { WhosGoingComponent } from '../../shared/whos-going/whos-going.component';
import { GetAppBannerComponent } from '../../shared/get-app-banner/get-app-banner.component';
import { PublicSessionChatComponent } from '../public-session-preview/public-session-chat.component';
import { SessionAddressVisibilityComponent } from './session-address-visibility.component';
import { JynloDateInputDirective } from '../../shared/date-input.directive';
import { FriendsGoingComponent } from '../../shared/friends-going/friends-going.component';
import { CommonModule } from '@angular/common';
import { SessionCourtBookingComponent } from './session-court-booking.component';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';

import { TranslatePipe } from '../../i18n/translate.pipe';
import { SessionDetailsComponent } from './session-details.component';
import { SessionSummaryComponent } from './session-summary.component';
import { ChatReactionsComponent } from '../../shared/chat-reactions/chat-reactions.component';
import { SessionPaymentsPanelComponent } from './session-payments-panel.component';
import { PreviousUnpaidWarningComponent } from './previous-unpaid-warning.component';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';
import { SportNamePipe } from '../../i18n/sport-name.pipe';

const routes: Routes = [
  // "Ver detalhes" shows the game at a glance; everything that changes it is under "Gerir jogo".
  { path: '', component: SessionSummaryComponent },
  { path: 'gerir', component: SessionDetailsComponent }
];

@NgModule({
  declarations: [SessionDetailsComponent],
  imports: [StripeOnboardingTipsComponent, MvpVoteCardComponent, UnpaidJoinGuardComponent, PaymentMethodGuideComponent, GetAppBannerComponent, JyIconComponent, PublicSessionChatComponent, SessionAddressVisibilityComponent, JynloDateInputDirective, SportNamePipe, CommonModule, FormsModule, ReactiveFormsModule, RouterModule.forChild(routes), TranslatePipe, ChatReactionsComponent, SessionPaymentsPanelComponent, PreviousUnpaidWarningComponent, SessionCourtBookingComponent, FriendsGoingComponent, WhosGoingComponent]
})
export class SessionDetailsModule {}
