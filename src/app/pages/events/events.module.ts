import { PlayTabsComponent } from '../../shared/play-tabs/play-tabs.component';
import { JynloDateInputDirective } from '../../shared/date-input.directive';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { EventsComponent } from './events.component';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';
import { FriendsGoingComponent } from '../../shared/friends-going/friends-going.component';

// Keep this feature out of the public application's initial JavaScript bundle.
@NgModule({
  declarations: [EventsComponent],
  imports: [JyIconComponent, PlayTabsComponent, JynloDateInputDirective, SportNamePipe, FriendsGoingComponent, 
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    TranslatePipe,
    RouterModule.forChild([{ path: '', component: EventsComponent }])
  ]
})
export class EventsModule {}
