import { EmojiQuickComponent } from '../emoji-quick/emoji-quick.component';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';
import { MessageRequestsService } from '../../services/message-requests.service';
import { MessageComposeService } from '../../services/message-compose.service';
import { playerAvatarInitials } from '../player-avatar';
import { CommunityService } from '../../services/community.service';
import { CommunityProfile } from '../../pages/model/community-profile';

/** New conversation with someone who is not a friend: the first message goes as a request. */
@Component({
  selector: 'app-request-compose-pane',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, EmojiQuickComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rcp">
      <header class="rcp__head">
        <button type="button" class="rcp__back" (click)="closed.emit()" [attr.aria-label]="'Voltar às conversas' | t">←</button>
        <a class="rcp__who" [routerLink]="['/menu/profiles', username]">
          <span class="rcp__avatar">@if (photoUrl) { <img [src]="photoUrl" alt=""> } @else { {{ initial }} }</span>
          <span class="rcp__names"><strong>{{ displayName || username }}</strong>@if (displayName) { <small>&#64;{{ username }}</small> }</span>
        </a>
      </header>
      <div class="rcp__body">
        <div class="rcp__intro">
          <span class="rcp__avatar rcp__avatar--big">@if (photoUrl) { <img [src]="photoUrl" alt=""> } @else { {{ initial }} }</span>
          <strong>{{ displayName || username }}</strong>
          @if (displayName) { <small class="rcp__handle">&#64;{{ username }}</small> }
          @if (!sentText && !note) { <p>{{ 'Ainda não se seguem um ao outro: a tua primeira mensagem chega como pedido de mensagem.' | t }}</p> }
        </div>
        @if (sentText) {
          <div class="rcp__bubble">{{ sentText }}</div>
          <p class="rcp__status">{{ 'Pedido enviado. Quando for aceite, a conversa aparece em Mensagens.' | t }}</p>
        }
        @if (note) { <p class="rcp__status rcp__status--warn" role="status">{{ note }}</p> }
      </div>
      @if (!sentText && !note) {
        <form class="rcp__composer" (ngSubmit)="send()">
          <app-emoji-quick (picked)="text = (text + $event).slice(0, 1000)"></app-emoji-quick>
          <div class="rcp__anchor">
            <textarea name="text" [(ngModel)]="text" maxlength="1000" rows="1" [placeholder]="'Escreve uma mensagem…' | t" [attr.aria-label]="'Mensagem' | t"
              (ngModelChange)="onInput()" (keydown.escape)="closeMentions($event)"
              (keydown.enter)="$event.preventDefault(); send()"></textarea>
            @if (mentionOpen) {
              <div class="rcp__picker" role="listbox" [attr.aria-label]="'Sugestões de pessoas' | t">
                <div class="rcp__picker-head"><span aria-hidden="true">@</span> {{ 'Identificar pessoa' | t }}</div>
                @if (mentionLoading) { <span class="rcp__picker-note">{{ 'A procurar pessoas…' | t }}</span> }
                @for (person of mentionMatches; track person.username) {
                  <button type="button" role="option" class="rcp__choice" (mousedown)="$event.preventDefault()"
                    [attr.aria-label]="'Mencionar @' + person.username" (click)="selectMention(person.username)">
                    <span class="rcp__avatar rcp__avatar--sm" aria-hidden="true">@if (person.profilePicUrl) { <img [src]="person.profilePicUrl" alt="" loading="lazy"> } @else { {{ person.username.slice(0, 1).toUpperCase() }} }</span>
                    <span class="rcp__names"><strong>{{ person.fullName || person.nickname || person.username }}</strong><small>&#64;{{ person.username }}</small></span>
                  </button>
                }
                @if (!mentionLoading && !mentionMatches.length) { <span class="rcp__picker-note">{{ 'Escreve um nome ou username para encontrar pessoas.' | t }}</span> }
              </div>
            }
          </div>
          <button type="submit" class="rcp__send" [disabled]="busy || !text.trim()" [attr.aria-label]="'Enviar' | t">➤</button>
        </form>
      }
    </div>
  `,
  styles: [`
    :host{display:flex;flex:1;min-height:0;height:100%}
    .rcp{display:flex;flex-direction:column;flex:1;min-height:0;color:#eafffa}
    .rcp__head{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid #ffffff14}
    .rcp__back{width:32px;height:32px;border-radius:50%;border:0;background:transparent;color:#cfeee8;font-size:1.1rem;cursor:pointer}
    .rcp__back:hover{background:#ffffff14}
    .rcp__who{display:flex;align-items:center;gap:10px;color:#eafffa;text-decoration:none}
    .rcp__avatar{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:#163f4d;color:#bff7e9;font-weight:800}
    .rcp__avatar--big{width:72px;height:72px;font-size:1.6rem}
    .rcp__avatar{overflow:hidden;flex:0 0 auto}
    .rcp__avatar img{width:100%;height:100%;object-fit:cover}
    .rcp__avatar--sm{width:30px;height:30px;font-size:.8rem}
    .rcp__names{display:grid;line-height:1.15;text-align:left}
    .rcp__names small,.rcp__handle{color:#8fb2ba;font-size:.78rem}
    .rcp__anchor{position:relative;flex:1;display:flex}
    .rcp__anchor textarea{flex:1}
    .rcp__picker{position:absolute;left:0;right:0;bottom:calc(100% + 6px);display:grid;gap:2px;padding:6px;border-radius:14px;background:#0d2a36;border:1px solid #2f5d68;box-shadow:0 10px 30px #0008;z-index:5}
    .rcp__picker-head{font-size:.75rem;font-weight:800;color:#7ae5c5;padding:4px 6px}
    .rcp__picker-note{font-size:.78rem;color:#8fb2ba;padding:6px}
    .rcp__choice{display:flex;align-items:center;gap:8px;padding:6px;border:0;border-radius:10px;background:transparent;color:#eafffa;cursor:pointer;font:inherit}
    .rcp__choice:hover,.rcp__choice:focus-visible{background:#ffffff12}
    .rcp__body{flex:1;min-height:0;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px}
    .rcp__intro{display:grid;justify-items:center;gap:6px;text-align:center;margin:auto 0 8px}
    .rcp__intro p{margin:0;max-width:280px;color:#9fd9cb;font-size:.82rem}
    .rcp__bubble{align-self:flex-end;max-width:80%;padding:9px 13px;border-radius:18px 18px 4px 18px;background:#0e5458;white-space:pre-wrap;word-break:break-word}
    .rcp__status{margin:0;align-self:flex-end;font-size:.74rem;color:#8fb2ba}
    .rcp__status--warn{align-self:center;color:#ffd2a8;text-align:center}
    .rcp__composer{display:flex;gap:8px;align-items:flex-end;padding:10px 12px;border-top:1px solid #ffffff14}
    .rcp__composer textarea{flex:1;min-height:40px;max-height:120px;border-radius:20px;border:1px solid #3c6874;background:#11303f;color:#f4fffe;padding:9px 14px;font:inherit;resize:none}
    .rcp__send{width:40px;height:40px;border-radius:50%;border:0;background:#38e0c0;color:#062b2e;cursor:pointer}
    .rcp__send:disabled{opacity:.45;cursor:not-allowed}
  `]
})
export class RequestComposePaneComponent implements OnChanges {
  @Input({ required: true }) username = '';
  @Output() closed = new EventEmitter<void>();
  private readonly api = inject(MessageRequestsService);
  private readonly compose = inject(MessageComposeService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly people = inject(CommunityService, { optional: true });
  text = ''; sentText = ''; note = ''; busy = false;
  displayName: string | null = null;
  photoUrl: string | null = null;
  mentionMatches: CommunityProfile[] = [];
  mentionOpen = false;
  mentionLoading = false;
  private mentionVersion = 0;
  private mentionTimer: ReturnType<typeof setTimeout> | null = null;

  /** Writing "@na" suggests people, as in the other chats. */
  onInput(): void {
    if (this.mentionTimer) clearTimeout(this.mentionTimer);
    const match = /(?:^|\s)@([\p{L}\p{N}_.-]{0,32})$/u.exec(this.text);
    const term = match?.[1] || '';
    const version = ++this.mentionVersion;
    this.mentionOpen = !!match && !!this.people;
    this.mentionMatches = [];
    this.mentionLoading = this.mentionOpen;
    if (!this.mentionOpen || !this.people) return;
    const people = this.people;
    this.mentionTimer = setTimeout(() => {
      (term ? people.searchProfiles(term) : people.findProfiles({})).subscribe({
        next: list => {
          if (version !== this.mentionVersion) return;
          const q = term.toLowerCase();
          this.mentionMatches = (list || []).filter(p => p.username && (!q || [p.username, p.fullName, p.nickname].some(v => v?.toLowerCase().includes(q)))).slice(0, 5);
          this.mentionLoading = false;
          this.cdr.markForCheck();
        },
        error: () => { if (version === this.mentionVersion) { this.mentionMatches = []; this.mentionLoading = false; this.cdr.markForCheck(); } }
      });
    }, 250);
  }

  selectMention(username: string): void {
    if (!this.mentionMatches.some(p => p.username === username)) return;
    this.text = this.text.replace(/@([\p{L}\p{N}_.-]{0,32})$/u, '@' + username) + ' ';
    this.closeMentions();
  }

  closeMentions(event?: Event): void {
    if (event && this.mentionOpen) event.preventDefault();
    this.mentionVersion++;
    if (this.mentionTimer) clearTimeout(this.mentionTimer);
    this.mentionMatches = []; this.mentionLoading = false; this.mentionOpen = false;
  }
  get initial(): string { return playerAvatarInitials(this.displayName || this.username).charAt(0); }

  ngOnChanges(): void {
    this.text = ''; this.sentText = ''; this.note = ''; this.displayName = null; this.photoUrl = null;
    this.closeMentions();
    if (!this.username) return;
    this.api.availability(this.username).subscribe({
      next: a => {
        this.displayName = a.displayName?.trim() || null;
        this.photoUrl = a.photoUrl || null;
        // Already sent: show what was sent, like a waiting conversation (no second message).
        if (a.mode === 'PENDING') this.api.sent().subscribe({ next: list => {
          const mine = (list || []).find(r => r.username.toLowerCase() === this.username.toLowerCase());
          if (mine) this.sentText = mine.text;
          else this.note = t('Já enviaste um pedido. Quando for aceite, a conversa aparece em Mensagens.');
          this.cdr.markForCheck();
        }, error: () => { this.note = t('Já enviaste um pedido. Quando for aceite, a conversa aparece em Mensagens.'); this.cdr.markForCheck(); } });
        else if (a.mode === 'RECEIVED') this.note = t('Esta pessoa já te enviou um pedido de mensagem: aceita-o em Pedidos de mensagem.');
        else if (a.mode === 'NOT_ALLOWED') this.note = t('Não é possível enviar mensagens a esta pessoa.');
        this.cdr.markForCheck();
      },
      error: () => {}
    });
  }
  send(): void {
    const body = this.text.trim();
    if (this.mentionOpen && this.mentionMatches.length) { this.selectMention(this.mentionMatches[0].username); return; }
    if (!body || this.busy || this.note) return;
    this.busy = true;
    this.api.send(this.username, body).pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: () => { this.sentText = body; this.text = ''; this.compose.changed$.next(); },
        error: (e: { status?: number }) => {
          this.note = e?.status === 429 ? t('Chegaste ao limite de pedidos de mensagem por hoje.') : t('Não foi possível enviar o pedido.');
        }
      });
  }
}
