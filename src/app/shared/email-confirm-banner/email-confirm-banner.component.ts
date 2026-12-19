import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { environment } from '../../../environment/environment';
import { AuthenticationService } from '../../services/authethication.service';

/** «Confirma o teu email»: accounts work straight away; creating games and receiving payments wait for it. */
@Component({
  selector: 'app-email-confirm-banner',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (email) {
      <section class="ecb" role="status" data-test="email-confirm-banner">
        <strong>✉️ {{ 'Confirma o teu email' | t }}</strong>
        <p>{{ 'Enviámos um link para {{email}}. Precisas dele para criar jogos e receber pagamentos; o resto já funciona.' | t:{ email: email } }}</p>
        <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" [disabled]="busy || sent" (click)="resend()">
          {{ (sent ? 'Enviado. Vê o teu email.' : 'Reenviar email') | t }}</button>
      </section>
    }
  `,
  styles: [`
    .ecb { margin: 0 0 12px; padding: 12px 14px; border-radius: 12px; display: grid; gap: 6px;
      background: rgba(124, 245, 200, .08); border: 1px solid rgba(124, 245, 200, .35); }
    .ecb p { margin: 0; opacity: .85; }
    .ecb button { justify-self: start; }
  `]
})
export class EmailConfirmBannerComponent implements OnInit {
  private http = inject(HttpClient);
  private auth = inject(AuthenticationService);
  private cdr = inject(ChangeDetectorRef);
  email: string | null = null;
  busy = false;
  sent = false;

  ngOnInit(): void {
    this.http.get<{ confirmed: boolean; email: string | null }>(environment.apiUrl + '/api/account/email-status')
      .pipe(timeout(10000)).subscribe({
        next: s => { this.email = s && !s.confirmed && s.email ? s.email : null; this.cdr.markForCheck(); },
        error: () => { this.email = null; }
      });
  }

  resend(): void {
    if (!this.email || this.busy) return;
    this.busy = true;
    this.auth.resendRegistrationConfirmation(this.email).pipe(timeout(10000)).subscribe({
      next: () => { this.busy = false; this.sent = true; this.cdr.markForCheck(); },
      error: () => { this.busy = false; this.cdr.markForCheck(); }
    });
  }
}
