import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { CompanyService, PublicCompany } from '../../services/company.service';
import { COMPANY_STYLES } from './company-styles';

/** Public page of a verified company: who they are and their venues. */
@Component({
  selector: 'app-public-company',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="co">
      @if (error) { <p class="co__error" role="alert">{{ error }}</p> }
      @if (company; as c) {
        <header class="co__hero">
          <span class="co__kicker">{{ (c.kind === 'COUNCIL' ? 'Câmara municipal ou junta' : c.kind === 'CLUB' ? 'Clube ou associação' : 'Empresa') | t }}</span>
          <h1>{{ c.name }} <span class="co__badge">✓ {{ 'Verificada pela Jynlo' | t }}</span></h1>
          @if (c.description) { <p class="co__muted">{{ c.description }}</p> }
          @if (c.website) { <p><a [href]="c.website" target="_blank" rel="noopener noreferrer">{{ c.website }} ↗</a></p> }
        </header>
        <section class="co__card" aria-labelledby="pc-v">
          <h2 id="pc-v">{{ 'Recintos' | t }}</h2>
          @for (v of c.venues; track v.venueId) {
            <div class="co__row"><div><strong>{{ v.name }}</strong> <span class="co__muted">· {{ v.city }}</span></div>
              <a class="jynlo-action jynlo-action--primary" [routerLink]="['/venues', v.venueId]">{{ 'Ver recinto' | t }}</a></div>
          } @empty { <p class="co__muted">{{ 'Ainda sem recintos públicos.' | t }}</p> }
        </section>
      }
    </main>
  `,
  styles: [COMPANY_STYLES],
})
export class PublicCompanyComponent implements OnInit {
  private readonly api = inject(CompanyService);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  company: PublicCompany | null = null;
  error = '';
  ngOnInit(): void {
    this.api.publicCompany(Number(this.route.snapshot.paramMap.get('id')) || 0).subscribe({
      next: c => { this.company = c; this.cdr.markForCheck(); },
      error: () => { this.error = t('Esta empresa não existe ou ainda não foi verificada.'); this.cdr.markForCheck(); }
    });
  }
}
