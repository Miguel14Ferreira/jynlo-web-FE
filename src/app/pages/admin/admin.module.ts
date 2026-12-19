import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';

import { TranslatePipe } from '../../i18n/translate.pipe';
import { AdminDashboardComponent } from '../admin-dashboard/admin-dashboard.component';
import { AdminAuditComponent } from '../admin-audit/admin-audit.component';
import { AdminDisputesComponent } from '../admin-disputes/admin-disputes.component';
import { AdminIdeasComponent } from '../admin-ideas/admin-ideas.component';
import { AdminPlayersComponent } from '../admin-players/admin-players.component';
import { AdminUserReportsComponent } from '../admin-user-reports/admin-user-reports.component';
import { AdminVenueSuggestionsComponent } from '../admin-venue-suggestions/admin-venue-suggestions.component';
import { VenueSportsBadgesComponent } from '../../shared/venue-sports-badges/venue-sports-badges.component';
import { SportNamePipe } from '../../i18n/sport-name.pipe';

const routes: Routes = [
  { path: '', component: AdminDashboardComponent },
  { path: 'statistics', component: AdminAuditComponent },
  // Keep existing links valid while reserving audit-log for a future action history.
  { path: 'audit-log', redirectTo: 'statistics', pathMatch: 'full' },
  { path: 'players', component: AdminPlayersComponent },
  { path: 'attendance-disputes', component: AdminDisputesComponent },
  { path: 'ideas', component: AdminIdeasComponent },
  { path: 'venue-suggestions', component: AdminVenueSuggestionsComponent },
  { path: 'sport-suggestions', loadComponent: () => import('../admin-sport-suggestions/admin-sport-suggestions.component').then(m => m.AdminSportSuggestionsComponent) },
  { path: 'venue-edits', loadComponent: () => import('../admin-venue-edits/admin-venue-edits.component').then(m => m.AdminVenueEditsComponent) },
  { path: 'venue-claims', loadComponent: () => import('../admin-venue-claims/admin-venue-claims.component').then(m => m.AdminVenueClaimsComponent) },
  { path: 'errors', loadComponent: () => import('../admin-errors/admin-errors.component').then(m => m.AdminErrorsComponent) },
  { path: 'companies', loadComponent: () => import('../admin-companies/admin-companies.component').then(m => m.AdminCompaniesComponent) },
  { path: 'reports', component: AdminUserReportsComponent },
  { path: 'free-games', loadComponent: () => import('../admin-free-games/admin-free-games.component').then(m => m.AdminFreeGamesComponent) },
  { path: 'recent-accounts', loadComponent: () => import('../admin-recent-accounts/admin-recent-accounts.component').then(m => m.AdminRecentAccountsComponent) }
];

@NgModule({
  declarations: [
    AdminDashboardComponent,
    AdminAuditComponent,
    AdminDisputesComponent,
    AdminIdeasComponent,
    AdminVenueSuggestionsComponent,
    AdminPlayersComponent,
    AdminUserReportsComponent
  ],
  imports: [SportNamePipe, 
    CommonModule,
    FormsModule,
    RouterModule.forChild(routes),
    TranslatePipe,
    VenueSportsBadgesComponent
  ]
})
export class AdminModule {}
