import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, timeout } from 'rxjs';
import { appTranslate } from '../../i18n/i18n.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { PlayerNameChange, PlayerNameSettings, PlayerNamesService, TableName } from '../../services/player-names.service';

/**
 * "O teu nome na classificação": a linked player changes their own table name (if the admins allow it)
 * or unlinks it. Owner/Admin: the on/off option, correcting any name, and the list of changes.
 */
@Component({
  selector: 'app-community-player-names',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, TranslatePipe],
  template: `
    @if (settings) {
      @if (!settings.mine.length) {
        <form class="cpn" (ngSubmit)="saveMine()" aria-live="polite">
          <strong>{{ 'O meu nome nesta comunidade' | t }}</strong>
          <small class="cpn__muted">{{ 'É o nome que aparece aos outros nos jogos, nas equipas e na classificação desta comunidade, em vez do teu @.' | t }}</small>
          <div class="cpn__edit">
            <input name="mine" [(ngModel)]="mineDraft" maxlength="40" required [placeholder]="'Ex.: Miguel F' | t"
              [attr.aria-label]="'O meu nome nesta comunidade' | t">
            <button type="submit" class="jynlo-action jynlo-action--primary jynlo-action--compact" [disabled]="busy || !mineDraft.trim()">{{ 'Guardar' | t }}</button>
          </div>
        </form>
      }
      @if (settings.mine.length) {
        <div class="cpn" aria-live="polite">
          <strong>{{ 'O teu nome na classificação' | t }}</strong>
          @for (item of settings.mine; track item.playerId) {
            <div class="cpn__row">
              @if (editId === item.playerId) {
                <form class="cpn__edit" (ngSubmit)="save(item)">
                  <input name="name" [(ngModel)]="draft" maxlength="40" required [attr.aria-label]="'Novo nome na tabela' | t">
                  <button type="submit" class="jynlo-action jynlo-action--primary jynlo-action--compact" [disabled]="busy || !draft.trim()">{{ 'Guardar' | t }}</button>
                  <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="editId = null">{{ 'Cancelar' | t }}</button>
                </form>
              } @else if (unlinkId === item.linkId && item.linkId) {
                <span class="cpn__name"><b>{{ item.name }}</b>
                  <small>{{ 'Os resultados continuam na classificação. Só deixam de estar ligados à tua conta.' | t }}</small></span>
                <span class="cpn__actions">
                  <button type="button" class="jynlo-action jynlo-action--danger jynlo-action--compact" [disabled]="busy" (click)="unlink(item)">{{ 'Desassociar' | t }}</button>
                  <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="unlinkId = null">{{ 'Cancelar' | t }}</button>
                </span>
              } @else {
                <span class="cpn__name"><b>{{ item.name }}</b><small>{{ 'Ligado à tua conta' | t }}</small></span>
                <span class="cpn__actions">
                  @if (item.canRename) {
                    <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="startEdit(item)">{{ 'Mudar nome' | t }}</button>
                  }
                  @if (item.linkId) {
                    <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="unlinkId = item.linkId">{{ 'Não sou eu · desassociar' | t }}</button>
                  }
                </span>
              }
            </div>
          }
          @if (!settings.playersCanRename && !settings.canManage) {
            <small class="cpn__muted">{{ 'Nesta comunidade só os administradores mudam os nomes da tabela.' | t }}</small>
          }
        </div>
      }
      @if (settings.canManage) {
        <details class="cpn cpn--admin" (toggle)="onAdminToggle($event)">
          <summary><strong>{{ 'Nomes na tabela' | t }}</strong>
            <small>{{ 'Corrige nomes e decide se os jogadores podem mudar o seu.' | t }}</small></summary>
          <label class="cpn__switch">
            <input type="checkbox" [checked]="settings.playersCanRename" [disabled]="busy" (change)="toggleSetting()">
            <span>{{ 'Jogadores associados podem mudar o próprio nome na tabela' | t }}</span>
          </label>
          @if (all) {
            <input class="cpn__filter" type="search" [(ngModel)]="filter" [placeholder]="'Procurar nome' | t" [attr.aria-label]="'Procurar nome' | t">
            <div class="cpn__list">
              @for (item of filtered(); track item.playerId) {
                <div class="cpn__row">
                  @if (editId === item.playerId) {
                    <form class="cpn__edit" (ngSubmit)="save(item)">
                      <input name="name" [(ngModel)]="draft" maxlength="40" required [attr.aria-label]="'Novo nome na tabela' | t">
                      <button type="submit" class="jynlo-action jynlo-action--primary jynlo-action--compact" [disabled]="busy || !draft.trim()">{{ 'Guardar' | t }}</button>
                      <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="editId = null">{{ 'Cancelar' | t }}</button>
                    </form>
                  } @else {
                    <span class="cpn__name"><b>{{ item.name }}</b></span>
                    <button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="startEdit(item)">{{ 'Mudar nome' | t }}</button>
                  }
                </div>
              }
            </div>
          }
          @if (changes?.length) {
            <strong class="cpn__sub">{{ 'Últimas alterações' | t }}</strong>
            <ul class="cpn__changes">
              @for (c of changes; track c.id) {
                <li>{{ c.oldName }} → <b>{{ c.newName }}</b> · {{ '@' + c.changedBy }}{{ c.byAdmin ? (' (' + ('admin' | t) + ')') : '' }} · {{ c.changedAt | date:'dd/MM HH:mm' }}</li>
              }
            </ul>
          }
        </details>
      }
      @if (message) { <small class="cpn__ok" role="status">{{ message }}</small> }
      @if (error) { <small class="cpn__error" role="alert">{{ error }}</small> }
    }`,
  styles: [`.cpn{display:grid;gap:8px;margin:10px 0;padding:12px 14px;border-radius:14px;border:1px solid rgba(63,216,180,.28);background:rgba(63,216,180,.05)}
    .cpn--admin summary{display:grid;gap:2px;cursor:pointer;list-style:none}.cpn--admin summary::-webkit-details-marker{display:none}
    .cpn--admin summary small,.cpn__muted{opacity:.8}
    .cpn__row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid rgba(63,216,180,.12)}
    .cpn__name{display:grid;gap:2px;min-width:10rem;flex:1}.cpn__name small{opacity:.75}
    .cpn__actions{display:flex;flex-wrap:wrap;gap:6px}
    .cpn__edit{display:flex;flex-wrap:wrap;gap:6px;width:100%}.cpn__edit input{flex:1 1 12rem;min-width:0;min-height:40px;padding:8px 12px;border-radius:10px}
    .cpn__switch{display:flex;gap:10px;align-items:center;margin:8px 0;cursor:pointer}.cpn__switch input{width:20px;height:20px}
    .cpn__filter{width:100%;min-height:40px;padding:8px 12px;border-radius:10px;box-sizing:border-box}
    .cpn__list{max-height:22rem;overflow:auto}.cpn__sub{margin-top:8px}
    .cpn__changes{margin:0;padding-left:18px;display:grid;gap:4px;font-size:.875rem}
    .cpn__ok{color:#9df5e3}.cpn__error{color:#ffb4a8}`]
})
export class CommunityPlayerNamesComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) communityId!: number;
  /** Lets the page refresh the table after a name changes. */
  @Output() changed = new EventEmitter<void>();
  settings: PlayerNameSettings | null = null;
  all: TableName[] | null = null;
  changes: PlayerNameChange[] | null = null;
  editId: number | null = null;
  unlinkId: number | null = null;
  draft = '';
  mineDraft = '';
  filter = '';
  busy = false;
  message = '';
  error = '';
  private subs = new Subscription();
  private loadedId = 0;

  constructor(private readonly api: PlayerNamesService, private readonly cdr: ChangeDetectorRef) {}

  ngOnChanges(): void {
    if (!this.communityId || this.communityId === this.loadedId) return;
    this.loadedId = this.communityId;
    this.settings = null; this.all = null; this.changes = null;
    this.load();
  }

  ngOnDestroy(): void { this.subs.unsubscribe(); }

  private load(): void {
    const id = this.communityId;
    this.subs.add(this.api.settings(id).pipe(timeout(10000)).subscribe({
      next: s => { if (id === this.communityId) { this.settings = s; this.cdr.markForCheck(); } },
      error: () => { this.settings = null; this.cdr.markForCheck(); }
    }));
  }

  onAdminToggle(event: Event): void {
    if (!(event.target as HTMLDetailsElement).open || this.all) return;
    this.loadAdmin();
  }

  private loadAdmin(): void {
    const id = this.communityId;
    this.subs.add(this.api.all(id).pipe(timeout(10000)).subscribe({
      next: list => { this.all = list; this.cdr.markForCheck(); },
      error: () => { this.error = appTranslate('Não foi possível carregar os nomes.'); this.cdr.markForCheck(); }
    }));
    this.subs.add(this.api.changes(id).pipe(timeout(10000)).subscribe({
      next: list => { this.changes = list; this.cdr.markForCheck(); },
      error: () => {}
    }));
  }

  filtered(): TableName[] {
    const q = this.filter.trim().toLowerCase();
    return (this.all ?? []).filter(item => !q || item.name.toLowerCase().includes(q));
  }

  startEdit(item: TableName): void {
    this.editId = item.playerId; this.unlinkId = null; this.draft = item.name; this.message = ''; this.error = '';
  }

  save(item: TableName): void {
    const name = this.draft.trim();
    if (!name || this.busy) return;
    this.busy = true; this.error = ''; this.message = '';
    this.subs.add(this.api.rename(this.communityId, item.playerId, name).pipe(timeout(15000)).subscribe({
      next: saved => {
        this.busy = false; this.editId = null;
        for (const list of [this.settings?.mine ?? [], this.all ?? []]) {
          const found = list.find(entry => entry.playerId === item.playerId);
          if (found) found.name = saved.name;
        }
        this.message = appTranslate('Nome atualizado. Os pontos e o histórico ficam iguais.');
        if (this.settings?.canManage && this.all) this.loadAdminChanges();
        this.changed.emit();
        this.cdr.markForCheck();
      },
      error: (failure: unknown) => {
        this.busy = false;
        this.error = this.reason(failure, appTranslate('Não foi possível mudar o nome.'));
        this.cdr.markForCheck();
      }
    }));
  }

  saveMine(): void {
    const name = this.mineDraft.trim();
    if (!name || this.busy) return;
    this.busy = true; this.error = ''; this.message = '';
    this.subs.add(this.api.setMine(this.communityId, name).pipe(timeout(15000)).subscribe({
      next: saved => {
        this.busy = false; this.mineDraft = '';
        if (this.settings) this.settings = { ...this.settings, mine: [saved] };
        this.message = appTranslate('Pronto. É assim que apareces nesta comunidade.');
        this.changed.emit();
        this.cdr.markForCheck();
      },
      error: (failure: unknown) => {
        this.busy = false;
        this.error = this.reason(failure, appTranslate('Não foi possível guardar o nome.'));
        this.cdr.markForCheck();
      }
    }));
  }

  private loadAdminChanges(): void {
    this.subs.add(this.api.changes(this.communityId).pipe(timeout(10000)).subscribe({
      next: list => { this.changes = list; this.cdr.markForCheck(); }, error: () => {}
    }));
  }

  unlink(item: TableName): void {
    if (!item.linkId || this.busy) return;
    this.busy = true; this.error = '';
    this.subs.add(this.api.unlink(this.communityId, item.linkId).pipe(timeout(15000)).subscribe({
      next: () => {
        this.busy = false; this.unlinkId = null;
        if (this.settings) this.settings = { ...this.settings, mine: this.settings.mine.filter(m => m.playerId !== item.playerId) };
        this.message = appTranslate('Nome desassociado da tua conta.');
        this.changed.emit();
        this.cdr.markForCheck();
      },
      error: (failure: unknown) => {
        this.busy = false;
        this.error = this.reason(failure, appTranslate('Não foi possível desassociar.'));
        this.cdr.markForCheck();
      }
    }));
  }

  toggleSetting(): void {
    if (!this.settings || this.busy) return;
    this.busy = true; this.error = '';
    this.subs.add(this.api.update(this.communityId, !this.settings.playersCanRename).pipe(timeout(15000)).subscribe({
      next: s => { this.busy = false; this.settings = s; this.cdr.markForCheck(); },
      error: (failure: unknown) => {
        this.busy = false;
        this.error = this.reason(failure, appTranslate('Não foi possível guardar a opção.'));
        this.cdr.markForCheck();
      }
    }));
  }

  private reason(failure: unknown, fallback: string): string {
    if (failure instanceof HttpErrorResponse) {
      const message = (failure.error as { message?: string } | null)?.message;
      if (failure.status === 409) return appTranslate('Já existe um jogador com esse nome nesta tabela.');
      if (failure.status === 403 && message) return appTranslate(message);
      if (failure.status === 400 && message) return appTranslate(message);
    }
    return fallback;
  }
}
