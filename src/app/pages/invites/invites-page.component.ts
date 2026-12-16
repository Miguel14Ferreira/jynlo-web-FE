import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { FeedInvitesComponent } from '../social-feed/feed-invites.component';

/** «Convites e pedidos»: game and community invites and follow requests in one place (same as the app). */
@Component({
  selector: 'app-invites-page',
  standalone: true,
  imports: [TranslatePipe, FeedInvitesComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="invites-page">
      <header>
        <h1>{{ 'Convites e pedidos' | t }}</h1>
        <p>{{ 'Decide em que jogos e comunidades queres entrar e quem te pode seguir. Nada acontece sem a tua resposta.' | t }}</p>
      </header>
      <app-feed-invites [page]="true"></app-feed-invites>
    </main>
  `,
  styles: [`
    .invites-page{max-width:760px;margin:0 auto;padding:28px 16px 64px;display:grid;gap:18px;color:#f1fffc}
    h1{margin:0;font-size:1.8rem;font-weight:900}
    header p{margin:6px 0 0;color:#bcdad4}
  `]
})
export class InvitesPageComponent {}
