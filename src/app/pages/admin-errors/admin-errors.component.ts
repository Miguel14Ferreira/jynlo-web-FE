import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { environment } from '../../../environment/environment';

export interface AdminError {
  id: number; platform: string; appVersion: string | null; route: string | null; message: string; stack: string | null;
  fatal: boolean; occurrences: number; firstSeen: string; lastSeen: string; resolvedAt: string | null;
}

/** Administração → Erros: what failed on the website, the app and the server, grouped and counted. */
@Component({
  selector: 'app-admin-errors',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ae">
      <a class="ae__back" routerLink="/menu/admin">← {{ 'Administração' | t }}</a>
      <h2>{{ 'Erros' | t }}</h2>
      <p class="ae__muted">{{ 'Erros do site, da app e do servidor, agrupados. Se houver erros, a equipa recebe um email todas as manhãs. Sem nomes nem contactos das pessoas; guardados 30 dias.' | t }}</p>
      <div class="ae__bar" role="group" [attr.aria-label]="'Período' | t">
        @for (d of [1, 7, 30]; track d) {
          <button type="button" class="ae__chip" [class.is-on]="days === d" (click)="setDays(d)">{{ (d === 1 ? 'Últimas 24 h' : d === 7 ? '7 dias' : '30 dias') | t }}</button>
        }
        <label class="ae__check"><input type="checkbox" [checked]="showResolved" (change)="toggleResolved()"> {{ 'Mostrar resolvidos' | t }}</label>
        @if (openCount > 1) { <button type="button" class="jynlo-action jynlo-action--neutral" [disabled]="busy" (click)="resolveAll()">{{ 'Marcar todos como resolvidos' | t }}</button> }
      </div>
      @if (loading) { <p class="ae__muted">{{ 'A carregar…' | t }}</p> }
      @else if (!list.length) { <p class="ae__ok">✓ {{ 'Sem erros neste período.' | t }}</p> }
      @for (e of list; track e.id) {
        <article class="ae__item" [class.is-resolved]="e.resolvedAt">
          <div class="ae__head">
            <span class="ae__tag" [attr.data-p]="e.platform">{{ platformLabel(e.platform) | t }}</span>
            @if (e.fatal) { <span class="ae__tag ae__tag--fatal">{{ 'Bloqueou o ecrã' | t }}</span> }
            <strong class="ae__count">{{ e.occurrences }}×</strong>
            <span class="ae__muted">{{ 'Última vez' | t }}: {{ when(e.lastSeen) }}@if (e.appVersion) { · v{{ e.appVersion }} }</span>
          </div>
          <p class="ae__msg">{{ e.message }}</p>
          @if (e.route) { <code class="ae__route">{{ e.route }}</code> }
          @if (e.stack) {
            <details><summary>{{ 'Detalhes técnicos' | t }}</summary><pre>{{ e.stack }}</pre></details>
          }
          <div class="ae__actions">
            @if (e.resolvedAt) { <span class="ae__ok">✓ {{ 'Resolvido' | t }}</span> }
            @else { <button type="button" class="jynlo-action jynlo-action--primary" [disabled]="busy" (click)="resolve(e)">{{ 'Marcar como resolvido' | t }}</button> }
            <span class="ae__muted">{{ 'Primeira vez' | t }}: {{ when(e.firstSeen) }}</span>
          </div>
        </article>
      }
      @if (error) { <p class="ae__error" role="alert">{{ error }}</p> }
    </section>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:radial-gradient(circle at top right, rgba(99,102,241,.13), transparent 34rem), linear-gradient(145deg, #07111f, #102f46)}
    .ae { display:grid; gap:.8rem; max-width:960px; margin:0 auto; padding:6.4rem 1rem 4rem; color:#eafff9; }
    .ae__back { color:#7ae5c5; font-weight:700; text-decoration:none; min-height:44px; display:inline-flex; align-items:center; }
    .ae__muted { color:#a9c7c9; margin:0; font-size:.9rem; }
    .ae__bar { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; }
    .ae__chip { min-height:40px; padding:0 .9rem; border-radius:999px; border:1px solid rgba(96,176,182,.45); background:transparent; color:#d8f3f1; font-weight:700; cursor:pointer; }
    .ae__chip.is-on { background:#7ae5c5; color:#04161e; border-color:#7ae5c5; }
    .ae__check { display:inline-flex; align-items:center; gap:.4rem; min-height:40px; }
    .ae__item { display:grid; gap:.45rem; padding:.9rem; border-radius:14px; border:1px solid rgba(96,176,182,.3); background:rgba(4,30,40,.35); }
    .ae__item.is-resolved { opacity:.6; }
    .ae__head { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; }
    .ae__tag { padding:.15rem .55rem; border-radius:999px; font-size:.78rem; font-weight:800; background:rgba(122,229,197,.15); color:#7ae5c5; }
    .ae__tag[data-p=server] { background:rgba(165,180,252,.18); color:#c7d2fe; }
    .ae__tag[data-p=android], .ae__tag[data-p=ios] { background:rgba(253,230,138,.15); color:#fde68a; }
    .ae__tag--fatal { background:rgba(252,165,165,.18); color:#fca5a5; }
    .ae__count { font-size:1.05rem; }
    .ae__msg { margin:0; font-weight:700; word-break:break-word; }
    .ae__route { color:#a9c7c9; font-size:.85rem; }
    pre { white-space:pre-wrap; word-break:break-word; font-size:.78rem; color:#cfe9ea; margin:.4rem 0 0; }
    .ae__actions { display:flex; flex-wrap:wrap; align-items:center; gap:.7rem; }
    .ae__ok { color:#7cf6df; font-weight:800; margin:0; }
    .ae__error { color:#fca5a5; }
  `],
})
export class AdminErrorsComponent implements OnInit {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  list: AdminError[] = [];
  days = 7;
  showResolved = false;
  loading = true;
  busy = false;
  error = '';

  get openCount(): number { return this.list.filter(e => !e.resolvedAt).length; }

  ngOnInit(): void { this.load(); }

  load(): void {
    if (!this.http) { this.loading = false; return; }
    this.loading = true; this.error = '';
    this.http.get<AdminError[]>(`${environment.apiUrl}/api/admin/errors?days=${this.days}&resolved=${this.showResolved}`)
      .pipe(timeout(15000), finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({ next: l => { this.list = l ?? []; }, error: () => { this.error = t('Não foi possível carregar os erros.'); } });
  }

  setDays(d: number): void { this.days = d; this.load(); }
  toggleResolved(): void { this.showResolved = !this.showResolved; this.load(); }

  resolve(e: AdminError): void {
    if (this.busy || !this.http) return;
    this.busy = true;
    this.http.post<void>(`${environment.apiUrl}/api/admin/errors/${e.id}/resolve`, {}).pipe(timeout(15000),
      finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => {
          const now = new Date().toISOString();
          this.list = this.showResolved ? this.list.map(x => x.id === e.id ? { ...x, resolvedAt: now } : x) : this.list.filter(x => x.id !== e.id);
        },
        error: () => { this.error = t('Não foi possível guardar. Tenta outra vez.'); }
      });
  }

  resolveAll(): void {
    if (this.busy || !this.http) return;
    this.busy = true;
    this.http.post<{ resolved: number }>(`${environment.apiUrl}/api/admin/errors/resolve-all`, {}).pipe(timeout(15000),
      finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({ next: () => this.load(), error: () => { this.error = t('Não foi possível guardar. Tenta outra vez.'); } });
  }

  platformLabel(p: string): string {
    return p === 'server' ? 'Servidor' : p === 'android' ? 'App Android' : p === 'ios' ? 'App iPhone' : 'Site';
  }
  when(iso: string): string {
    try { return new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); }
    catch { return ''; }
  }
}
