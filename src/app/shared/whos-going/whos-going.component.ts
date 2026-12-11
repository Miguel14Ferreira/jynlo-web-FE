import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { timeout } from 'rxjs';
import { environment } from '../../../environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { I18nService } from '../../i18n/i18n.service';

export interface WhosGoingPerson { username: string; firstName: string; photoUrl: string | null; }
export interface WhosGoing { total: number; people: WhosGoingPerson[]; anonymous: number; }

/** «Quem vai jogar»: faces and first names of the players already in, so the game feels like a group to join. */
@Component({
  selector: 'app-whos-going',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (total > 0) {
      <section class="wg" data-test="whos-going" [attr.aria-label]="'Quem vai jogar' | t">
        <div class="wg__faces">
          @if (signedIn && data) {
            @for (p of data.people; track p.username) {
              <a class="wg__face" [routerLink]="['/menu/profiles', p.username]" [attr.title]="p.firstName">
                @if (p.photoUrl) { <img [src]="p.photoUrl" alt="" referrerpolicy="no-referrer" loading="lazy"> } @else { <span>{{ initial(p.firstName) }}</span> }
              </a>
            }
            @for (i of others; track i) { <span class="wg__face wg__face--anon" aria-hidden="true">👤</span> }
          } @else {
            @for (i of silhouettes; track i) { <span class="wg__face wg__face--anon" aria-hidden="true">👤</span> }
          }
        </div>
        <p class="wg__text">
          @if (signedIn && data) { {{ sentence }} }
          @else if (!signedIn) {
            {{ (total === 1 ? '1 pessoa já vai jogar.' : '{{n}} pessoas já vão jogar.') | t:{ n: total } }}
            <a routerLink="/login">{{ 'Entra para veres quem são' | t }}</a>
          }
        </p>
      </section>
    }
  `,
  styles: [`
    .wg { display:flex; align-items:center; gap:.75rem; flex-wrap:wrap; margin:.75rem 0; padding:.7rem .9rem; border-radius:14px; border:1px solid rgba(45,212,191,.25); background:rgba(4,24,34,.45); }
    .wg__faces { display:flex; }
    .wg__face { width:36px; height:36px; border-radius:50%; border:2px solid #0b2430; margin-left:-8px; display:grid; place-items:center; overflow:hidden; background:#16404f; color:#e9fbff; font-weight:800; font-size:.9rem; text-decoration:none; }
    .wg__face:first-child { margin-left:0; }
    .wg__face img { width:100%; height:100%; object-fit:cover; }
    .wg__face--anon { font-size:1rem; opacity:.75; }
    .wg__text { margin:0; font-size:.95rem; line-height:1.4; }
    .wg__text a { margin-left:.25rem; font-weight:700; }
  `]
})
export class WhosGoingComponent implements OnChanges {
  @Input() sessionId: number | null = null;
  @Input() total = 0;
  @Input() signedIn = false;
  data: WhosGoing | null = null;
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly i18n = inject(I18nService);

  ngOnChanges(): void {
    if (!this.signedIn || !this.sessionId || this.total <= 0) { this.data = null; return; }
    const id = this.sessionId;
    this.http.get<WhosGoing>(environment.apiUrl + '/api/sessions/' + id + '/whos-going').pipe(timeout(10000)).subscribe({
      next: d => { if (this.sessionId === id) { this.data = d; this.cdr.markForCheck(); } },
      error: () => { this.data = null; this.cdr.markForCheck(); }
    });
  }

  get silhouettes(): number[] { return Array.from({ length: Math.min(this.total, 5) }, (_, i) => i); }
  get others(): number[] {
    const shown = this.data?.people.length ?? 0;
    return Array.from({ length: Math.max(0, Math.min(this.total - shown, 5 - Math.min(shown, 5))) }, (_, i) => i);
  }
  initial(name: string): string { return (name || '?').trim().charAt(0).toUpperCase(); }

  /** «João, Ana e mais 3 vão jogar» */
  get sentence(): string {
    const t = (k: string, p?: Record<string, string | number>) => this.i18n.translate(k, p);
    const names = (this.data?.people ?? []).slice(0, 2).map(p => p.firstName);
    const rest = Math.max(0, (this.data?.total ?? this.total) - names.length);
    if (!names.length) return this.total === 1 ? t('1 pessoa já vai jogar.') : t('{{n}} pessoas já vão jogar.', { n: this.total });
    const list = names.join(', ');
    if (rest === 0) return names.length === 1 ? t('{{names}} vai jogar.', { names: list }) : t('{{names}} vão jogar.', { names: list });
    return t('{{names}} e mais {{n}} vão jogar.', { names: list, n: rest });
  }
}
