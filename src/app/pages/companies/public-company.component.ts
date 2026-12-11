import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appLocale, appTranslate as t } from '../../i18n/i18n.service';
import { AuthenticationService } from '../../services/authethication.service';
import { CompanyPost, CompanyProfile, CompanyService, companyError } from '../../services/company.service';
import { COMPANY_STYLES } from './company-styles';

type ProfileTab = 'venues' | 'posts' | 'members';

/** The company profile: a normal profile, company version (venues, posts, members, followers). */
@Component({
  selector: 'app-public-company',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="co cp">
      @if (error) { <p class="co__error" role="alert">{{ error }}</p> }
      @if (company; as c) {
        <header class="cp__head">
          <div class="cp__cover" [style.background-image]="c.coverUrl ? 'url(' + c.coverUrl + ')' : null"></div>
          <div class="cp__id">
            <div class="cp__logo">
              @if (c.logoUrl) { <img [src]="c.logoUrl" [alt]="('Logótipo de {{name}}' | t:{ name: c.name })"> }
              @else { <span aria-hidden="true">{{ initials(c.name) }}</span> }
            </div>
            <div class="cp__names">
              <span class="co__kicker">{{ kindLabel(c.kind) | t }}</span>
              <h1>{{ c.name }}
                @if (c.verified) { <span class="co__badge" [title]="'Verificada pela Jynlo' | t">✓ {{ 'Verificada' | t }}</span> }
                @else { <span class="co__badge co__badge--wait">{{ 'Por verificar' | t }}</span> }
              </h1>
              @if (c.handle) { <span class="co__muted">&#64;{{ c.handle }}</span> }
            </div>
            <div class="cp__buttons">
              @if (c.canManage) {
                <a class="jynlo-action jynlo-action--neutral" [routerLink]="['/menu/companies', c.id]">{{ 'Gerir empresa' | t }}</a>
              } @else {
                <button type="button" class="jynlo-action" [class.jynlo-action--primary]="c.relation === 'NONE'"
                  [class.jynlo-action--neutral]="c.relation !== 'NONE'" [disabled]="busy" (click)="toggleFollow()">
                  {{ followLabel(c.relation) | t }}
                </button>
              }
            </div>
          </div>
          <div class="cp__stats">
            <span><strong>{{ c.venues.length }}</strong> {{ (c.venues.length === 1 ? 'recinto' : 'recintos') | t }}</span>
            <span><strong>{{ c.memberCount }}</strong> {{ (c.memberCount === 1 ? 'membro' : 'membros') | t }}</span>
            <span><strong>{{ c.followers }}</strong> {{ (c.followers === 1 ? 'seguidor' : 'seguidores') | t }}</span>
            @if (c.visibility === 'PRIVATE') { <span>🔒 {{ 'Privada' | t }}</span> }
          </div>
          @if (c.description) { <p class="cp__bio">{{ c.description }}</p> }
          <div class="co__actions cp__contacts">
            @if (safeSite(c.website); as site) { <a [href]="site" target="_blank" rel="noopener noreferrer">{{ 'Site' | t }} ↗</a> }
            @if (c.contactPhone) { <a [href]="'tel:' + c.contactPhone.replace(' ', '')">{{ c.contactPhone }}</a> }
            @if (c.contactEmail) { <a [href]="'mailto:' + c.contactEmail">{{ c.contactEmail }}</a> }
          </div>
        </header>

        <nav class="co__tabs" role="tablist" [attr.aria-label]="'Secções do perfil da empresa' | t">
          @for (x of tabs; track x.id) {
            <button type="button" role="tab" class="co__tab" [class.is-active]="tab === x.id" [attr.aria-selected]="tab === x.id"
              (click)="tab = x.id">{{ x.label | t }}</button>
          }
        </nav>

        @if (tab === 'venues') {
          <section class="co__card">
            @for (v of c.venues; track v.venueId) {
              <div class="co__row"><div><strong>{{ v.name }}</strong>&nbsp;<span class="co__muted">· {{ v.city }}@if (v.sports) { · {{ v.sports }} }</span></div>
                <a class="jynlo-action jynlo-action--primary" [routerLink]="['/menu/venues', v.venueId]">{{ 'Ver recinto' | t }}</a></div>
            } @empty { <p class="co__muted">{{ 'Ainda sem recintos públicos.' | t }}</p> }
          </section>
        }

        @if (tab !== 'venues' && c.locked) {
          <section class="co__card cp__locked">
            <strong>🔒 {{ 'Esta empresa é privada' | t }}</strong>
            <p class="co__muted">{{ 'Segue-a para veres as publicações e a equipa. Os recintos estão sempre visíveis.' | t }}</p>
          </section>
        }

        @if (tab === 'posts' && !c.locked) {
          @if (c.canManage) {
            <section class="co__card">
              <label class="cp__compose"><span>{{ 'Publicar como {{name}}' | t:{ name: c.name } }}</span>
                <textarea [value]="draft" (input)="draft = $any($event.target).value" maxlength="2000" rows="3"
                  [placeholder]="'Novidades, torneios, horários…' | t"></textarea></label>
              <div class="co__actions"><button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy || !draft.trim()" (click)="publish()">{{ 'Publicar' | t }}</button></div>
            </section>
          }
          @for (p of c.posts || []; track p.id) {
            <article class="co__card cp__post">
              <header class="cp__post-head">
                <span class="cp__logo cp__logo--sm">@if (c.logoUrl) { <img [src]="c.logoUrl" alt=""> } @else { <span aria-hidden="true">{{ initials(c.name) }}</span> }</span>
                <div><strong>{{ c.name }}</strong><br><span class="co__muted">{{ when(p.createdAt) }}</span></div>
                @if (p.canDelete) {
                  @if (confirmDelete === p.id) {
                    <span class="co__actions"><button type="button" class="jynlo-action jynlo-action--danger" (click)="removePost(p)">{{ 'Apagar' | t }}</button>
                      <button type="button" class="jynlo-action jynlo-action--neutral" (click)="confirmDelete = null">{{ 'Cancelar' | t }}</button></span>
                  } @else { <button type="button" class="jynlo-action jynlo-action--neutral" (click)="confirmDelete = p.id">{{ 'Apagar' | t }}</button> }
                }
              </header>
              <p class="cp__body">{{ p.body }}</p>
            </article>
          } @empty { <p class="co__muted">{{ 'Ainda sem publicações.' | t }}</p> }
        }

        @if (tab === 'members' && !c.locked) {
          <section class="co__card">
            @for (m of c.members || []; track m.username) {
              <div class="co__row"><a [routerLink]="['/menu/profiles', m.username]"><strong>{{ m.displayName }}</strong>&nbsp;<span class="co__muted">&#64;{{ m.username }}</span></a>
                <span class="co__badge">{{ (m.role === 'OWNER' ? 'Dono' : 'Gestor') | t }}</span></div>
            }
          </section>
        }
        @if (notice) { <p class="co__ok" role="status">{{ notice }}</p> }
        @if (actionError) { <p class="co__error" role="alert">{{ actionError }}</p> }
      }
    </main>
  `,
  styles: [COMPANY_STYLES, `
    .cp__head{display:grid;gap:12px;margin-bottom:14px}
    .cp__cover{height:clamp(120px,22vw,220px);border-radius:18px;background:linear-gradient(135deg,#0b3b4a,#0f5c58 55%,#22d3b8) center/cover no-repeat;border:1px solid rgba(90,206,189,.22)}
    .cp__id{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px 14px;margin-top:-48px;padding:0 12px}
    .cp__logo{width:96px;height:96px;flex:0 0 auto;border-radius:22px;overflow:hidden;display:grid;place-items:center;background:#06303b;border:3px solid #04161e;color:#7ae5c5;font-size:2rem;font-weight:900}
    .cp__logo img{width:100%;height:100%;object-fit:cover}
    .cp__logo--sm{width:40px;height:40px;border-radius:10px;border-width:1px;font-size:.95rem}
    .cp__names{display:grid;gap:2px;flex:1 1 240px;min-width:0;padding-top:56px}
    .cp__names h1{margin:0;line-height:1.1}
    .cp__names h1{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .cp__buttons{display:flex;gap:8px;padding-top:62px}
    @media (max-width:640px){.cp__names{order:3;flex-basis:100%;padding-top:0}.cp__buttons{padding-top:56px;margin-left:auto}}
    .cp__stats{display:flex;flex-wrap:wrap;gap:16px;padding:0 12px;color:#cfe9ea}
    .cp__bio{margin:0;padding:0 12px;white-space:pre-line;color:#d8f3f1}
    .cp__contacts{padding:0 12px}
    .cp__compose{display:grid;gap:6px;font-weight:700}
    .cp__compose textarea{font:inherit;font-weight:400;padding:.6rem .75rem;border-radius:10px;border:1px solid rgba(96,176,182,.45);background:rgba(3,22,32,.8);color:#eafffb;resize:vertical}
    .cp__post-head{display:flex;align-items:center;gap:10px}
    .cp__post-head > div{flex:1}
    .cp__body{margin:0;white-space:pre-line}
    .cp__locked{text-align:center}
  `],
})
export class PublicCompanyComponent implements OnInit, OnDestroy {
  private readonly api = inject(CompanyService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthenticationService, { optional: true });
  private sub?: Subscription;
  readonly tabs: { id: ProfileTab; label: string }[] = [
    { id: 'venues', label: 'Recintos' }, { id: 'posts', label: 'Publicações' }, { id: 'members', label: 'Membros' }];
  tab: ProfileTab = 'venues';
  company: CompanyProfile | null = null;
  error = '';
  notice = '';
  actionError = '';
  busy = false;
  draft = '';
  confirmDelete: number | null = null;

  private get signedIn(): boolean {
    try { return !!this.auth?.hasSessionCandidate(); } catch { return false; }
  }

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe(params => this.load(params.get('id') || ''));
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  load(key: string): void {
    this.api.profile(key, this.signedIn).subscribe({
      next: c => { this.company = c; this.error = ''; this.cdr.markForCheck(); },
      error: () => { this.company = null; this.error = t('Esta empresa não existe ou ainda não foi verificada.'); this.cdr.markForCheck(); }
    });
  }

  toggleFollow(): void {
    const c = this.company;
    if (!c || this.busy) return;
    if (!this.signedIn) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.busy = true;
    this.actionError = '';
    const call = c.relation === 'NONE' ? this.api.follow(c.id) : this.api.unfollow(c.id);
    call.pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); })).subscribe({
      next: r => {
        const was = c.relation;
        this.company = { ...c, relation: r.relation, followers: c.followers + (r.relation === 'FOLLOWING' ? 1 : 0) - (was === 'FOLLOWING' ? 1 : 0) };
        if (r.relation === 'FOLLOWING' && c.locked) this.load(String(c.id));
      },
      error: e => { this.actionError = companyError(e, t('Não foi possível guardar. Tenta outra vez.')); }
    });
  }

  publish(): void {
    const c = this.company;
    const body = this.draft.trim();
    if (!c || !body || this.busy) return;
    this.busy = true;
    this.api.publish(c.id, body).pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); })).subscribe({
      next: p => { this.draft = ''; this.company = { ...c, posts: [p, ...(c.posts || [])] }; this.notice = t('Publicado.'); },
      error: e => { this.actionError = companyError(e, t('Não foi possível publicar.')); }
    });
  }

  removePost(p: CompanyPost): void {
    const c = this.company;
    if (!c) return;
    this.confirmDelete = null;
    this.api.deletePost(c.id, p.id).subscribe({
      next: () => { this.company = { ...c, posts: (c.posts || []).filter(x => x.id !== p.id) }; this.cdr.markForCheck(); },
      error: e => { this.actionError = companyError(e, t('Não foi possível apagar.')); this.cdr.markForCheck(); }
    });
  }

  followLabel(r: string): string {
    return r === 'FOLLOWING' ? 'A seguir ✓' : r === 'REQUESTED' ? 'Pedido enviado ✓' : 'Seguir +';
  }
  kindLabel(kind: string): string {
    return kind === 'COUNCIL' ? 'Câmara municipal ou junta' : kind === 'CLUB' ? 'Clube ou associação' : 'Empresa';
  }
  initials(name: string): string {
    return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
  }
  safeSite(url: string | null): string | null {
    return url && /^https?:\/\//i.test(url) ? url : null;
  }
  when(iso: string): string {
    try { return new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); }
    catch { return ''; }
  }
}
