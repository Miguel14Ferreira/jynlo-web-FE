import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { environment } from '../../../environment/environment';
import { companyError } from '../../services/company.service';

export interface AdminCompany {
  id: number; name: string; kind: string; nif: string | null; createdBy: string; createdAt: string; verified: boolean; venues: number;
}

/** Admin: confirm companies (name and NIF) before their public page appears. */
@Component({
  selector: 'app-admin-companies',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ac">
      <a class="ac__back" routerLink="/menu/admin">← {{ 'Administração' | t }}</a>
      <h2>{{ 'Contas de empresa' | t }}</h2>
      <p class="ac__muted">{{ 'Confirma o nome e o NIF (por exemplo na certidão permanente ou no site da empresa) antes de verificar. Só as empresas verificadas têm página pública.' | t }}</p>
      @if (loading) { <p class="ac__muted">{{ 'A carregar…' | t }}</p> }
      @else if (!list.length) { <p class="ac__muted">{{ 'Ainda não há empresas.' | t }}</p> }
      @for (c of list; track c.id) {
        <article class="ac__item">
          <strong>{{ c.name }} · {{ kindLabel(c.kind) | t }}</strong>
          <span>{{ 'NIF' | t }}: {{ c.nif || '—' }} · &#64;{{ c.createdBy }} · {{ when(c.createdAt) }} · {{ c.venues }} {{ 'recintos' | t }}</span>
          <div class="ac__actions">
            <span [class.ac__ok]="c.verified" [class.ac__warn]="!c.verified">{{ (c.verified ? 'Verificada' : 'Por verificar') | t }}</span>
            <button type="button" class="jynlo-action" [class.jynlo-action--primary]="!c.verified" [class.jynlo-action--neutral]="c.verified"
              [disabled]="busy" (click)="setVerified(c, !c.verified)">{{ (c.verified ? 'Tirar verificação' : 'Verificar') | t }}</button>
            @if (c.verified) { <a [routerLink]="['/empresas', c.id]">{{ 'Ver página pública' | t }}</a> }
          </div>
        </article>
      }
      @if (error) { <p class="ac__error" role="alert">{{ error }}</p> }
    </section>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:radial-gradient(circle at top right, rgba(99,102,241,.13), transparent 34rem), linear-gradient(145deg, #07111f, #102f46)}
    .ac { display:grid; gap:.8rem; max-width:900px; margin:0 auto; padding:6.4rem 1rem 4rem; color:#eafff9; }
    .ac__back { color:#7ae5c5; font-weight:700; text-decoration:none; min-height:44px; display:inline-flex; align-items:center; }
    .ac__muted { color:#a9c7c9; margin:0; }
    .ac__item { display:grid; gap:.35rem; padding:.9rem; border-radius:14px; border:1px solid rgba(96,176,182,.3); }
    .ac__item a { color:#7ae5c5; }
    .ac__actions { display:flex; flex-wrap:wrap; align-items:center; gap:.6rem; }
    .ac__ok { color:#7cf6df; font-weight:800; }
    .ac__warn { color:#fde68a; font-weight:800; }
    .ac__error { color:#fca5a5; }
  `],
})
export class AdminCompaniesComponent implements OnInit {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  list: AdminCompany[] = [];
  loading = true;
  busy = false;
  error = '';

  ngOnInit(): void {
    if (!this.http) { this.loading = false; return; }
    this.http.get<AdminCompany[]>(environment.apiUrl + '/api/admin/companies').pipe(timeout(15000), finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({ next: l => { this.list = l ?? []; }, error: e => { this.error = companyError(e, 'Não foi possível carregar as empresas.'); } });
  }

  setVerified(c: AdminCompany, verified: boolean): void {
    if (this.busy || !this.http) return;
    this.busy = true; this.error = '';
    this.http.put<AdminCompany>(environment.apiUrl + `/api/admin/companies/${c.id}/verified`, { verified }).pipe(timeout(15000),
      finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({ next: u => { this.list = this.list.map(x => x.id === c.id ? { ...x, ...(u ?? {}), verified } : x); },
        error: e => { this.error = companyError(e, 'Não foi possível guardar. Tenta outra vez.'); } });
  }

  kindLabel(kind: string): string {
    return kind === 'COUNCIL' ? 'Câmara municipal ou junta' : kind === 'CLUB' ? 'Clube ou associação' : 'Empresa';
  }
  when(iso: string): string {
    try { return new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)); } catch { return ''; }
  }
}
