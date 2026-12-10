import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appLocale } from '../../i18n/i18n.service';
import { CompanyPost, CompanyService } from '../../services/company.service';

/** «Novidades das empresas que segues»: latest posts of followed companies, at the top of the feed. */
@Component({
  selector: 'app-company-posts-card',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible.length) {
      <section class="cpc" [attr.aria-label]="'Novidades das empresas que segues' | t">
        <strong class="cpc__title">🏢 {{ 'Novidades das empresas que segues' | t }}</strong>
        @for (p of visible; track p.id) {
          <article class="cpc__post">
            <a class="cpc__who" [routerLink]="['/empresas', p.companyHandle || p.companyId]">
              <span class="cpc__logo">@if (p.companyLogoUrl) { <img [src]="p.companyLogoUrl" alt=""> } @else { {{ initial(p.companyName) }} }</span>
              <strong>{{ p.companyName }}</strong> <span class="cpc__muted">· {{ when(p.createdAt) }}</span>
            </a>
            <p class="cpc__body">{{ p.body }}</p>
          </article>
        }
        @if (posts.length > visible.length) {
          <button type="button" class="jynlo-action jynlo-action--neutral" (click)="limit = posts.length">{{ 'Ver mais' | t }}</button>
        }
      </section>
    }
  `,
  styles: [`
    .cpc{display:grid;gap:10px;margin:0 0 14px;padding:14px 16px;border:1px solid rgba(90,206,189,.35);border-radius:16px;background:rgba(4,40,48,.45)}
    .cpc__title{color:#7ae5c5}
    .cpc__post{display:grid;gap:6px;padding-top:10px;border-top:1px solid rgba(90,206,189,.15)}
    .cpc__who{display:flex;align-items:center;gap:8px;color:#eafffb;text-decoration:none}
    .cpc__logo{width:28px;height:28px;border-radius:8px;overflow:hidden;display:grid;place-items:center;background:#06303b;color:#7ae5c5;font-weight:900;font-size:.8rem}
    .cpc__logo img{width:100%;height:100%;object-fit:cover}
    .cpc__muted{color:#9fc3c6;font-size:.85rem}
    .cpc__body{margin:0;white-space:pre-line;color:#d8f3f1}
  `],
})
export class CompanyPostsCardComponent implements OnInit {
  private readonly api = inject(CompanyService);
  private readonly cdr = inject(ChangeDetectorRef);
  posts: CompanyPost[] = [];
  limit = 3;

  get visible(): CompanyPost[] { return this.posts.slice(0, this.limit); }

  ngOnInit(): void {
    this.api.followingPosts().subscribe({
      next: list => { this.posts = list ?? []; this.cdr.markForCheck(); },
      error: () => { /* the card is optional */ }
    });
  }

  initial(name: string): string { return (name || '?').trim().charAt(0).toUpperCase(); }
  when(iso: string): string {
    try { return new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); }
    catch { return ''; }
  }
}
