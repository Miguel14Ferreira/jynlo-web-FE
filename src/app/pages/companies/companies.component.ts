import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { CompanyInput, CompanyService, MyCompany, companyError } from '../../services/company.service';
import { COMPANY_STYLES } from './company-styles';

export function emptyCompanyInput(): CompanyInput {
  return { name: '', kind: 'COMPANY', nif: '', description: '', contactEmail: '', contactPhone: '', website: '', billingAddress: '' };
}

/** «A minha empresa»: the companies you manage, and creating one. */
@Component({
  selector: 'app-companies',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="co">
      <header class="co__hero">
        <span class="co__kicker">{{ 'Empresas' | t }}</span>
        <h1>{{ 'A minha empresa' | t }}</h1>
        <p class="co__muted">{{ 'Para quem gere vários recintos: um painel para todos, a equipa com donos e gestores, e os números somados. Grátis, como o resto da Jynlo.' | t }}</p>
      </header>
      @if (error) { <p class="co__error" role="alert">{{ error }}</p> }
      @if (list.length) {
        <section class="co__card" aria-labelledby="co-mine">
          <h2 id="co-mine">{{ 'As tuas empresas' | t }}</h2>
          @for (c of list; track c.id) {
            <div class="co__row">
              <div><strong>{{ c.name }}</strong>
                @if (c.verified) { <span class="co__badge">✓ {{ 'Verificada' | t }}</span> } @else { <span class="co__badge co__badge--wait">{{ 'Por verificar' | t }}</span> }
                <p class="co__muted">{{ (c.role === 'OWNER' ? 'Dono' : 'Gestor') | t }} · {{ (c.venues === 1 ? '1 recinto' : '{{n}} recintos') | t:{ n: c.venues } }}</p></div>
              <a class="jynlo-action jynlo-action--primary" [routerLink]="['/menu/companies', c.id]">{{ 'Abrir' | t }}</a>
            </div>
          }
        </section>
      }
      <section class="co__card" aria-labelledby="co-new">
        <h2 id="co-new">{{ 'Criar uma conta de empresa' | t }}</h2>
        <p class="co__muted">{{ 'Ficas como dono. Depois juntas os recintos que já geres e convidas a tua equipa. A Jynlo verifica a empresa antes de a página pública aparecer.' | t }}</p>
        @if (venueId) { <p class="co__ok">🏟️ {{ 'O recinto «{{name}}» entra logo na empresa e ficas com o perfil do clube.' | t:{ name: venueName } }}</p> }
        <form (ngSubmit)="create()" #f="ngForm">
          <div class="co__fields">
            <label>{{ 'Nome da empresa' | t }} *<input name="name" [(ngModel)]="form.name" required maxlength="120"></label>
            <label>{{ 'Tipo' | t }}
              <select name="kind" [(ngModel)]="form.kind">
                <option value="COMPANY">{{ 'Empresa' | t }}</option>
                <option value="CLUB">{{ 'Clube ou associação' | t }}</option>
                <option value="COUNCIL">{{ 'Câmara municipal ou junta' | t }}</option>
              </select></label>
            <label>{{ 'NIF' | t }}<input name="nif" [(ngModel)]="form.nif" maxlength="11" inputmode="numeric"></label>
            <label>{{ 'Email de contacto' | t }}<input name="contactEmail" [(ngModel)]="form.contactEmail" type="email" maxlength="254"></label>
          </div>
          @if (createError) { <p class="co__error" role="alert">{{ createError }}</p> }
          <div class="co__actions" style="margin-top:12px">
            <button type="submit" class="jynlo-action jynlo-action--primary" [disabled]="busy || f.invalid">{{ (busy ? 'A criar…' : 'Criar empresa') | t }}</button>
          </div>
        </form>
      </section>
    </main>
  `,
  styles: [COMPANY_STYLES],
})
export class CompaniesComponent implements OnInit {
  private readonly api = inject(CompanyService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  list: MyCompany[] = [];
  form = emptyCompanyInput();
  busy = false;
  error = '';
  createError = '';

  private readonly route = inject(ActivatedRoute, { optional: true });
  venueId = 0;
  venueName = '';

  ngOnInit(): void {
    const q = this.route?.snapshot.queryParamMap;
    const venue = Number(q?.get('recinto')) || 0;
    const name = (q?.get('nome') || '').trim().slice(0, 120);
    if (venue > 0) { this.venueId = venue; this.venueName = name; if (name) this.form = { ...this.form, name, kind: 'CLUB' }; }
    this.api.mine().subscribe({
      next: l => { this.list = l ?? []; this.cdr.markForCheck(); },
      error: () => { this.error = t('Não foi possível carregar as tuas empresas.'); this.cdr.markForCheck(); }
    });
  }

  create(): void {
    if (this.busy) return;
    this.busy = true; this.createError = '';
    this.api.create(this.form).subscribe({
      next: c => {
        if (!this.venueId) { this.busy = false; void this.router.navigate(['/menu/companies', c.id]); return; }
        // Created from a venue's «Cria o perfil do teu clube»: the venue joins it straight away.
        this.api.addVenue(c.id, this.venueId).subscribe({
          next: () => { this.busy = false; void this.router.navigate(['/menu/companies', c.id], { queryParams: { tab: 'profile' } }); },
          error: () => { this.busy = false; void this.router.navigate(['/menu/companies', c.id], { queryParams: { tab: 'venues' } }); }
        });
      },
      error: e => { this.busy = false; this.createError = companyError(e, t('Não foi possível criar a empresa.')); this.cdr.markForCheck(); }
    });
  }
}
