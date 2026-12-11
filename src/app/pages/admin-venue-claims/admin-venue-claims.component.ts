import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ClaimCheck, VenueBookingService, VenueClaim, lisbonDateTime } from '../../services/venue-booking.service';
import { bookingError } from '../../shared/venue-jynlo-booking/venue-jynlo-booking.component';

/** Admin queue: people asking to manage a venue and take Jynlo bookings. */
@Component({
  selector: 'app-admin-venue-claims',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="avc">
      <a class="avc__back" routerLink="/menu/admin">← {{ 'Administração' | t }}</a>
      <h2>{{ 'Pedidos para gerir recintos' | t }}</h2>
      <p class="avc__muted">{{ 'Só aprova quando houver prova: o código confirmado pelo email público do recinto, ou a tua chamada para o número público. A certidão permanente ajuda nas empresas.' | t }}</p>
      @if (!pending.length) { <p class="avc__muted">{{ 'Não há pedidos à espera.' | t }}</p> }
      @for (c of pending; track c.id) {
        <article class="avc__item">
          <strong><a [routerLink]="['/menu/venues', c.venueId]">{{ c.venueName }}</a> · {{ c.venueCity }}</strong>
          <span>&#64;{{ c.username }} · {{ when(c.createdAt) }}@if (c.contactPhone) { · {{ c.contactPhone }} }</span>
          @if (c.companyName) { <span>🏢 {{ 'Em nome de {{name}}: ao aprovar, o recinto entra nesta empresa.' | t:{ name: c.companyName } }}</span> }
          <p>“{{ c.roleDescription }}”</p>
          @if (check(c.id); as k) {
            <dl class="avc__proof">
              <dt>{{ 'Pessoa' | t }}</dt><dd>{{ k.fullName || '—' }}@if (k.roleType) { · {{ roleLabel(k.roleType) | t }} }</dd>
              <dt>{{ 'Conta criada' | t }}</dt><dd>{{ k.accountCreatedAt ? when(k.accountCreatedAt) : '—' }}</dd>
              <dt>{{ 'Contacto público do recinto' | t }}</dt><dd>{{ k.venueContact || '—' }}@if (k.venueWebsite) { · <a [href]="k.venueWebsite" target="_blank" rel="noopener noreferrer">{{ 'site' | t }}</a> }</dd>
              <dt>{{ 'Código' | t }}</dt>
              <dd [class.avc__ok]="k.verifiedAt" [class.avc__warn]="!k.verifiedAt">
                @if (k.verifiedAt) { ✓ {{ 'Confirmado via {{to}}' | t:{ to: k.codeSentTo || '' } }} }
                @else if (k.codeSentTo) { {{ 'Enviado para {{to}}, ainda não confirmado' | t:{ to: k.codeSentTo } }} }
                @else { {{ 'Ainda não enviado: o recinto não tem email público na Jynlo' | t }} }
              </dd>
              <dt>{{ 'Certidão permanente' | t }}</dt>
              <dd>@if (k.certidaoCode) { {{ k.certidaoCode }} · <a href="https://www.gov.pt/servicos/consultar-a-certidao-permanente-de-registo-comercial" target="_blank" rel="noopener noreferrer">{{ 'consultar' | t }}</a> } @else { — }</dd>
            </dl>
            @if (!k.verifiedAt) {
              <div class="avc__actions">
                <input type="email" maxlength="200" [(ngModel)]="codeTo[c.id]" [placeholder]="'Email público do recinto (site, Google)' | t"
                  [attr.aria-label]="'Email público do recinto' | t">
                <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy || !(codeTo[c.id] || '').includes('@')" (click)="sendCode(c)">
                  {{ (k.codeSentTo ? 'Enviar novo código' : 'Enviar código') | t }}</button>
              </div>
            }
          }
          <div class="avc__actions">
            <input type="text" maxlength="500" [(ngModel)]="notes[c.id]" [placeholder]="'Nota para a pessoa (opcional)' | t"
              [attr.aria-label]="'Nota para a pessoa' | t">
            <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="decide(c, true)">{{ 'Aprovar' | t }}</button>
            <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="decide(c, false)">{{ 'Recusar' | t }}</button>
          </div>
        </article>
      }
      @if (error) { <p class="avc__error" role="alert">{{ error }}</p> }
      @if (history.length) {
        <h3>{{ 'Decididos' | t }}</h3>
        @for (c of history; track c.id) {
          <p class="avc__muted">{{ c.venueName }} · &#64;{{ c.username }} · {{ (c.status === 'APPROVED' ? 'Aprovado' : 'Recusado') | t }}@if (c.decidedBy) { · {{ c.decidedBy }} }</p>
        }
      }
    </section>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:radial-gradient(circle at top right, rgba(99,102,241,.13), transparent 34rem), linear-gradient(145deg, #07111f, #102f46)}
    .avc { display:grid; gap:.7rem; max-width:900px; margin:0 auto; padding:6.4rem 1rem 4rem; color:#eafff9; }
    .avc__back { color:#7ae5c5; font-weight:700; text-decoration:none; min-height:44px; display:inline-flex; align-items:center; }
    .avc__muted { color:#b9d4d6; margin:0; }
    .avc__item { display:grid; gap:.35rem; padding:.9rem; border-radius:14px; border:1px solid rgba(96,176,182,.3); }
    .avc__item p { margin:0; }
    .avc__item a { color:#7ae5c5; }
    .avc__actions { display:flex; flex-wrap:wrap; gap:.5rem; }
    .avc__actions input { flex:1 1 220px; min-height:44px; padding:0 .7rem; border-radius:10px; border:1px solid rgba(63,216,180,.35);
      background:#0a3340; color:#effffb; font:inherit; }
    .avc__error { color:#ffb4b4; margin:0; }
    .avc__proof { display:grid; grid-template-columns:max-content 1fr; gap:.25rem .8rem; margin:.2rem 0; font-size:.92rem; }
    .avc__proof dt { color:#9fc3c6; }
    .avc__proof dd { margin:0; overflow-wrap:anywhere; }
    .avc__ok { color:#7ae5c5; font-weight:700; }
    .avc__warn { color:#ffd27a; }
  `]
})
export class AdminVenueClaimsComponent implements OnInit {
  pending: VenueClaim[] = [];
  history: VenueClaim[] = [];
  notes: Record<number, string> = {};
  codeTo: Record<number, string> = {};
  checks: ClaimCheck[] = [];
  busy = false;
  error = '';

  private readonly api = inject(VenueBookingService);
  private readonly cdr = inject(ChangeDetectorRef);

  ngOnInit(): void { this.load(); }

  when(iso: string): string { return lisbonDateTime(iso); }

  check(id: number): ClaimCheck | undefined { return this.checks.find(k => k.claimId === id); }

  roleLabel(type: string): string { return type === 'OWNER' ? 'Dono' : type === 'MANAGER' ? 'Gerente' : 'Funcionário'; }

  sendCode(c: VenueClaim): void {
    const to = (this.codeTo[c.id] ?? '').trim();
    if (this.busy || !to) return;
    this.busy = true;
    this.error = '';
    this.api.sendClaimCode(c.id, to)
      .pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({ next: k => { this.checks = [...this.checks.filter(x => x.claimId !== k.claimId), k]; },
        error: e => { this.error = bookingError(e, 'Não foi possível enviar o código.'); } });
  }

  decide(c: VenueClaim, approve: boolean): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    const note = (this.notes[c.id] ?? '').trim() || null;
    (approve ? this.api.approveClaim(c.id, note) : this.api.rejectClaim(c.id, note))
      .pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({ next: () => this.load(), error: e => { this.error = bookingError(e, 'Não foi possível guardar a decisão.'); } });
  }

  private load(): void {
    this.api.pendingClaims().subscribe({
      next: list => { this.pending = list; this.cdr.markForCheck(); },
      error: e => { this.error = bookingError(e, 'Não foi possível carregar os pedidos.'); this.cdr.markForCheck(); }
    });
    this.api.claimChecks().subscribe({ next: list => { this.checks = list; this.cdr.markForCheck(); }, error: () => {} });
    this.api.claimHistory().subscribe({ next: list => { this.history = list; this.cdr.markForCheck(); }, error: () => {} });
  }
}
