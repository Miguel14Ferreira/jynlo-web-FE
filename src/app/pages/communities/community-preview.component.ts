import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SportNamePipe } from '../../i18n/sport-name.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';

export interface CommunityPreviewPerson {
  username: string; fullName: string | null; nickname: string | null; profilePicUrl: string | null;
  friend: boolean; role: string | null;
}
export interface CommunityPreviewGame { id: number; gameDate: string | null; sport: string | null; players: string | null; confirmed: number; }
export interface CommunityPreview {
  publicCommunity: boolean; memberCount: number; createdAt: string | null; city: string | null;
  gamesLast30Days: number; friendCount: number; members: CommunityPreviewPerson[];
  admins: CommunityPreviewPerson[]; upcoming: CommunityPreviewGame[];
}

/** "O João e mais 23 jogam aqui" — friends first, like Instagram's "Seguido por". */
export function previewFriendsLine(p: CommunityPreview): string | null {
  const friends = p.members.filter(m => m.friend);
  if (!friends.length) return null;
  const first = friends[0].nickname || friends[0].fullName || friends[0].username;
  const others = Math.max(0, p.memberCount - 1);
  if (p.friendCount > 1) return t('{{a}} e mais {{n}} contactos estão aqui', { a: first, n: p.friendCount - 1 });
  return others > 0 ? t('{{a}} e mais {{n}} jogam aqui', { a: first, n: others }) : t('{{a}} joga aqui', { a: first });
}

/** "Há 3 meses", "Há 2 anos", "Criada este mês". */
export function previewAge(createdAt: string | null, now = Date.now()): string | null {
  if (!createdAt) return null;
  const ms = now - new Date(createdAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const months = Math.floor(ms / (30.44 * 24 * 3600 * 1000));
  if (months < 1) return t('Criada este mês');
  if (months < 12) return months === 1 ? t('Existe há 1 mês') : t('Existe há {{n}} meses', { n: months });
  const years = Math.floor(months / 12);
  return years === 1 ? t('Existe há 1 ano') : t('Existe há {{n}} anos', { n: years });
}

/** What someone who is not a member sees, under the community header. */
@Component({
  selector: 'app-community-preview',
  standalone: true,
  imports: [RouterLink, TranslatePipe, SportNamePipe, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (preview; as p) {
      @if (p.publicCommunity) {
        <section class="cp" [attr.aria-label]="'Sobre esta comunidade' | t">
          <ul class="cp__facts">
            <li><strong>{{ p.memberCount }}</strong> {{ (p.memberCount === 1 ? 'membro' : 'membros') | t }}</li>
            @if (p.city) { <li>{{ p.city }}</li> }
            <li><strong>{{ p.gamesLast30Days }}</strong> {{ (p.gamesLast30Days === 1 ? 'jogo nos últimos 30 dias' : 'jogos nos últimos 30 dias') | t }}</li>
            @if (age(p); as a) { <li>{{ a }}</li> }
          </ul>

          @if (p.members.length) {
            <div class="cp__block">
              <h3>{{ 'Membros' | t }}</h3>
              <div class="cp__faces">
                @for (m of p.members; track m.username) {
                  <a class="cp__face" [class.cp__face--friend]="m.friend" [routerLink]="['/menu/profiles', m.username]"
                     [title]="'@' + m.username">
                    @if (m.profilePicUrl) { <img [src]="m.profilePicUrl" alt="" loading="lazy"> }
                    @else { <span aria-hidden="true">{{ m.username.charAt(0).toUpperCase() }}</span> }
                    <span class="cp__sr">{{ '@' + m.username }}</span>
                  </a>
                }
                @if (p.memberCount > p.members.length) {
                  <span class="cp__more">+{{ p.memberCount - p.members.length }}</span>
                }
              </div>
              @if (friendsLine(p); as line) { <p class="cp__friends">{{ line }}</p> }
            </div>
          }

          <div class="cp__block">
            <h3>{{ 'Próximos jogos' | t }}</h3>
            @if (p.upcoming.length) {
              <ul class="cp__games">
                @for (g of p.upcoming; track g.id) {
                  <li>
                    <strong>{{ g.gameDate | date:'EEE, d MMM · HH:mm' }}</strong>
                    @if (g.sport) { <span>{{ g.sport | sportName }}</span> }
                    @if (spots(g); as s) { <small>{{ s }}</small> }
                  </li>
                }
              </ul>
              <p class="cp__hint">{{ 'O local e o chat ficam disponíveis quando entrares.' | t }}</p>
            } @else {
              <p class="cp__hint">{{ 'Não há jogos marcados de momento.' | t }}</p>
            }
          </div>

          @if (p.admins.length) {
            <div class="cp__block">
              <h3>{{ 'Quem gere' | t }}</h3>
              <div class="cp__admins">
                @for (a of p.admins; track a.username) {
                  <a [routerLink]="['/menu/profiles', a.username]">
                    <span class="cp__mini" aria-hidden="true">
                      @if (a.profilePicUrl) { <img [src]="a.profilePicUrl" alt="" loading="lazy"> }
                      @else { {{ a.username.charAt(0).toUpperCase() }} }
                    </span>
                    <span><strong>{{ a.nickname || a.fullName || a.username }}</strong>
                      <small>{{ (a.role === 'OWNER' ? 'Criador' : 'Administrador') | t }}</small></span>
                  </a>
                }
              </div>
            </div>
          }
        </section>
      } @else {
        <section class="cp cp--private" [attr.aria-label]="'Esta comunidade é privada' | t">
          <div class="cp__lock">
            <span class="cp__lock-icon" aria-hidden="true">🔒</span>
            <div>
              <strong>{{ 'Esta comunidade é privada' | t }}</strong>
              <p>{{ 'Os jogos, os membros e o chat só ficam visíveis depois de um administrador aceitar o teu pedido.' | t }}</p>
            </div>
          </div>
          <ul class="cp__facts">
            <li><strong>{{ p.memberCount }}</strong> {{ (p.memberCount === 1 ? 'membro' : 'membros') | t }}</li>
            @if (age(p); as a) { <li>{{ a }}</li> }
          </ul>
        </section>
      }
    }
  `,
  styles: [`
    .cp { display:grid; gap:1rem; margin-top:1.1rem; padding-top:1.1rem; border-top:1px solid rgba(98,230,196,.16); }
    .cp__facts { list-style:none; margin:0; padding:0; display:flex; flex-wrap:wrap; gap:.45rem; }
    .cp__facts li { padding:.35rem .75rem; border-radius:999px; background:rgba(98,230,196,.08); border:1px solid rgba(98,230,196,.2); color:#cfe7ea; font-size:.88rem; }
    .cp__facts strong { color:#f2fffc; }
    .cp__block { display:grid; gap:.5rem; }
    .cp__block h3 { margin:0; font-size:.8rem; letter-spacing:.12em; text-transform:uppercase; color:#7ae5c5; }
    .cp__faces { display:flex; flex-wrap:wrap; align-items:center; }
    .cp__face { position:relative; width:40px; height:40px; margin-right:-8px; border-radius:50%; overflow:hidden; display:grid; place-items:center;
      background:#0d4a55; color:#9ff5dc; font-weight:900; border:2px solid #062537; text-decoration:none; }
    .cp__face--friend { border-color:#2ee6c5; }
    .cp__face img { width:100%; height:100%; object-fit:cover; }
    .cp__face:hover, .cp__face:focus-visible { z-index:1; transform:translateY(-2px); }
    .cp__more { margin-left:16px; color:#cfe7ea; font-weight:800; font-size:.9rem; }
    .cp__sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); }
    .cp__friends, .cp__hint { margin:0; color:#a9c9ce; font-size:.88rem; }
    .cp__games { list-style:none; margin:0; padding:0; display:grid; gap:.4rem; }
    .cp__games li { display:flex; flex-wrap:wrap; align-items:baseline; gap:.3rem .8rem; padding:.6rem .8rem; border-radius:12px; background:rgba(2,29,39,.5); border:1px solid rgba(98,230,196,.14); }
    .cp__games strong { color:#f2fffc; text-transform:capitalize; }
    .cp__games span { color:#cfe7ea; }
    .cp__games small { margin-left:auto; color:#7ae5c5; font-weight:800; }
    .cp__admins { display:flex; flex-wrap:wrap; gap:.5rem; }
    .cp__admins a { display:flex; align-items:center; gap:.55rem; padding:.4rem .75rem .4rem .4rem; border-radius:999px; background:rgba(98,230,196,.08);
      color:#eafff9; text-decoration:none; min-height:44px; box-sizing:border-box; }
    .cp__admins a > span:last-child { display:grid; line-height:1.15; }
    .cp__admins small { color:#a9c9ce; font-size:.76rem; }
    .cp__mini { width:32px; height:32px; border-radius:50%; overflow:hidden; display:grid; place-items:center; background:#0d4a55; color:#9ff5dc; font-weight:900; }
    .cp__mini img { width:100%; height:100%; object-fit:cover; }
    .cp__lock { display:flex; gap:.8rem; align-items:flex-start; padding:.9rem 1rem; border-radius:14px;
      background:rgba(2,29,39,.55); border:1px solid rgba(98,230,196,.2); }
    .cp__lock-icon { font-size:1.4rem; line-height:1; }
    .cp__lock strong { color:#f2fffc; }
    .cp__lock p { margin:.25rem 0 0; color:#a9c9ce; font-size:.9rem; line-height:1.45; }
  `]
})
export class CommunityPreviewComponent implements OnChanges {
  @Input({ required: true }) communityId!: number;
  preview: CommunityPreview | null = null;
  loading = false;

  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  ngOnChanges(): void {
    if (!this.communityId) return;
    const id = this.communityId;
    this.preview = null;
    this.loading = true;
    this.http.get<CommunityPreview>(environment.apiUrl + '/api/communities/' + id + '/preview')
      .pipe(finalize(() => { this.loading = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: p => { if (id === this.communityId) this.preview = p; },
        // Without the preview the header and the join button still work.
        error: () => { this.preview = null; }
      });
  }

  friendsLine(p: CommunityPreview): string | null { return previewFriendsLine(p); }
  age(p: CommunityPreview): string | null { return previewAge(p.createdAt); }

  spots(g: CommunityPreviewGame): string | null {
    const max = parseInt(String(g.players ?? '').replace(/\D+/g, ''), 10);
    if (!Number.isFinite(max) || max <= 0) return g.confirmed ? t('{{n}} inscritos', { n: g.confirmed }) : null;
    const free = Math.max(0, max - g.confirmed);
    return free === 0 ? t('Completo') : free === 1 ? t('1 vaga') : t('{{n}} vagas', { n: free });
  }
}
