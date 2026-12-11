import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appLocale, appTranslate as t } from '../../i18n/i18n.service';
import { CompanyFollowRequest, CompanyInput, CompanyProfile, CompanyOverview, CompanyRole, CompanyService, CompanyView, companyError } from '../../services/company.service';
import { ManagedVenue, VenueBookingService } from '../../services/venue-booking.service';
import { COMPANY_STYLES } from './company-styles';
import { AuthenticationService } from '../../services/authethication.service';
import { emptyCompanyInput } from './companies.component';

type CompanyTab = 'overview' | 'profile' | 'venues' | 'team' | 'details';

/** One company: summary of all its venues, its venues, its team and its details. */
@Component({
  selector: 'app-company',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="co">
      <a class="jynlo-action jynlo-action--neutral" routerLink="/menu/companies">← {{ 'As minhas empresas' | t }}</a>
      @if (error) { <p class="co__error" role="alert" style="margin-top:12px">{{ error }}</p> }
      @if (company; as c) {
        <header class="co__hero" style="margin-top:14px">
          <span class="co__kicker">{{ kindLabel(c.kind) | t }}</span>
          <h1>{{ c.name }}</h1>
          <p class="co__muted">
            @if (c.verified) { <span class="co__badge">✓ {{ 'Verificada pela Jynlo' | t }}</span> · <a [routerLink]="['/empresas', profile?.handle || c.id]">{{ 'Ver perfil' | t }}</a> }
            @else { <span class="co__badge co__badge--wait">{{ 'Por verificar' | t }}</span> {{ 'A página pública aparece depois de a Jynlo confirmar a empresa.' | t }} }
          </p>
        </header>
        <nav class="co__tabs" role="tablist" [attr.aria-label]="'Secções da empresa' | t">
          @for (x of tabs; track x.id) {
            <button type="button" role="tab" class="co__tab" [class.is-active]="tab === x.id" [attr.aria-selected]="tab === x.id" (click)="select(x.id)">{{ x.label | t }}</button>
          }
        </nav>

        @if (tab === 'overview') {
          <section class="co__card" aria-labelledby="co-ov">
            <div class="co__row" style="border:0;padding:0">
              <h2 id="co-ov">{{ 'Resumo de todos os recintos' | t }}</h2>
              <div class="co__actions">
                @for (d of [7, 30, 90]; track d) {
                  <button type="button" class="jynlo-action" [class.jynlo-action--primary]="days === d" (click)="loadOverview(d)">{{ '{{n}} dias' | t:{ n: d } }}</button>
                }
              </div>
            </div>
            @if (overview; as o) {
              <div class="co__tiles">
                <div class="co__tile"><span>{{ 'Pedidos por responder' | t }}</span><strong>{{ o.pendingRequests }}</strong></div>
                <div class="co__tile"><span>{{ 'Reservas confirmadas' | t }}</span><strong>{{ o.confirmed }}</strong></div>
                <div class="co__tile"><span>{{ 'Ocupação' | t }}</span><strong>{{ o.occupancyPercent === null ? '—' : o.occupancyPercent + '%' }}</strong></div>
                <div class="co__tile"><span>{{ 'Receita estimada' | t }}</span><strong>{{ euros(o.estimatedRevenueCents) }}</strong></div>
                <div class="co__tile"><span>{{ 'Por cobrar' | t }}</span><strong>{{ euros(o.unpaidPastCents) }}</strong></div>
              </div>
              @if (o.venues.length) {
                <table class="co__table">
                  <thead><tr><th>{{ 'Recinto' | t }}</th><th class="num">{{ 'Pedidos' | t }}</th><th class="num">{{ 'Reservas' | t }}</th>
                    <th class="num">{{ 'Ocupação' | t }}</th><th class="num">{{ 'Receita' | t }}</th><th class="num">{{ 'Por cobrar' | t }}</th></tr></thead>
                  <tbody>
                    @for (v of o.venues; track v.venueId) {
                      <tr><td><a [routerLink]="['/menu/venues', v.venueId, 'manage']" [queryParams]="{ tab: 'stats' }">{{ v.name }}</a></td>
                        <td class="num">{{ v.pendingRequests }}</td><td class="num">{{ v.confirmed }}</td>
                        <td class="num">{{ v.occupancyPercent === null ? '—' : v.occupancyPercent + '%' }}</td>
                        <td class="num">{{ euros(v.estimatedRevenueCents) }}</td><td class="num">{{ euros(v.unpaidPastCents) }}</td></tr>
                    }
                  </tbody>
                </table>
              } @else { <p class="co__muted">{{ 'Ainda não há recintos na empresa. Junta-os no separador Recintos.' | t }}</p> }
            } @else { <p class="co__muted">{{ 'A carregar…' | t }}</p> }
          </section>
        }

        @if (tab === 'venues') {
          <section class="co__card" aria-labelledby="co-v">
            <h2 id="co-v">{{ 'Recintos da empresa' | t }}</h2>
            @for (v of c.venues; track v.venueId) {
              <div class="co__row">
                <div><strong>{{ v.name }}</strong> <span class="co__muted">· {{ v.city }}</span>
                  @if (v.pendingRequests) { <span class="co__badge co__badge--wait">{{ '{{n}} por responder' | t:{ n: v.pendingRequests } }}</span> }</div>
                <div class="co__actions">
                  <a class="jynlo-action jynlo-action--primary" [routerLink]="['/menu/venues', v.venueId, 'manage']">{{ 'Gerir' | t }}</a>
                  @if (isOwner) { <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="removeVenue(v.venueId)">{{ 'Tirar da empresa' | t }}</button> }
                </div>
              </div>
            } @empty { <p class="co__muted">{{ 'Ainda não há recintos na empresa.' | t }}</p> }
            <h2 style="margin-top:8px">{{ 'Juntar um recinto que já geres' | t }}</h2>
            @if (addable.length) {
              @for (v of addable; track v.venueId) {
                <div class="co__row"><div><strong>{{ v.name }}</strong> <span class="co__muted">· {{ v.city }}</span></div>
                  <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="addVenue(v.venueId)">{{ 'Juntar à empresa' | t }}</button></div>
              }
            } @else {
              <p class="co__muted">{{ 'Para juntar um recinto, pede a gestão dele na página do recinto («Gerir este recinto na Jynlo») em nome desta empresa. Quando for aprovado, entra logo aqui.' | t }}</p>
            }
            <a class="jynlo-action jynlo-action--neutral" routerLink="/menu/venues">{{ 'Procurar recintos' | t }}</a>
          </section>
        }

        @if (tab === 'team') {
          <section class="co__card" aria-labelledby="co-t">
            <h2 id="co-t">{{ 'Equipa da empresa' | t }}</h2>
            <p class="co__muted">{{ 'Cada pessoa entra com a sua conta Jynlo. Os donos gerem a empresa e a equipa; os gestores gerem os recintos. Todos veem o painel de cada recinto da empresa.' | t }}</p>
            @for (m of c.members; track m.username) {
              <div class="co__row">
                <div><strong>&#64;{{ m.username }}</strong> <span class="co__badge">{{ (m.role === 'OWNER' ? 'Dono' : 'Gestor') | t }}</span></div>
                @if (isOwner && m.username.toLowerCase() !== me) {
                  <div class="co__actions">
                    <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="setRole(m.username, m.role === 'OWNER' ? 'MANAGER' : 'OWNER')">
                      {{ (m.role === 'OWNER' ? 'Passar a gestor' : 'Passar a dono') | t }}</button>
                    <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="removeMember(m.username)">{{ 'Retirar' | t }}</button>
                  </div>
                }
              </div>
            }
            @if (isOwner) {
              <form class="co__fields" (ngSubmit)="addMember()">
                <label>{{ 'Adicionar pelo @utilizador da Jynlo' | t }}<input name="newMember" [(ngModel)]="newMember" maxlength="120" placeholder="@utilizador"></label>
                <label>{{ 'Papel' | t }}<select name="newRole" [(ngModel)]="newRole"><option value="MANAGER">{{ 'Gestor' | t }}</option><option value="OWNER">{{ 'Dono' | t }}</option></select></label>
                <div class="co__actions" style="align-self:end"><button type="submit" class="jynlo-action jynlo-action--primary" [disabled]="busy || !newMember.trim()">{{ 'Adicionar' | t }}</button></div>
              </form>
            }
            <div class="co__actions"><button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="leave()">{{ 'Sair da empresa' | t }}</button></div>
          </section>
        }

        @if (tab === 'profile') {
          <section class="co__card" aria-labelledby="co-p">
            <h2 id="co-p">{{ 'Perfil da empresa' | t }}</h2>
            <p class="co__muted">{{ 'O perfil é como o de uma pessoa: as pessoas seguem a empresa e veem as publicações no feed. Os recintos aparecem sempre na pesquisa e no mapa.' | t }}
              @if (c.verified) { <a [routerLink]="['/empresas', profile?.handle || c.id]">{{ 'Ver perfil' | t }} →</a> }</p>
            <div class="co__fields">
              <label>{{ 'Nome no perfil (@)' | t }}<input name="handle" [value]="handle" (input)="handle = $any($event.target).value" maxlength="30" placeholder="padelclube" [disabled]="!isOwner"></label>
              <label>{{ 'Quem pode ver' | t }}<select name="visibility" [value]="visibility" (change)="visibility = $any($event.target).value" [disabled]="!isOwner">
                <option value="PUBLIC">{{ 'Público: qualquer pessoa pode seguir' | t }}</option>
                <option value="PRIVATE">{{ 'Privado: seguir passa a ser um pedido' | t }}</option></select></label>
            </div>
            @if (isOwner) { <div class="co__actions" style="margin-top:12px"><button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="saveProfile()">{{ 'Guardar perfil' | t }}</button></div> }
            <div class="co__fields" style="margin-top:16px">
              @for (k of imageKinds; track k.id) {
                <div class="co__image">
                  <strong>{{ k.label | t }}</strong>
                  @if (imageUrl(k.id); as url) { <img [src]="url" [alt]="k.label | t" [class.co__image--logo]="k.id === 'logo'"> }
                  @else { <span class="co__muted">{{ 'Sem imagem.' | t }}</span> }
                  <span class="co__actions">
                    <label class="jynlo-action jynlo-action--neutral">{{ 'Escolher imagem' | t }}
                      <input type="file" accept="image/jpeg,image/png,image/webp" hidden (change)="upload(k.id, $event)"></label>
                    @if (imageUrl(k.id)) { <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="removeImage(k.id)">{{ 'Remover' | t }}</button> }
                  </span>
                </div>
              }
            </div>
          </section>
          @if (requests.length || visibility === 'PRIVATE') {
            <section class="co__card" aria-labelledby="co-r">
              <h2 id="co-r">{{ 'Pedidos para seguir' | t }}</h2>
              @for (r of requests; track r.username) {
                <div class="co__row"><div><strong>{{ r.displayName }}</strong>&nbsp;<span class="co__muted">&#64;{{ r.username }}</span></div>
                  <span class="co__actions"><button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="decide(r.username, true)">{{ 'Aceitar' | t }}</button>
                    <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="decide(r.username, false)">{{ 'Recusar' | t }}</button></span></div>
              } @empty { <p class="co__muted">{{ 'Sem pedidos pendentes.' | t }}</p> }
            </section>
          }
        }
        @if (tab === 'details') {
          <section class="co__card" aria-labelledby="co-d">
            <h2 id="co-d">{{ 'Dados da empresa' | t }}</h2>
            <p class="co__muted">{{ 'Mudar o nome ou o NIF faz a empresa voltar a «Por verificar».' | t }}</p>
            <form (ngSubmit)="save()">
              <div class="co__fields">
                <label>{{ 'Nome da empresa' | t }} *<input name="name" [(ngModel)]="form.name" required maxlength="120" [disabled]="!isOwner"></label>
                <label>{{ 'Tipo' | t }}<select name="kind" [(ngModel)]="form.kind" [disabled]="!isOwner">
                  <option value="COMPANY">{{ 'Empresa' | t }}</option><option value="CLUB">{{ 'Clube ou associação' | t }}</option>
                  <option value="COUNCIL">{{ 'Câmara municipal ou junta' | t }}</option></select></label>
                <label>{{ 'NIF' | t }}<input name="nif" [(ngModel)]="form.nif" maxlength="11" [disabled]="!isOwner"></label>
                <label>{{ 'Email de contacto' | t }}<input name="contactEmail" [(ngModel)]="form.contactEmail" type="email" maxlength="254" [disabled]="!isOwner"></label>
                <label>{{ 'Telefone' | t }}<input name="contactPhone" [(ngModel)]="form.contactPhone" maxlength="20" [disabled]="!isOwner"></label>
                <label>{{ 'Site' | t }}<input name="website" [(ngModel)]="form.website" maxlength="300" placeholder="https://" [disabled]="!isOwner"></label>
                <label class="co__wide">{{ 'Morada fiscal' | t }}<input name="billingAddress" [(ngModel)]="form.billingAddress" maxlength="300" [disabled]="!isOwner"></label>
                <label class="co__wide">{{ 'Descrição (aparece na página pública)' | t }}<textarea name="description" [(ngModel)]="form.description" maxlength="600" rows="3" [disabled]="!isOwner"></textarea></label>
              </div>
              @if (isOwner) { <div class="co__actions" style="margin-top:12px"><button type="submit" class="jynlo-action jynlo-action--primary" [disabled]="busy">{{ (busy ? 'A guardar…' : 'Guardar') | t }}</button></div> }
            </form>
          </section>
        }
        @if (message) { <p class="co__ok" role="status">{{ message }}</p> }
        @if (actionError) { <p class="co__error" role="alert">{{ actionError }}</p> }
      }
    </main>
  `,
  styles: [COMPANY_STYLES, `
    .co__image{display:grid;gap:8px;align-content:start}
    .co__image img{width:100%;max-height:140px;object-fit:cover;border-radius:12px;border:1px solid rgba(90,206,189,.25)}
    .co__image img.co__image--logo{width:96px;height:96px;border-radius:20px}
  `],
})
export class CompanyComponent implements OnInit {
  private readonly api = inject(CompanyService);
  private readonly venueApi = inject(VenueBookingService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthenticationService, { optional: true });
  readonly tabs: { id: CompanyTab; label: string }[] = [
    { id: 'overview', label: 'Resumo' }, { id: 'profile', label: 'Perfil' }, { id: 'venues', label: 'Recintos' }, { id: 'team', label: 'Equipa' }, { id: 'details', label: 'Dados' },
  ];
  id = 0;
  tab: CompanyTab = 'overview';
  company: CompanyView | null = null;
  overview: CompanyOverview | null = null;
  managed: ManagedVenue[] = [];
  form: CompanyInput = emptyCompanyInput();
  profile: CompanyProfile | null = null;
  handle = '';
  visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC';
  requests: CompanyFollowRequest[] = [];
  readonly imageKinds: { id: 'logo' | 'cover'; label: string }[] = [{ id: 'logo', label: 'Logótipo' }, { id: 'cover', label: 'Capa' }];
  days = 30;
  me = '';
  newMember = '';
  newRole: CompanyRole = 'MANAGER';
  busy = false;
  error = '';
  actionError = '';
  message = '';

  get isOwner(): boolean { return this.company?.myRole === 'OWNER'; }
  get addable(): ManagedVenue[] {
    const inCompany = new Set((this.company?.venues ?? []).map(v => v.venueId));
    return this.managed.filter(v => !inCompany.has(v.venueId));
  }

  ngOnInit(): void {
    this.id = Number(this.route.snapshot.paramMap.get('id')) || 0;
    this.me = (this.auth?.loggedInPerfilname || '').trim().toLowerCase();
    const requested = this.route.snapshot.queryParamMap.get('tab');
    if (this.tabs.some(x => x.id === requested)) this.tab = requested as CompanyTab;
    this.api.get(this.id).subscribe({
      next: c => { this.apply(c); this.cdr.markForCheck(); },
      error: e => { this.error = companyError(e, t('Não foi possível abrir a empresa.')); this.cdr.markForCheck(); }
    });
    this.venueApi.managed().subscribe({ next: l => { this.managed = l ?? []; this.cdr.markForCheck(); }, error: () => {} });
    this.loadOverview(this.days);
    this.loadProfile();
  }

  loadProfile(): void {
    if (!this.id) return;
    this.api.profile(String(this.id), true).subscribe({
      next: p => { this.applyProfile(p); this.cdr.markForCheck(); }, error: () => {}
    });
    this.api.followRequests(this.id).subscribe({ next: l => { this.requests = l ?? []; this.cdr.markForCheck(); }, error: () => {} });
  }

  imageUrl(kind: 'logo' | 'cover'): string | null { return kind === 'logo' ? this.profile?.logoUrl ?? null : this.profile?.coverUrl ?? null; }

  saveProfile(): void {
    if (this.busy) return;
    const handle = this.handle.trim().replace(/^@/, '').toLowerCase();
    this.busy = true; this.message = ''; this.actionError = '';
    this.api.saveProfileSettings(this.id, handle, this.visibility).subscribe({
      next: r => {
        this.busy = false;
        this.handle = r?.handle ?? ''; this.visibility = r?.visibility ?? this.visibility;
        if (this.profile) this.profile = { ...this.profile, handle: r?.handle ?? null, visibility: this.visibility };
        if (this.visibility === 'PUBLIC') this.requests = [];
        this.message = t('Perfil guardado.'); this.cdr.markForCheck();
      },
      error: e => { this.busy = false; this.actionError = companyError(e, t('Não foi possível guardar. Tenta outra vez.')); this.cdr.markForCheck(); }
    });
  }

  upload(kind: 'logo' | 'cover', event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file || this.busy) return;
    if (file.size > 8 * 1024 * 1024) { this.actionError = t('A imagem tem de ter até 8 MB.'); this.cdr.markForCheck(); return; }
    this.busy = true; this.message = ''; this.actionError = '';
    this.api.uploadImage(this.id, kind, file).subscribe({
      next: p => { this.busy = false; if (p) this.applyProfile(p); this.message = t('Imagem guardada.'); this.cdr.markForCheck(); },
      error: e => { this.busy = false; this.actionError = companyError(e, t('Não foi possível enviar a imagem.')); this.cdr.markForCheck(); }
    });
  }

  removeImage(kind: 'logo' | 'cover'): void {
    if (this.busy) return;
    this.busy = true; this.message = ''; this.actionError = '';
    this.api.removeImage(this.id, kind).subscribe({
      next: p => { this.busy = false; if (p) this.applyProfile(p); this.message = t('Imagem removida.'); this.cdr.markForCheck(); },
      error: e => { this.busy = false; this.actionError = companyError(e, t('Não foi possível guardar. Tenta outra vez.')); this.cdr.markForCheck(); }
    });
  }

  decide(username: string, accept: boolean): void {
    if (this.busy) return;
    this.busy = true;
    (accept ? this.api.acceptRequest(this.id, username) : this.api.declineRequest(this.id, username)).subscribe({
      next: l => { this.busy = false; this.requests = l ?? this.requests.filter(r => r.username !== username); this.cdr.markForCheck(); },
      error: e => { this.busy = false; this.actionError = companyError(e, t('Não foi possível guardar. Tenta outra vez.')); this.cdr.markForCheck(); }
    });
  }

  private applyProfile(p: CompanyProfile): void {
    this.profile = p; this.handle = p.handle ?? ''; this.visibility = p.visibility ?? 'PUBLIC';
  }

  select(tab: CompanyTab): void {
    this.tab = tab; this.message = ''; this.actionError = '';
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: tab === 'overview' ? null : tab }, replaceUrl: true });
    this.cdr.markForCheck();
  }

  loadOverview(days: number): void {
    this.days = days;
    this.api.overview(this.id, days).subscribe({
      next: o => { this.overview = o; this.cdr.markForCheck(); },
      error: () => { this.overview = null; this.cdr.markForCheck(); }
    });
  }

  kindLabel(kind: string): string { return kind === 'COUNCIL' ? 'Câmara municipal ou junta' : kind === 'CLUB' ? 'Clube ou associação' : 'Empresa'; }

  euros(cents: number): string {
    return new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format((cents || 0) / 100);
  }

  addVenue(venueId: number): void { this.run(this.api.addVenue(this.id, venueId), 'Recinto juntado à empresa.', true); }
  removeVenue(venueId: number): void { this.run(this.api.removeVenue(this.id, venueId), 'Recinto retirado da empresa.', true); }
  addMember(): void {
    const u = this.newMember.trim().replace(/^@/, '');
    this.run(this.api.addMember(this.id, u, this.newRole), 'Pessoa adicionada à equipa.');
    this.newMember = '';
  }
  setRole(username: string, role: CompanyRole): void { this.run(this.api.changeRole(this.id, username, role), 'Papel alterado.'); }
  removeMember(username: string): void { this.run(this.api.removeMember(this.id, username), 'Pessoa retirada da equipa.'); }
  leave(): void {
    if (this.busy || !this.me) return;
    this.busy = true;
    this.api.removeMember(this.id, this.me).subscribe({
      next: () => { this.busy = false; void this.router.navigate(['/menu/companies']); },
      error: e => { this.busy = false; this.actionError = companyError(e, t('Não foi possível sair da empresa.')); this.cdr.markForCheck(); }
    });
  }
  save(): void { this.run(this.api.update(this.id, this.form), 'Dados guardados.'); }

  private run(call: import('rxjs').Observable<CompanyView | null>, ok: string, refreshOverview = false): void {
    if (this.busy) return;
    this.busy = true; this.message = ''; this.actionError = '';
    call.subscribe({
      next: c => { this.busy = false; if (c) this.apply(c); this.message = t(ok); if (refreshOverview) this.loadOverview(this.days); this.cdr.markForCheck(); },
      error: e => { this.busy = false; this.actionError = companyError(e, t('Não foi possível guardar. Tenta outra vez.')); this.cdr.markForCheck(); }
    });
  }

  private apply(c: CompanyView): void {
    this.company = c;
    this.form = { name: c.name, kind: c.kind, nif: c.nif ?? '', description: c.description ?? '', contactEmail: c.contactEmail ?? '',
      contactPhone: c.contactPhone ?? '', website: c.website ?? '', billingAddress: c.billingAddress ?? '' };
  }
}
