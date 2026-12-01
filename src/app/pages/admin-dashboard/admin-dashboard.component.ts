import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { MyProfileService } from '../../services/my-profile.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css'],
  standalone: false
})
export class AdminDashboardComponent implements OnInit {
  /** Admin accounts must turn on two-step verification (it becomes required for the admin area). */
  mfaMissing = false;
  private readonly profile = (() => { try { return inject(MyProfileService); } catch { return null; } })();

  ngOnInit(): void {
    this.profile?.get?.()?.subscribe({ next: me => { this.mfaMissing = me?.mfa !== true; }, error: () => {} });
  }
}
