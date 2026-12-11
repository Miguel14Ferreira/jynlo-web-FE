import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, of, catchError, finalize } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { ShareService, ShareTarget } from '../../services/share.service';

/** «Partilhar»: choose several people, groups or communities, add a note, send once; or copy the link / WhatsApp. */
@Component({
  selector: 'app-share-sheet',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ss__backdrop" (click)="closed.emit()"></div>
    <section class="ss" role="dialog" aria-modal="true" [attr.aria-label]="'Partilhar' | t">
      <header class="ss__head">
        <strong>{{ 'Partilhar' | t }}</strong>
        <button type="button" class="ss__close" (click)="closed.emit()" [attr.aria-label]="'Fechar' | t">✕</button>
      </header>
      @if (done) {
        <div class="ss__done" role="status">
          <span class="ss__tick" aria-hidden="true">✓</span>
          <strong>{{ doneText }}</strong>
          @if (failed.length) { <small>{{ 'Não foi possível enviar para: {{names}}' | t:{ names: failed.join(', ') } }}</small> }
          <button type="button" class="jynlo-action jynlo-action--primary" (click)="closed.emit()">{{ 'Fechar' | t }}</button>
        </div>
      } @else {
        <input class="ss__search" type="search" [ngModel]="query" (ngModelChange)="search($event)" maxlength="60"
          [placeholder]="'Procurar pessoas, grupos ou comunidades' | t" [attr.aria-label]="'Procurar' | t" autocomplete="off">
        @if (selected.length) {
          <div class="ss__chips">
            @for (s of selected; track s.kind + s.id) {
              <button type="button" class="ss__chip" (click)="toggle(s)" [attr.aria-label]="('Tirar {{name}}' | t:{ name: s.title })">{{ s.title }} ✕</button>
            }
          </div>
        }
        <div class="ss__list" role="listbox" aria-multiselectable="true">
          @if (loading) { <p class="ss__muted">{{ 'A carregar…' | t }}</p> }
          @else if (!targets.length) { <p class="ss__muted">{{ (query ? 'Sem resultados. Só podes partilhar com quem já conversas, nos teus grupos e comunidades.' : 'Ainda não tens conversas.') | t }}</p> }
          @for (x of targets; track x.kind + x.id) {
            <button type="button" role="option" class="ss__item" [class.is-on]="isSelected(x)" [attr.aria-selected]="isSelected(x)" (click)="toggle(x)">
              <span class="ss__avatar" [class.ss__avatar--group]="x.kind !== 'direct'">
                @if (x.photoUrl) { <img [src]="x.photoUrl" alt="" loading="lazy"> } @else { {{ initial(x.title) }} }
              </span>
              <span class="ss__names"><strong>{{ x.title }}</strong><small>{{ x.kind === 'direct' ? x.subtitle : (kindLabel(x) | t) }}</small></span>
              <span class="ss__check" aria-hidden="true">{{ isSelected(x) ? '✓' : '' }}</span>
            </button>
          }
        </div>
        <textarea class="ss__note" [(ngModel)]="note" maxlength="300" rows="2" [placeholder]="'Escreve uma mensagem (opcional)' | t" [attr.aria-label]="'Mensagem' | t"></textarea>
        @if (error) { <p class="ss__error" role="alert">{{ error }}</p> }
        <button type="button" class="ss__send" [disabled]="!selected.length || sending" (click)="send()">
          {{ sending ? ('A enviar…' | t) : selected.length > 1 ? ('Enviar a {{n}}' | t:{ n: selected.length }) : ('Enviar' | t) }}
        </button>
        <div class="ss__out">
          <button type="button" class="ss__outbtn" (click)="copy()">🔗 {{ (copied ? 'Link copiado ✓' : 'Copiar link') | t }}</button>
          <a class="ss__outbtn" [href]="whatsappUrl" target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>
        </div>
      }
    </section>
  `,
  styles: [`
    :host{position:fixed;inset:0;z-index:1200;display:grid;place-items:center}
    .ss__backdrop{position:absolute;inset:0;background:rgba(0,0,0,.55)}
    .ss{position:relative;width:min(440px,calc(100vw - 24px));max-height:min(640px,calc(100vh - 32px));display:flex;flex-direction:column;gap:10px;
      padding:16px;border-radius:20px;background:#0b2a36;border:1px solid rgba(90,206,189,.3);color:#eafffa;box-shadow:0 20px 60px rgba(0,0,0,.5)}
    @media (max-width:600px){:host{place-items:end center}.ss{width:100vw;border-radius:20px 20px 0 0;max-height:85vh}}
    .ss__head{display:flex;align-items:center;justify-content:space-between}
    .ss__head strong{font-size:1.1rem}
    .ss__close{width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:inherit;font-size:1rem;cursor:pointer}
    .ss__close:hover{background:#ffffff14}
    .ss__search,.ss__note{width:100%;box-sizing:border-box;padding:.6rem .8rem;border-radius:12px;border:1px solid rgba(96,176,182,.45);background:#11303f;color:#f4fffe;font:inherit}
    .ss__search{min-height:44px}.ss__note{resize:none}
    .ss__chips{display:flex;flex-wrap:wrap;gap:6px}
    .ss__chip{padding:4px 10px;border-radius:999px;border:0;background:rgba(122,229,197,.18);color:#7ae5c5;font-weight:700;font-size:.82rem;cursor:pointer}
    .ss__list{flex:1;min-height:120px;overflow-y:auto;display:grid;align-content:start;gap:2px}
    .ss__item{display:flex;align-items:center;gap:10px;padding:8px;border:0;border-radius:12px;background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}
    .ss__item:hover{background:#ffffff0d}.ss__item.is-on{background:rgba(122,229,197,.12)}
    .ss__avatar{width:42px;height:42px;flex:0 0 auto;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#163f4d;color:#bff7e9;font-weight:800}
    .ss__avatar--group{border-radius:12px}
    .ss__avatar img{width:100%;height:100%;object-fit:cover}
    .ss__names{flex:1;display:grid;min-width:0}
    .ss__names strong,.ss__names small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ss__names small{color:#8fb2ba}
    .ss__check{width:24px;height:24px;border-radius:50%;border:2px solid rgba(122,229,197,.5);display:grid;place-items:center;font-weight:900;color:#04211b}
    .ss__item.is-on .ss__check{background:#3ddbbd;border-color:#3ddbbd}
    .ss__send{min-height:46px;border-radius:23px;border:0;background:#3ddbbd;color:#04211b;font-weight:900;font-size:1rem;cursor:pointer}
    .ss__send:disabled{opacity:.45;cursor:not-allowed}
    .ss__out{display:flex;gap:8px}
    .ss__outbtn{flex:1;min-height:40px;display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:12px;border:1px solid rgba(96,176,182,.4);
      background:transparent;color:#dff7f1;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
    .ss__muted{color:#8fb2ba;font-size:.88rem;margin:8px 4px}
    .ss__error{color:#fca5a5;margin:0}
    .ss__done{display:grid;justify-items:center;gap:10px;padding:24px 8px;text-align:center}
    .ss__tick{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:#3ddbbd;color:#04211b;font-size:1.6rem;font-weight:900}
    .ss__done small{color:#ffd2a8}
  `]
})
export class ShareSheetComponent implements OnInit, OnDestroy {
  /** Message that goes to each conversation (the note, if any, is added before it). */
  @Input({ required: true }) message = '';
  /** Link used by «Copiar link» and WhatsApp. */
  @Input({ required: true }) link = '';
  @Output() closed = new EventEmitter<void>();
  private readonly api = inject(ShareService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly query$ = new Subject<string>();
  private sub?: Subscription;
  query = '';
  targets: ShareTarget[] = [];
  selected: ShareTarget[] = [];
  note = '';
  loading = true;
  sending = false;
  error = '';
  done = false;
  doneText = '';
  failed: string[] = [];
  copied = false;

  get whatsappUrl(): string { return 'https://wa.me/?text=' + encodeURIComponent(this.link); }

  @HostListener('document:keydown.escape') onEscape(): void { this.closed.emit(); }

  ngOnInit(): void {
    this.sub = this.query$.pipe(debounceTime(250), distinctUntilChanged(), switchMap(q => {
      this.loading = true; this.cdr.markForCheck();
      return this.api.targets(q).pipe(catchError(() => of([] as ShareTarget[])), finalize(() => { this.loading = false; this.cdr.markForCheck(); }));
    })).subscribe(list => { this.targets = list; this.cdr.markForCheck(); });
    this.query$.next('');
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  search(q: string): void { this.query = q; this.query$.next(q.trim()); }
  isSelected(x: ShareTarget): boolean { return this.selected.some(s => s.kind === x.kind && s.id === x.id); }

  toggle(x: ShareTarget): void {
    this.error = '';
    if (this.isSelected(x)) { this.selected = this.selected.filter(s => !(s.kind === x.kind && s.id === x.id)); return; }
    if (this.selected.length >= 15) { this.error = t('Podes enviar a até 15 conversas de cada vez.'); return; }
    this.selected = [...this.selected, x];
  }

  send(): void {
    if (!this.selected.length || this.sending) return;
    const note = this.note.trim();
    const text = (note ? note + '\n\n' : '') + this.message;
    this.sending = true; this.error = '';
    this.api.send(text, this.selected).pipe(finalize(() => { this.sending = false; this.cdr.markForCheck(); })).subscribe({
      next: results => {
        const ok = results.filter(r => r.sent).length;
        this.failed = results.filter(r => !r.sent).map(r => this.selected.find(s => s.kind === r.kind && s.id === r.id)?.title || r.id);
        if (!ok) { this.error = t('Não foi possível enviar.'); return; }
        this.doneText = ok === 1 ? t('Enviado ✓') : t('Enviado para {{n}} conversas ✓', { n: ok });
        this.done = true;
      },
      error: e => { this.error = e?.error?.message || t('Não foi possível enviar.'); }
    });
  }

  copy(): void {
    const done = () => { this.copied = true; this.cdr.markForCheck(); setTimeout(() => { this.copied = false; this.cdr.markForCheck(); }, 2500); };
    try { void navigator.clipboard.writeText(this.link).then(done, () => {}); } catch { /* no clipboard */ }
  }

  kindLabel(x: ShareTarget): string { return x.kind === 'community' ? 'Comunidade' : x.subtitle || 'Grupo'; }
  initial(name: string): string { return (name || '?').trim().charAt(0).toUpperCase(); }
}
