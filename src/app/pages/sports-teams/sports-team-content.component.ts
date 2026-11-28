import { AutoGrowDirective } from '../../shared/auto-grow.directive';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, interval, fromEvent, merge, timeout, retry, timer, throwError } from 'rxjs';
import { SportsTeamsService, TeamContentEntry, TeamContentKind, TeamReactionState } from '../../services/sports-teams.service';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';
import { CommunityService } from '../../services/community.service';
import { CommunityProfile } from '../model/community-profile';
import { InboxApiService } from '../../services/inbox-api.service';
import { PollComposerComponent } from '../../shared/poll-composer/poll-composer.component';
import { InboxPollCardComponent } from '../messages-center/inbox-poll-card.component';
import { readPoll } from '../messages-center/poll-message';
import { ConversationMuteService, isConversationMuted } from '../../services/conversation-mute.service';
import { injectAppDialog } from '../../shared/app-dialog/app-dialog.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-sports-team-content',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, RouterLink, PollComposerComponent, InboxPollCardComponent, AutoGrowDirective],
  template: `
    <div class="team-content" [class.team-chat-mode]="kind === 'chat'" [class.team-feed-mode]="kind === 'feed'">
      <ng-container *ngIf="!accessRevoked; else accessRevokedState">
      <div class="team-content-heading">
        <div class="team-content-heading-icon" aria-hidden="true">{{kind === 'chat' ? '💬' : '📰'}}</div>
        <div class="team-heading-copy"><h3>{{kind === 'chat' ? ('Conversa do plantel' | t) : ('Publicações da equipa' | t)}}</h3>
          <p class="team-content-note">{{ 'Só os membros confirmados podem participar. Atualização automática.' | t }}</p></div>
        <button *ngIf="kind === 'chat'" class="team-search-toggle jc-icon jc-head" type="button" [disabled]="chatMuteBusy" (click)="toggleChatMute()"
          [attr.aria-label]="chatMuted ? ('Ativar avisos do chat da equipa' | t) : ('Silenciar o chat da equipa' | t)"
          [title]="chatMuted ? ('Ativar avisos do chat da equipa' | t) : ('Silenciar o chat da equipa' | t)">
          <span aria-hidden="true">{{chatMuted ? '🔕' : '🔔'}}</span>
        </button>
        <button class="team-search-toggle" [class.jc-icon]="kind === 'chat'" [class.jc-head]="kind === 'chat'" type="button" (click)="toggleSearchPanel()"
          [attr.aria-expanded]="searchOpen" [attr.aria-controls]="'team-search-panel-' + kind + '-' + teamId"
          [attr.aria-label]="searchOpen ? ('Fechar pesquisa' | t) : ('Pesquisar nesta {{v}}' | t:{v: (kind === 'chat' ? 'conversa' : 'equipa')})">
          <span aria-hidden="true">{{kind === 'chat' ? (searchOpen ? '✕' : '🔍') : '⌕'}}</span> <span *ngIf="kind !== 'chat'">{{searchOpen ? ('Fechar pesquisa' | t) : ('Pesquisar' | t)}}</span>
        </button>
      </div>
      <ng-container *ngIf="showFeedComposerAtTop()" [ngTemplateOutlet]="teamComposer"></ng-container>
      <p role="alert" class="team-content-error" *ngIf="error">{{error}}</p>
      <p role="status" class="team-content-note" *ngIf="syncError">{{syncError}}</p>
      <form *ngIf="searchOpen" [id]="'team-search-panel-' + kind + '-' + teamId"
        (ngSubmit)="search()" class="team-content-search">
        <label [for]="'team-search-' + kind + '-' + teamId">{{ (kind === 'chat' ? 'Pesquisar nesta conversa' : 'Pesquisar nesta equipa') | t }}</label>
        <div class="team-content-search-controls">
          <input [id]="'team-search-' + kind + '-' + teamId" name="search" [(ngModel)]="searchTerm" (ngModelChange)="onSearchTermChanged()"
            [placeholder]="'Escreve pelo menos 2 caracteres' | t" maxlength="80"
            [disabled]="searching" />
          <button type="submit" [disabled]="searching || searchTerm.trim().length < 2">{{ 'Pesquisar' | t }}</button>
          <button type="button" *ngIf="searchActive" (click)="clearSearch()">{{ (kind === 'chat' ? 'Voltar ao chat' : 'Voltar às publicações') | t }}</button>
        </div>
      </form>
      <p class="team-content-note" *ngIf="searchActive">{{searching ? ('A pesquisar…' | t) : ('Resultados encontrados: ' + searchResults.length)}}</p>
      <p *ngIf="loading" class="team-content-note" role="status">{{ kind==='chat' ? ('A carregar mensagens…' | t) : ('A carregar publicações…' | t) }}</p>
      <button *ngIf="!loading && !items.length && error && !accessRevoked"
        type="button" class="team-content-retry" (click)="read(false)">{{ 'Tentar novamente' | t }}</button>
      <p *ngIf="!loading && !searchActive && !items.length && !error" class="team-content-note">
        {{kind === 'chat' ? ('Ainda não existem mensagens nesta equipa.' | t) : ('Ainda não há publicações.' | t)}}
      </p>
      <div #historyPane class="team-content-history" [attr.aria-label]="kind === 'chat' ? ('Histórico de mensagens da equipa' | t) : ('Publicações da equipa' | t)" aria-live="polite" (scroll)="onHistoryScroll()">
        <div *ngIf="kind === 'feed' && !searchActive && (hasOlderPosts || olderLoading || olderError)" class="team-history-more">
          <button type="button" [disabled]="olderLoading || loading || sending" (click)="loadOlderPosts()">
            {{olderLoading ? ('A carregar publicações…' | t) : ('Ver publicações anteriores' | t)}}
          </button>
          <span *ngIf="olderError" role="status">{{olderError}}</span>
        </div>
        <article *ngFor="let item of visibleEntries(); trackBy: trackMessage" class="team-content-entry" [class.jc-bubble]="kind === 'chat'" [class.is-mine]="kind === 'chat' && item.canEdit" [class.team-feed-comment]="isFeedComment(item)" [class.team-own-message]="kind === 'chat' && item.canEdit" [class.team-removed-message]="item.deleted"
          [class.team-actions-expanded]="activeActionMessageId === item.id" [attr.data-team-message-id]="item.id" tabindex="-1">
          <div class="team-entry-header">
            <a class="team-entry-avatar team-avatar-link" [routerLink]="['/menu/profiles', item.username]" [attr.aria-label]="('Abrir perfil de @{{username}}' | t:{username: item.username})">
              <img *ngIf="authorAvatarSrc(item) && !brokenAuthorAvatars.has(item.id)"
                [src]="authorAvatarSrc(item)!" (error)="brokenAuthorAvatars.add(item.id)" loading="lazy" alt="" />
              <ng-container *ngIf="!authorAvatarSrc(item) || brokenAuthorAvatars.has(item.id)">{{(item.username || 'J').slice(0,1).toUpperCase()}}</ng-container>
            </a>
            <div class="team-entry-meta"><a class="team-author-link" [routerLink]="['/menu/profiles',item.username]" [attr.aria-label]="('Abrir perfil de @{{username}}' | t:{username: item.username})">@{{item.username}}</a>
              <time>{{item.createdAt | date:('dd/MM/yyyy HH:mm' | t)}}</time></div>
          </div>
          <button *ngIf="item.replyToId" type="button" class="team-content-reply team-reply-jump"
             (click)="jumpToReply(item.replyToId)" [attr.aria-label]="('Ver mensagem original: {{replyToId}}' | t:{replyToId: replyPreview(item.replyToId)})">↳ {{replyPreview(item.replyToId)}}</button>
          <p *ngIf="item.deleted">{{kind === 'chat' ? ('Mensagem eliminada' | t) : ('Publicação eliminada' | t)}}</p>
          <app-inbox-poll-card *ngIf="!item.deleted && kind === 'chat' && readPoll(item.body) as poll" [poll]="poll" kind="team"
            [conversationId]="'' + teamId" [messageId]="item.id"></app-inbox-poll-card>
          <p *ngIf="!item.deleted && !(kind === 'chat' && readPoll(item.body))" class="team-content-body"><ng-container *ngFor="let piece of bodyMentionParts(item.body)">
            <a *ngIf="piece.username; else plainTeamText" class="team-inline-mention"
              [routerLink]="['/menu/profiles',piece.username]" [attr.aria-label]="('Abrir perfil de @{{username}}' | t:{username: piece.username})">{{piece.text}}</a>
            <ng-template #plainTeamText>{{piece.text}}</ng-template>
          </ng-container></p>
          <div class="team-private-files" *ngIf="!item.deleted && item.attachments?.length">
            <div *ngFor="let file of item.attachments" class="team-file-card">
              <p>📎 {{file.filename}} ({{(file.size/1024/1024) | number:'1.1-1'}} MB)</p>
              <button type="button" *ngIf="canPreview(file.mimeType)"
                [disabled]="downloading" (click)="preview(item,file)">{{previews[previewKey(item.id,file.index)] ? ('Ocultar anexo' | t) : ('Ver anexo' | t)}}</button>
              <button type="button" [disabled]="downloading"
                (click)="download(item,file.index,file.filename)">{{ 'Descarregar' | t }}</button>
              <img *ngIf="previews[previewKey(item.id,file.index)]?.type === 'image'"
                [src]="previews[previewKey(item.id,file.index)]?.url || ''"
                [alt]="('Anexo de {{username}}' | t:{username: item.username})" loading="lazy" />
              <video *ngIf="previews[previewKey(item.id,file.index)]?.type === 'video'"
                [src]="previews[previewKey(item.id,file.index)]?.url || ''" controls preload="none"></video>
            </div>
          </div>
          <button *ngIf="kind === 'feed' && !searchActive && !isFeedComment(item) && commentCount(item.id) > 0"
            type="button" class="team-comment-toggle" [attr.aria-expanded]="!collapsedFeedPosts.has(item.id)"
            (click)="toggleComments(item.id)">
            {{collapsedFeedPosts.has(item.id) ? ('Ver' | t) : ('Ocultar' | t)}} {{commentCount(item.id)}} {{commentCount(item.id) === 1 ? ('comentário' | t) : ('comentários' | t)}}
          </button>
          <small *ngIf="item.editedAt && !item.deleted">{{ 'Editada' | t }}</small>
          <div class="team-reactions" *ngIf="!item.deleted" [attr.aria-label]="kind === 'chat' ? ('Reações à mensagem' | t) : ('Reações à publicação' | t)">
            <ng-container *ngIf="kind === 'chat'">
              <button type="button" *ngFor="let emoji of emojis" class="team-reaction-summary"
                [hidden]="!reactionsById[item.id]?.counts?.[emoji]"
                [disabled]="reactionBusyId !== null"
                [class.selected]="reactionsById[item.id]?.mine === emoji"
                [attr.aria-label]="('{{emoji}} {{emoji0}} reações' | t:{emoji: emoji, emoji0: (reactionsById[item.id]?.counts?.[emoji] || 0)})"
                (click)="react(item,emoji)">{{emoji}} {{reactionsById[item.id]?.counts?.[emoji] || 0}}</button>
            </ng-container>
            <ng-container *ngIf="kind === 'feed'">
              <button type="button" [disabled]="reactionBusyId !== null"
                [class.selected]="reactionsById[item.id]?.mine === '❤️'"
                [attr.aria-pressed]="reactionsById[item.id]?.mine === '❤️'"
                [attr.aria-label]="('Gostar da publicação de @{{username}}' | t:{username: item.username})"
                (click)="react(item, '❤️')">❤️ {{reactionCount(item.id) || ('Gostar' | t)}}</button>
              <button type="button" [disabled]="reactionBusyId !== null"
                [attr.aria-expanded]="feedReactionPickerId === item.id"
                [attr.aria-label]="('Escolher reação à publicação de @{{username}}' | t:{username: item.username})"
                (click)="toggleFeedReactionPicker(item.id)">{{ '☺ Reagir' | t }}</button>
            </ng-container>
            <ng-container *ngIf="kind === 'feed'">            <div class="team-emoji-picker" *ngIf="feedReactionPickerId === item.id">
              <button type="button" *ngFor="let emoji of emojis" [disabled]="reactionBusyId !== null"
                [class.selected]="reactionsById[item.id]?.mine === emoji"
                [attr.aria-pressed]="reactionsById[item.id]?.mine === emoji"
                (click)="react(item, emoji)">{{emoji}}
                <small *ngIf="(reactionsById[item.id]?.counts?.[emoji] || 0) > 0">{{reactionsById[item.id]?.counts?.[emoji] || 0}}</small>
              </button>
            </div></ng-container>
          </div>
          <button type="button" *ngIf="kind === 'chat' && !item.deleted"
            class="team-message-mobile-actions" [attr.aria-expanded]="activeActionMessageId === item.id"
            [attr.aria-label]="('Mostrar ações da mensagem de @{{username}}' | t:{username: item.username})"
            (click)="toggleMessageActions(item.id)">···</button>
          <div class="team-content-actions" *ngIf="!item.deleted" role="toolbar"
            [attr.aria-label]="('Ações de @{{username}}' | t:{username: item.username})">
            <button *ngIf="kind === 'chat'" type="button" (click)="toggleFeedReactionPicker(item.id)"
              [disabled]="reactionBusyId !== null" [title]="'Reagir' | t" [attr.aria-label]="'Reagir à mensagem' | t">☺</button>
            <div *ngIf="kind === 'chat' && feedReactionPickerId === item.id"
              class="team-emoji-picker team-hover-emoji-picker" role="group" [attr.aria-label]="'Escolher reação' | t">
              <button type="button" *ngFor="let emoji of emojis" [disabled]="reactionBusyId !== null"
                [class.selected]="reactionsById[item.id]?.mine === emoji"
                [attr.aria-pressed]="reactionsById[item.id]?.mine === emoji"
                (click)="react(item, emoji)">{{emoji}}</button>
            </div>
            <button type="button" (click)="reply(item)" [disabled]="sending" [attr.aria-label]="kind === 'chat' ? ('Responder à mensagem' | t) : ('Comentar publicação' | t)" [title]="kind === 'chat' ? ('Responder' | t) : ('Comentar' | t)">↩ <span>{{kind === 'chat' ? ('Responder' | t) : ('Comentar' | t)}}</span></button>
            <button type="button" *ngIf="item.canEdit" [disabled]="sending" (click)="beginEdit(item)" [attr.aria-label]="kind === 'chat' ? ('Editar mensagem' | t) : ('Editar publicação' | t)" [title]="'Editar' | t">✎ <span>{{ 'Editar' | t }}</span></button>
            <button type="button" *ngIf="item.canManage" [disabled]="sending" (click)="remove(item)" [attr.aria-label]="kind === 'chat' ? ('Eliminar mensagem' | t) : ('Eliminar publicação' | t)" [title]="'Eliminar' | t">× <span>{{ 'Eliminar' | t }}</span></button>
          </div>
          <div *ngIf="kind === 'feed' && replyTargetId === item.id" class="team-inline-comment-editor">
            <p class="team-content-note">{{ 'A comentar publicação de @{{username}}' | t:{username: (item.username)} }}</p>
            <ng-container [ngTemplateOutlet]="teamComposer"></ng-container>
          </div>
          <form *ngIf="editingId === item.id" (ngSubmit)="saveEdit(item)" class="team-inline-edit" [attr.aria-label]="'Editar mensagem' | t">
            <textarea name="editBody" [(ngModel)]="editingDraft" maxlength="2000" [disabled]="sending" (keydown.escape)="editingId = null"></textarea>
            <div class="team-inline-edit-actions">
              <button type="button" class="team-edit-cancel" [disabled]="sending" (click)="editingId = null">{{ 'Cancelar' | t }}</button>
              <button type="submit" class="team-edit-save" [disabled]="sending || !editingDraft.trim() || editingDraft.trim() === item.body.trim()">{{sending ? ('A guardar…' | t) : ('✓ Guardar' | t)}}</button>
            </div>
          </form>
        </article>
      </div>
      <button *ngIf="kind === 'chat' && unseenBelow && !searchActive" type="button" class="team-new-messages" (click)="showLatest()" [attr.aria-label]="'Ver mensagens novas' | t">{{ '↓ Mensagens novas' | t }}</button>
      <ng-container *ngIf="kind === 'chat'" [ngTemplateOutlet]="teamComposer"></ng-container>
      </ng-container>
      <ng-template #teamComposer>
      <div *ngIf="replyTargetId" class="team-reply-composer" role="status">
        <span class="team-reply-mark" aria-hidden="true">↩</span>
        <span class="team-reply-details"><strong>{{kind === 'chat' ? ('A responder' | t) : ('A comentar' | t)}}</strong>
          <span>{{replyPreview(replyTargetId)}}</span></span>
        <button type="button" class="team-reply-dismiss" (click)="cancelReply()" [attr.aria-label]="'Cancelar resposta' | t" [title]="'Cancelar resposta' | t">×</button>
      </div>
      <app-poll-composer *ngIf="kind === 'chat' && pollOpen" (send)="sendPoll($event)" (closed)="pollOpen = false"></app-poll-composer>
      <form (ngSubmit)="send()" class="team-content-editor">
        <label class="team-composer-label" [class.team-sr-only]="kind === 'chat'" [for]="'team-content-' + kind + '-' + teamId">
          {{kind === 'chat' ? ('Mensagem' | t) : replyTargetId ? ('Comentário' | t) : ('Nova publicação' | t)}}
        </label>
        <div [class.jc-toolbar]="kind === 'chat'">
        <div class="team-mention-anchor" [class.jc-grow]="kind === 'chat'">
          <textarea #teamComposerInput appAutoGrow [appAutoGrowMax]="kind === 'chat' ? 124 : 320" [id]="'team-content-' + kind + '-' + teamId" name="body"
            [(ngModel)]="draft" maxlength="2000" [disabled]="sending"
            [attr.aria-expanded]="mentionOpen" [attr.aria-haspopup]="'listbox'"
            (ngModelChange)="onMentionDraftChange($event)" (keydown)="onComposerKeydown($event)"
            (paste)="onComposerPaste($event)"
            [placeholder]="kind === 'chat' ? ('Escreve uma mensagem…' | t) : ('Partilha novidades com o plantel…' | t)"></textarea>
          <div *ngIf="mentionOpen" class="team-mention-options" role="listbox" [attr.aria-label]="'Sugestões de pessoas' | t">
            <div class="team-mention-title"><span aria-hidden="true">@</span> {{ 'Identificar pessoa' | t }}</div>
            <span *ngIf="mentionBusy" class="team-mention-status">{{ 'A procurar pessoas…' | t }}</span>
            <button type="button" role="option" *ngFor="let person of mentionOptions; let index=index"
              [attr.aria-selected]="mentionActiveIndex===index"
              [class.team-mention-active]="mentionActiveIndex===index"
              [disabled]="sending" (mousedown)="$event.preventDefault()"
              (click)="chooseMention(person.username)" [attr.aria-label]="'Mencionar @' + person.username">
              <span class="team-mention-avatar" aria-hidden="true">{{person.username.slice(0,1).toUpperCase()}}
                <img *ngIf="person.profilePicUrl" [src]="person.profilePicUrl" alt="" loading="lazy">
              </span>
              <span class="team-mention-person"><strong>{{person.fullName || person.nickname || person.username}}</strong>
                <small>@{{person.username}}</small></span>
            </button>
            <span *ngIf="!mentionBusy && !mentionOptions.length" class="team-mention-status">{{mentionQuery ? ('Nenhum perfil encontrado.' | t) : ('Escreve o nome ou username para encontrar alguém.' | t)}}</span>
          </div>
        </div>
        <div *ngIf="kind === 'chat'" class="jc-actions">
          <label *ngIf="attachmentsEnabled" class="jc-icon" [for]="'team-upload-' + kind + '-' + teamId"
                 [attr.aria-label]="'Anexar fotografias, vídeos ou PDF (até 4)' | t" [title]="'Anexar fotografias, vídeos ou PDF (até 4)' | t">📎</label>
          <button type="button" class="jc-icon" [class.is-on]="pollOpen" [disabled]="sending"
                  (click)="pollOpen = !pollOpen" [attr.aria-label]="'Criar sondagem' | t" [title]="'Criar sondagem' | t" [attr.aria-expanded]="pollOpen">📊</button>
          <button type="submit" class="jc-send" [disabled]="sending || (!draft.trim() && !files.length)"
                  [attr.aria-label]="(sending ? 'A enviar…' : 'Enviar mensagem') | t" [title]="'Enviar mensagem' | t">{{ sending ? '…' : '➤' }}</button>
        </div>
        </div>
        <div *ngIf="attachmentsEnabled" class="team-upload-selector">
          <input class="team-sr-only" [id]="'team-upload-' + kind + '-' + teamId" type="file"
            multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf"
            (change)="chooseFiles($event)" [disabled]="sending" />
          <p class="team-content-note" *ngIf="files.length">{{ '{{filesCount}} ficheiro(s) selecionado(s) · Legenda opcional.' | t:{filesCount: (files.length)} }}</p>
          <div *ngIf="files.length" class="team-selected-media">
            <div *ngFor="let file of files; let i=index" class="team-selected-file">
              <img *ngIf="file.type.startsWith('image/')" [src]="filePreviewUrl(file)" [alt]="('Pré-visualização: {{name}}' | t:{name: file.name})" />
              <video *ngIf="file.type.startsWith('video/')" [src]="filePreviewUrl(file)" muted preload="metadata" controls></video>
              <span *ngIf="file.type==='application/pdf'">📄 {{file.name}}</span>
              <button type="button" [disabled]="sending" (click)="removeSelectedFile(i)" [attr.aria-label]="('Retirar anexo {{v}}' | t:{v: (i+1)})">{{ 'Retirar' | t }}</button>
            </div>
          </div>
          <button type="button" *ngIf="files.length" [disabled]="sending" (click)="clearFiles()">{{ 'Retirar todos' | t }}</button>
        </div>
        <div *ngIf="kind === 'chat'" class="jc-bottom">
          <span>{{ 'Enter para enviar · Shift + Enter para nova linha · Podes colar imagens' | t }} · {{ draft.length }}/2000</span>
        </div>
        <ng-container *ngIf="kind !== 'chat'">
          <small class="jp-note">{{ 'Partilha notícias, fotografias ou momentos da equipa.' | t }}</small>
          <div class="jp-bar">
            <div class="jp-tools">
              <label *ngIf="attachmentsEnabled" class="jp-tool" [for]="'team-upload-' + kind + '-' + teamId"
                     [title]="'Anexar fotografias, vídeos ou PDF (até 4)' | t"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.4"/><path d="m3 17 5.5-5.5 3.6 3.6 3-3L21 18"/></svg><span>{{ 'Fotografias ou vídeos' | t }}</span></label>
            </div>
            <button type="submit" class="jp-publish" [disabled]="sending || (!draft.trim() && !files.length)">
              {{sending ? ('A enviar…' | t) : replyTargetId ? ('Comentar' | t) : ('Publicar' | t)}}
            </button>
          </div>
        </ng-container>
      </form>
      </ng-template>
      <ng-template #accessRevokedState><p role="alert" class="team-content-error">{{blockedReason}}</p></ng-template>
    </div>`,
  styles: [`
    .team-sr-only {position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
    .team-composer-tools {display:flex;gap:.4rem;align-items:center}
    .team-icon-button {display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;cursor:pointer;
      border:1px solid rgba(98,230,196,.35);background:rgba(98,230,196,.08);color:#62e6c4;padding:0}
    .team-icon-button:hover,.team-icon-button--on {background:rgba(98,230,196,.2)}
    .team-icon-button:focus-within,.team-icon-button:focus-visible {outline:2px solid #62e6c4;outline-offset:2px}
    .team-composer-footer .team-send-icon {display:inline-grid;place-items:center;width:46px!important;height:46px;min-height:46px;border-radius:50%;padding:0!important;min-width:0!important;flex:0 0 auto}
    .team-composer-footer .team-icon-button {width:40px!important;min-height:40px;flex:0 0 auto}
    .team-content {display:grid;gap:.75rem;min-width:0}
    .team-content-note {color:#b9d0d9;font-size:.85rem;margin:0}
    .team-content-error {color:#ff9eaf}
    .team-content-history {display:grid;gap:.6rem;max-height:430px;overflow:auto}
    .team-content-entry {background:#102f3b;border:1px solid #285c6b;border-radius:12px;padding:.8rem;overflow-wrap:anywhere}
    .team-content-entry strong {color:#79efda}
    .team-content-entry time {margin-left:.8rem;color:#9ebcc6;font-size:.75rem}
    .team-content-entry p {white-space:pre-wrap;margin:.5rem 0 0}
    .team-content-editor {display:grid;gap:.5rem}
    .team-content-editor textarea {width:100%;min-height:84px;padding:.8rem;box-sizing:border-box;border-radius:10px;border:1px solid #367f8a;background:#0d3441;color:white}
    .team-content-editor button {justify-self:start;background:#24ceb8;color:#052c31;padding:.65rem 1.1rem;border:0;border-radius:9px;font-weight:800;cursor:pointer}
    .team-content-editor button:disabled {opacity:.5;cursor:not-allowed}
    .team-content-actions {display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.55rem}
    .team-content-actions button, .team-content-note button {background:#123e4b;border:1px solid #30788b;border-radius:8px;color:#b3fff0;padding:.3rem .6rem;cursor:pointer}
    .team-content-reply {font-size:.8rem;color:#a8d6db}
    .team-reactions {display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.65rem}
    .team-reactions button {border:1px solid #296777;background:#0c3242;border-radius:50px;padding:.3rem .55rem;cursor:pointer}
    .team-reactions button.selected {border-color:#48ecd1;background:#17565a}
    .team-reactions button:disabled {opacity:.55;cursor:not-allowed}
    .team-reactions small {color:#cffff5;margin-left:.2rem}
    .team-content-body{white-space:pre-wrap;overflow-wrap:anywhere}
    .team-inline-mention{color:#70f5d3;text-decoration:none;font-weight:800}
    .team-inline-mention:hover{text-decoration:underline}
    .team-inline-mention:focus-visible{outline:2px solid #7af7dc;outline-offset:2px}
    .team-avatar-link{text-decoration:none;cursor:pointer;transition:box-shadow .15s,transform .15s}
    .team-avatar-link:hover{box-shadow:0 0 0 3px #55eac681;transform:scale(1.05)}
    .team-avatar-link:focus-visible{outline:3px solid #76f6da;outline-offset:3px}
    .team-mention-anchor{position:relative;min-width:0;isolation:isolate}
    .team-mention-anchor>textarea{display:block;width:100%;box-sizing:border-box}
    .team-mention-options{position:absolute;z-index:60;bottom:calc(100% + 8px);left:0;
      width:min(390px,100%);max-height:288px;overflow-y:auto;display:grid;gap:2px;
      padding:6px;background:#122e3b;border:1px solid #426e7b;border-radius:13px;
      box-shadow:0 14px 38px #0009;text-align:left}
    .team-mention-title{padding:9px 12px;color:#aacdd2;font-size:.75rem;font-weight:850;letter-spacing:.015em}
    .team-mention-title span{display:inline-grid;place-items:center;width:23px;height:23px;
      margin-right:6px;border-radius:7px;background:#1b706b;color:#b2ffea;font-size:.85rem}
    .team-content-editor .team-mention-options button{display:flex;width:100%;min-height:54px;
      align-items:center;gap:11px;padding:7px 10px;text-align:left;background:transparent;
      border:0;border-radius:9px;color:#f1fffa;font-weight:500;cursor:pointer}
    .team-content-editor .team-mention-options button:hover,
    .team-content-editor .team-mention-options button:focus-visible,
    .team-content-editor .team-mention-options button.team-mention-active{background:#1c4f59;outline:2px solid #47caaa}
    .team-mention-avatar{display:grid;place-items:center;flex:none;width:34px;height:34px;
      border-radius:50%;background:#226a70;color:#e4fff7;font-weight:850}
    .team-mention-avatar{position:relative;overflow:hidden}
    .team-mention-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%}
    .team-mention-person{display:grid;min-width:0;gap:2px}
    .team-mention-person strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.86rem}
    .team-mention-person small{color:#9dc4cf;font-size:.76rem}
    .team-mention-status{padding:9px 12px;color:#b9d7d9;font-size:.79rem}
    /* Teams-like hover actions: compact toolbar above chat bubble,
       with explicit tap control on touch devices and keyboard support. */
    .team-chat-mode .team-content-entry{position:relative;overflow:visible}
    .team-chat-mode .team-content-actions{position:absolute;z-index:12;top:-22px;right:9px;
      display:flex;gap:3px;align-items:center;max-width:calc(100% - 18px);
      padding:4px;border:1px solid #397f87;border-radius:12px;
      background:#153e4c;box-shadow:0 9px 24px #0007;
      opacity:0;visibility:hidden;pointer-events:none;
      transform:translateY(5px);transition:opacity .13s,transform .13s,visibility .13s}
    .team-chat-mode .team-content-entry:is(:hover,:focus-within)>.team-content-actions,
    .team-chat-mode .team-actions-expanded>.team-content-actions{
      opacity:1;visibility:visible;pointer-events:auto;transform:translateY(0)}
    .team-chat-mode .team-content-actions button{display:grid;place-items:center;min-width:31px;
      min-height:31px;padding:5px 7px;border:0;border-radius:8px;background:transparent;
      color:#e0f8f3;font-size:1.02rem}
    .team-chat-mode .team-content-actions button:hover{background:#24616c}
    .team-chat-mode .team-content-actions>button:first-child{
      color:#153946;background:#f7fafb;border:1px solid #e4f2f2;border-radius:50%;
      min-width:29px;width:29px;height:29px;padding:0;font-size:1.12rem;font-weight:800;
    }
    .team-chat-mode .team-content-actions>button:first-child:hover{
      color:#053a3d;background:#b4ffeb;border-color:#b4ffeb;
    }
    .team-chat-mode .team-content-actions button span{display:none}
    .team-chat-mode .team-emoji-picker{position:absolute;z-index:15;display:flex;align-items:center;
      flex-wrap:wrap;gap:3px;top:-65px;right:8px;width:max-content;max-width:min(340px,95vw);
      padding:6px;border:1px solid #46828b;border-radius:13px;background:#173f4b;
      box-shadow:0 10px 25px #0008}
    .team-chat-mode .team-emoji-picker button{display:grid;place-items:center;min-width:34px;min-height:34px;
      border:0;background:transparent;border-radius:8px;padding:4px}
    .team-chat-mode .team-emoji-picker button:hover{background:#24636a}
    .team-chat-mode .team-content-actions .team-hover-emoji-picker{
      position:absolute;top:calc(100% + 7px);right:0;z-index:25;
      flex-wrap:nowrap;max-width:min(94vw,350px)}
    .team-chat-mode .team-content-actions:has(.team-hover-emoji-picker){z-index:35}
    .team-chat-mode .team-reactions>.team-react-trigger{display:none}
    .team-chat-mode .team-reactions{min-height:0;margin-top:0}
    .team-chat-mode .team-reactions:empty{display:none}
    .team-chat-mode .team-reactions .team-reaction-summary{margin-top:6px}
    .team-chat-mode .team-reactions>button:not(.team-reaction-summary):not(.team-react-trigger){
      position:relative;z-index:15}
    .team-message-mobile-actions{display:none}
    @media(hover:none),(pointer:coarse){
      .team-chat-mode .team-content-entry{padding-top:14px}
      .team-message-mobile-actions{display:grid;place-items:center;position:absolute;right:5px;top:5px;
        min-width:36px;min-height:36px;border:0;background:transparent;color:#c7f8ec;
        font-size:1.2rem;border-radius:8px}
      .team-chat-mode .team-content-actions{top:-22px}
      .team-chat-mode .team-content-entry:hover:not(.team-actions-expanded)>.team-content-actions{
        opacity:0;visibility:hidden;pointer-events:none}
      .team-chat-mode .team-actions-expanded>.team-content-actions,
      .team-chat-mode .team-content-entry:focus-within>.team-content-actions{
        opacity:1;visibility:visible;pointer-events:auto}
    }
    /* Feed feels like the main Jynlo timeline: clean composer and readable cards. */
    .team-feed-mode{gap:17px}
    .team-feed-mode .team-content-heading{border:0;padding:3px 2px 10px}
    .team-feed-mode .team-content-heading-icon{border-radius:50%;background:#124c53}
    .team-feed-mode .team-content-editor{padding:clamp(12px,2vw,18px);
      gap:12px;background:#0c303e;border:1px solid #3b7f836e;border-radius:17px}
    .team-feed-mode .team-content-editor>label{font-size:.84rem;color:#d0eee8;font-weight:850}
    .team-feed-mode .team-content-editor textarea{min-height:92px;border-radius:13px;
      padding:15px;background:#092c39;line-height:1.55;resize:vertical}
    .team-feed-mode .team-composer-footer{padding-top:12px;border-top:1px solid #3d747955}
    .team-feed-mode .team-composer-footer>button{margin-left:auto;border-radius:11px;
      min-width:110px;background:#43e4c2;color:#06313b;border:0}
    .team-feed-mode .team-content-history{display:grid;gap:17px;padding:3px 1px 18px;
      max-height:min(68vh,850px)}
    .team-feed-mode .team-content-entry{padding:clamp(15px,2.1vw,21px);
      border-radius:17px;background:#0c303e;border:1px solid #3c80846e;
      box-shadow:none}
    .team-feed-mode .team-entry-header{border-bottom:0;padding-bottom:11px}
    .team-feed-mode .team-content-entry>.team-content-body{font-size:.93rem;line-height:1.65}
    .team-feed-mode .team-reactions{margin-top:16px;border-top:1px solid #3b757951;
      padding-top:12px}
    .team-feed-mode .team-content-actions{margin-top:5px;padding-top:8px;
      border-top:0}
    .team-feed-mode .team-content-actions button{border:0;background:transparent;
      color:#bde8e1}
    .team-feed-mode .team-content-actions button:hover{background:#164e56}
    .team-chat-mode .team-react-trigger{font-size:.76rem;color:#a9d9d4;border-color:transparent;background:transparent}
    .team-chat-mode .team-reactions{gap:.28rem;margin-top:.5rem;align-items:center}
    .team-chat-mode .team-reactions .team-reaction-summary{padding:.22rem .5rem;min-height:29px;border:1px solid #3a8a8c;border-radius:20px;font-size:.78rem;background:#123d49;color:#eefdf8}
    .team-chat-mode .team-reactions .team-reaction-summary.selected{border-color:#57ebc6;background:#20615b}
    .team-chat-mode .team-reactions button[hidden]{display:none}
    .team-chat-mode .team-reactions button:focus-visible{outline:2px solid #72f6db;outline-offset:2px}
    .team-content-search {display:grid;gap:.4rem}
    .team-content-search label {font-size:.82rem;color:#b9d0d9}
    .team-content-search-controls {display:flex;flex-wrap:wrap;gap:.5rem}
    .team-content-search input {flex:1 1 190px;min-width:0;padding:.65rem;border:1px solid #367f8a;border-radius:9px;color:#fff;background:#0d3441}
    .team-content-search button {padding:.55rem .7rem;border:1px solid #398b8a;border-radius:9px;color:#cefff4;background:#113b4b;cursor:pointer}
    .team-content-search button:disabled {opacity:.5;cursor:not-allowed}
    .team-content-entry form {display:grid;gap:.4rem;margin-top:.6rem}
    .team-content-entry textarea {min-height:65px;background:#072b38;color:white;border:1px solid #448b90;border-radius:8px;padding:.6rem}
    .team-private-files {display:flex;flex-wrap:wrap;gap:.5rem;margin:.6rem 0}
    .team-file-card {display:grid;gap:.5rem;max-width:100%;padding:.65rem;border-radius:11px;border:1px solid #34777e;background:#10404d}
    .team-file-card p {margin:0;font-size:.8rem;overflow-wrap:anywhere}
    .team-file-card button {padding:.5rem .7rem;border-radius:10px;border:1px solid #34777e;background:#144552;color:#c9fff3;cursor:pointer}
    .team-file-card img,.team-file-card video {max-width:min(100%,550px);max-height:360px;border-radius:10px}
    .team-upload-selector {display:grid;gap:.3rem}
    .team-upload-selector input {color:#d5faf4;max-width:100%}
    .team-upload-selector p {overflow-wrap:anywhere}
    .team-selected-media{display:flex;gap:.6rem;flex-wrap:wrap}
    .team-selected-file{display:grid;gap:.4rem;width:min(155px,45%);border:1px solid #3f8b8c;border-radius:11px;padding:.4rem;min-width:0}
    .team-selected-file img,.team-selected-file video{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}
    .team-selected-file span{overflow-wrap:anywhere;font-size:.8rem}
    .team-selected-file button{min-height:36px;justify-self:stretch;background:#153c49;color:#d2fff5;border:1px solid #468987;border-radius:8px}
    /* Shared Jynlo message hierarchy: identifiable authors, readable media
       and a dedicated composer, not two cramped half-width columns. */
    .team-content {gap:1.1rem}
    .team-content-heading{display:flex;align-items:center;gap:.85rem;padding:.2rem 0 .8rem;border-bottom:1px solid #42798855}
    .team-content-heading-icon{display:grid;place-items:center;width:43px;height:43px;
      flex:none;background:#125362;border:1px solid #31888388;border-radius:13px;font-size:1.25rem}
    .team-content-heading h3{font-size:1.08rem;margin:0 0 .3rem;color:#e7fcf7}
    .team-heading-copy{flex:1;min-width:0}
    .team-search-toggle{margin-left:auto;display:inline-flex;align-items:center;justify-content:center;
      gap:.35rem;flex:none;min-height:44px;padding:.55rem .75rem;border:1px solid #3b8d89;
      border-radius:11px;background:#0d414b;color:#baffeb;font:inherit;font-size:.85rem;font-weight:800;cursor:pointer}
    .team-search-toggle:hover{background:#14535c}
    .team-search-toggle:focus-visible{outline:3px solid #7af0d6;outline-offset:2px}
    .team-search-toggle [aria-hidden]{font-size:1.3rem;line-height:1}
    @media(max-width:480px){.team-content-heading{flex-wrap:wrap}
      .team-search-toggle{padding:.6rem;max-width:100%}
      .team-search-toggle span:last-child{display:none}}
    .team-content-history{max-height:min(62vh,650px);min-height:160px;gap:.8rem;padding:.15rem .2rem .6rem;
      overscroll-behavior:contain;scrollbar-gutter:stable}
    .team-content-entry{background:linear-gradient(140deg,#103e4b,#0b2c3a);
      border-color:#3a82905e;padding:1rem 1.1rem;border-radius:16px;min-width:0}
    .team-entry-header{display:flex;align-items:center;gap:.75rem;min-width:0}
    .team-entry-avatar{display:grid;place-items:center;width:39px;height:39px;
      flex:none;border-radius:50%;background:linear-gradient(135deg,#23bcae,#14758b);
      font-weight:850;color:#032731}
    .team-entry-avatar{overflow:hidden}
    .team-entry-avatar img{width:100%;height:100%;object-fit:cover;border-radius:50%}
    .team-entry-meta{min-width:0;display:grid;gap:.15rem}
    .team-entry-meta strong{overflow-wrap:anywhere}
    .team-author-link{color:#79efda;font-weight:800;text-decoration:none;overflow-wrap:anywhere}
    .team-author-link:hover,.team-author-link:focus-visible{text-decoration:underline}
    .team-entry-meta time{margin:0;font-size:.75rem;color:#a1c0c8}
    .team-content-entry>p{line-height:1.6;color:#e4f6f8}
    .team-content-actions button{min-height:34px;display:inline-flex;align-items:center;gap:.3rem}
    .team-content-editor{background:#0c3543;border:1px solid #39898977;border-radius:15px;
      padding:1rem;gap:.85rem}
    .team-content-editor textarea{min-height:68px;max-height:230px;resize:vertical}
    .team-composer-footer{display:flex;align-items:center;justify-content:space-between;
      flex-wrap:wrap;gap:.7rem}
    .team-composer-footer small{font-size:.73rem;color:#9cbdc5}
    .team-composer-footer button{justify-self:auto;min-height:43px}
    .team-new-messages{justify-self:center;padding:.65rem 1rem;background:#125362;color:#bffff1;border:1px solid #30b9a7;border-radius:30px;cursor:pointer;font-weight:800}
    .team-new-messages:focus-visible{outline:2px solid #78f9dc;outline-offset:3px}
    .team-chat-mode .team-content-history{display:flex;flex-direction:column;align-items:stretch;gap:.75rem;
      background:linear-gradient(180deg,#092b37,#0b3240);border:1px solid #2d667458;
      border-radius:16px;padding:1rem;box-sizing:border-box;min-width:0}
    .team-chat-mode .team-content-entry{width:fit-content;max-width:min(85%,680px);
      align-self:flex-start;box-sizing:border-box}
    .team-chat-mode .team-own-message{align-self:flex-end;background:linear-gradient(140deg,#135e5d,#10434f);
      border-color:#2db4a07d}
    .team-chat-mode .team-own-message .team-entry-header{flex-direction:row-reverse}
    .team-chat-mode .team-own-message .team-entry-meta{text-align:right}
    .team-chat-mode .team-own-message .team-content-actions{justify-content:flex-end}
    .team-chat-mode .team-removed-message{opacity:.75}
    .team-chat-mode .team-removed-message>p{font-style:italic}
    .team-chat-mode .team-content-entry>p{overflow-wrap:anywhere}
    .team-chat-mode .team-content-reply{padding:.45rem .65rem;border-left:3px solid #42d4bd;
      background:#092d398c;border-radius:6px}
    .team-chat-mode .team-content-editor{border-color:#2e9d9a;box-shadow:0 10px 25px #001b2638}
    .team-chat-mode .team-content-editor textarea:focus-visible{outline:2px solid #68edda;outline-offset:2px}
    .team-feed-mode .team-content-entry{box-shadow:0 8px 26px #041d2633}
    .team-feed-mode .team-entry-header{padding-bottom:.65rem;border-bottom:1px solid #34697755}
    .team-feed-mode .team-reactions{padding-top:.35rem}
    .team-feed-mode .team-content-actions{padding-top:.4rem;border-top:1px solid #34697755}
    .team-feed-mode .team-feed-comment{box-shadow:none}
    .team-content-retry{justify-self:start;min-height:40px;padding:8px 13px;
      background:#164f58;border:1px solid #48ab9f;color:#d7fff6;
      border-radius:10px;font-weight:800;cursor:pointer}
    .team-content-retry:focus-visible{outline:2px solid #85f4db;outline-offset:2px}
    .team-content-entry button{touch-action:manipulation}
    .team-reply-jump{display:block;width:100%;text-align:left;cursor:pointer;
      color:#b9f4e7;border:0;border-left:3px solid #42d4bd;padding:.45rem .65rem;
      font:inherit;font-size:.8rem;white-space:normal;overflow-wrap:anywhere}
    .team-reply-jump:hover{background:#18515c}
    .team-reply-composer{display:flex;align-items:center;gap:.65rem;min-width:0;
      padding:.65rem .8rem;background:#103e4a;border-left:3px solid #43e4c2;
      border-radius:10px;color:#dffcf5}
    .team-reply-mark{font-size:1.1rem;color:#55e7ca}
    .team-reply-details{flex:1;min-width:0;display:grid;gap:2px}
    .team-reply-details strong{font-size:.78rem;color:#71f2db}
    .team-reply-details span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.8rem;color:#b8d9df}
    .team-reply-dismiss{display:grid;place-items:center;flex:none;width:32px;height:32px;
      color:#d9fdf6;background:transparent;border:0;border-radius:8px;font-size:1.3rem;cursor:pointer}
    .team-reply-dismiss:hover{background:#255661}
    .team-inline-edit{padding:.7rem;border:1px solid #388f87;border-radius:12px;background:#0a323d}
    .team-inline-edit textarea{width:100%;box-sizing:border-box;resize:vertical;border-radius:9px;padding:.7rem;line-height:1.5}
    .team-inline-edit-actions{display:flex;justify-content:flex-end;gap:.5rem}
    .team-inline-edit-actions button{padding:.5rem .9rem;min-height:36px;
      border-radius:9px;border:1px solid #3c7d86;cursor:pointer;font-weight:700}
    .team-inline-edit-actions .team-edit-cancel{background:transparent;color:#cee8e6}
    .team-inline-edit-actions .team-edit-save{background:#43e4c2;color:#06313b;border-color:#43e4c2}
    .team-inline-edit-actions button:disabled{opacity:.45;cursor:not-allowed}
    .team-chat-mode .team-content-editor{padding:.7rem .85rem;gap:.55rem}
    .team-chat-mode .team-content-editor>label{font-size:.76rem;color:#abcfd1}
    .team-chat-mode .team-content-editor textarea{min-height:48px;max-height:160px}
    .team-chat-mode .team-composer-footer>button{margin-left:auto}
    .team-content-actions button:focus-visible,.team-reactions button:focus-visible{
      outline:2px solid #78f9dc;outline-offset:2px}
    .team-feed-mode .team-content-entry{max-width:100%}
    .team-inline-comment-editor{margin-top:.75rem;padding:.8rem;border:1px solid #35bba4;border-radius:12px;background:#103c45;display:grid;gap:.55rem}
    .team-inline-comment-editor .team-content-editor{padding:.7rem}
    .team-history-more{display:flex;gap:.55rem;align-items:center;justify-content:center;flex-wrap:wrap;padding:.6rem}
    .team-history-more button{border-radius:10px;border:1px solid #358e90;background:#123e4a;color:#d9fff8;padding:.65rem 1rem;cursor:pointer}
    .team-history-more button:disabled{opacity:.6;cursor:not-allowed}
    .team-history-more span{font-size:.85rem;color:#f4c49b}
    .team-comment-toggle{justify-self:start;background:none;border:0;color:#75e8d7;cursor:pointer;font-weight:700;padding:.45rem 0}
    .team-comment-toggle:focus-visible{outline:2px solid #78f9dc;outline-offset:2px}
    .team-feed-mode .team-feed-comment{margin-left:clamp(12px,4vw,48px);border-left:3px solid #36bca8;background:#0b303c}
    .team-feed-mode .team-feed-comment .team-entry-avatar{width:30px;height:30px;font-size:.8rem}
    .team-feed-mode .team-content-history{max-height:none;min-height:0}
    /* The feed composes above its cards; chat keeps the composer below history. */
    .team-feed-mode .team-content-editor{order:2}
    .team-feed-mode .team-content-search{order:3}
    .team-feed-mode .team-content-history{order:5}
    .team-feed-mode .team-content-heading{order:0}
    .team-feed-mode>p{order:4}
    .team-file-card{min-width:0;flex:1 1 200px}
    .team-file-card img,.team-file-card video{display:block;width:auto;height:auto;object-fit:contain}
    .team-content-search-controls button:focus-visible,.team-composer-footer button:focus-visible,
    .team-content-actions button:focus-visible{outline:2px solid #78f9dc;outline-offset:2px}
    /* Cohesive social-first conversation and post layout, no behavioural changes. */
    .team-chat-mode .team-content-history{
      min-height:320px;max-height:min(72dvh,760px);
      background:#041e2b;border-color:rgba(64,203,186,.36);
      border-radius:18px;padding:clamp(12px,1.6vw,20px);
    }
    .team-chat-mode .team-content-entry{
      max-width:min(83%,720px);border:1px solid rgba(70,192,181,.38);
      border-radius:17px 17px 17px 5px;background:#103844;
    }
    .team-chat-mode .team-own-message{
      border-radius:17px 17px 5px 17px;
      background:#12574f;border-color:rgba(85,220,180,.57);
    }
    .team-chat-mode .team-content-editor{
      background:#062734;border:1px solid rgba(73,205,184,.42);
      border-radius:16px;padding:clamp(12px,1.5vw,18px);
    }
    .team-chat-mode .team-content-editor textarea{
      background:#031c27;border-color:rgba(82,204,192,.51);
      border-radius:12px;min-height:70px;
    }
    .team-feed-mode .team-content-entry{
      border-color:rgba(61,199,182,.36);
      background:linear-gradient(145deg,#0c3542,#061f2c);
      border-radius:18px;padding:clamp(14px,1.8vw,20px);
    }
    .team-feed-mode .team-content-editor{
      border-color:rgba(61,199,182,.4);
      background:linear-gradient(145deg,#0c3542,#061f2c);
    }
    .team-feed-mode .team-reactions button.selected{
      border-color:#64f1d2;background:rgba(37,217,175,.19);
    }
    @media(max-width:620px){
      .team-chat-mode .team-content-history{min-height:280px;max-height:65dvh}
      .team-chat-mode .team-content-entry{max-width:94%}
    }
    @media(max-width:620px){
      .team-content-entry{padding:.85rem}
      .team-chat-mode .team-content-history{padding:.6rem;max-height:min(60dvh,580px)}
      .team-chat-mode .team-content-entry{max-width:94%;padding:.7rem .8rem}
      .team-chat-mode .team-entry-avatar{width:32px;height:32px}
      .team-chat-mode .team-content-actions button{min-height:40px}
      .team-feed-mode .team-feed-comment{margin-left:12px}
      .team-content-search-controls{flex-direction:column}
      .team-content-search-controls input,.team-content-search-controls button{width:100%;flex:auto}
      .team-content-editor{padding:.8rem}
      .team-composer-footer button{width:100%}
    }
  `]
})
export class SportsTeamContentComponent implements OnInit, OnChanges, OnDestroy {
  private readonly appDialog = injectAppDialog();
  @Input({required:true}) teamId = 0;
  @ViewChild('historyPane') historyPane?:ElementRef<HTMLDivElement>;
  @ViewChild('teamComposerInput') teamComposerInput?:ElementRef<HTMLTextAreaElement>;
  unseenBelow=false;
  private nearLatest=true;
  onHistoryScroll():void {
    if(this.kind!=='chat'||this.searchActive)return;
    const el=this.historyPane?.nativeElement;
    if(!el || el.clientHeight<=0 || el.scrollHeight<=0)return;
    this.nearLatest=el.scrollTop+el.clientHeight>=el.scrollHeight-85;
    if(this.nearLatest)this.unseenBelow=false;
  }
  private scrollIfReadingLatest():void {
    if(this.kind!=='chat'||!this.nearLatest||this.searchActive)return;
    const version=this.generation;
    setTimeout(()=>{
      if(version!==this.generation||!this.nearLatest||this.searchActive)return;
      const el=this.historyPane?.nativeElement;
      if(el)el.scrollTop=el.scrollHeight;
    },0);
  }
  showLatest():void {
    this.nearLatest=true;this.unseenBelow=false;
    const el=this.historyPane?.nativeElement;
    if(el)el.scrollTop=el.scrollHeight;
    this.scrollIfReadingLatest();
  }
  @Input({required:true}) kind: TeamContentKind = 'chat';
  replyTargetId: number | null = null;
  private feedRootDraft='';
  private feedRootFiles:File[]=[];
  private feedCommentDrafts=new Map<number,{draft:string;files:File[]}>();
  editingId: number | null = null;
  editingDraft = '';
  searchTerm = '';
  searchOpen=false;
  toggleSearchPanel():void {
    if(this.searchOpen){
      this.clearSearch();
      this.searchTerm='';
      this.searchOpen=false;
    }else this.searchOpen=true;
  }
  searchResults: TeamContentEntry[] = [];
  searchActive = false;
  searching = false;
  private searchVersion = 0;
  private searchRecheckBusy = false;
  readonly emojis = ['👍','❤️','😂','🔥','👏'];
  reactionsById: Record<number,TeamReactionState> = {};
  reactionBusyId: number | null = null;
  activeActionMessageId:number|null=null;
  toggleMessageActions(id:number):void {
    this.activeActionMessageId=this.activeActionMessageId===id?null:id;
    if(this.activeActionMessageId!==id)this.feedReactionPickerId=null;
  }
    feedReactionPickerId:number|null=null;
  reactionCount(contentId:number):number {
    const counts=this.reactionsById[contentId]?.counts;
    return counts?Object.values(counts).reduce((total,count)=>total+(Number(count)||0),0):0;
  }
  toggleFeedReactionPicker(contentId:number):void {
    this.feedReactionPickerId=this.feedReactionPickerId===contentId?null:contentId;
    if(this.kind==='chat' && this.feedReactionPickerId!==null)
      this.activeActionMessageId=contentId;
  }
  private reactionVersion = 0;
  private reactionRequestSequence = 0;
  private readonly latestReactionRequestById = new Map<number,number>();
  attachmentsEnabled = false;
  files: File[] = [];
  private readonly selectedFileUrls=new Map<File,string>();
  downloading = false;
  previews: Record<string,{url:string;type:'image'|'video'}> = {};
  private readonly previewOrder:string[] = [];
  private readonly autoFeedPreviewRequested=new Set<string>();
  private attachmentProbeVersion = 0;
  items: TeamContentEntry[] = [];
  olderEntries:TeamContentEntry[]=[];
  feedCombined:TeamContentEntry[]=[];
  olderLoading=false;
  hasOlderPosts=false;
  olderError='';
  private olderReconcileInFlight=false;
  private olderReconcileAt=0;
  private olderReconcileOffset=0;
  brokenAuthorAvatars=new Set<number>();
  collapsedFeedPosts=new Set<number>();
  private commentCountSource:TeamContentEntry[]|null=null;
  private readonly cachedCommentCounts=new Map<number,number>();
  private visibleCache?:{source:TeamContentEntry[];searchActive:boolean;collapsed:string;replyTo:number|null;visible:TeamContentEntry[]};
  private feedParentIdsSource:TeamContentEntry[]|null=null;
  private feedParentIds=new Set<number>();
  draft = '';
  mentionOptions:CommunityProfile[]=[];
  mentionActiveIndex=0;
  mentionBusy=false;
  mentionOpen=false;
  private mentionTimer:ReturnType<typeof setTimeout>|null=null;
  private mentionVersion=0;
  mentionQuery='';
  onMentionDraftChange(text:string):void {
    if(this.mentionTimer)clearTimeout(this.mentionTimer);
    const match=/(?:^|\s)@([\p{L}\p{N}_.-]{0,32})$/u.exec(text);
    const term=match?.[1]||'';
    const version=++this.mentionVersion;
    this.mentionOpen=!!match;
    this.mentionOptions=[];this.mentionActiveIndex=0;this.mentionQuery=term;
    this.mentionBusy=!!match && term.length > 0;
    if(!match || !term)return;
    this.mentionTimer=setTimeout(()=>{
      this.profiles.searchProfiles(term).subscribe({
        next:people=>{if(version!==this.mentionVersion||this.accessRevoked)return;
          this.mentionOptions=people.filter(p=>p.username && [p.username,p.fullName,p.nickname].some(value=>value?.toLowerCase().includes(term.toLowerCase()))).slice(0,5);
          this.mentionActiveIndex=0;this.mentionBusy=false;},
        error:()=>{if(version===this.mentionVersion){this.mentionOptions=[];this.mentionBusy=false;}}
      });
    },250);
  }
  chooseMention(username:string):void {
    if(!this.mentionOptions.some(p=>p.username===username))return;
    this.draft=this.draft.replace(/@([\p{L}\p{N}_.-]{0,32})$/u,'@'+username)+' ';
    this.mentionOptions=[];this.mentionBusy=false;this.mentionOpen=false;this.mentionVersion++;
    this.mentionActiveIndex=0;this.mentionQuery='';
    this.teamComposerInput?.nativeElement.focus();
  }
  error = '';
  syncError = '';
  accessRevoked = false;
  blockedReason = appTranslate('Já não tens acesso a esta conversa.');
  sending = false;
  loading = true;
  private readonly subscriptions = new Subscription();
  private generation = 0;
  private readingGeneration: number | null = null;
  private readRequestId = 0;
  private writeVersion = 0;
  private readQueued = false;
  private blockUnavailable(failure:unknown):boolean {
    if(!(failure instanceof HttpErrorResponse)||![401,403,409].includes(failure.status))return false;
    this.accessRevoked=true;
    this.invalidatePendingRead();
    this.blockedReason=failure.status===409
      ? appTranslate('O chat ou feed da equipa foi desativado pelo responsável.')
      : appTranslate('Já não tens acesso a esta conversa.');
    this.items=[];this.olderEntries=[];this.feedCombined=[];
    this.hasOlderPosts=false;this.olderLoading=false;this.olderError='';
    this.olderReconcileInFlight=false;this.olderReconcileAt=0;this.olderReconcileOffset=0;
    this.draft='';this.replyTargetId=null;
    if(this.mentionTimer)clearTimeout(this.mentionTimer);
    this.mentionVersion++;this.mentionOpen=false;this.mentionBusy=false;
    this.mentionOptions=[];this.mentionQuery='';this.mentionActiveIndex=0;
    this.brokenAuthorAvatars.clear();this.collapsedFeedPosts.clear();
    this.feedRootDraft='';this.feedRootFiles=[];this.feedCommentDrafts.clear();
    this.nearLatest=true;this.unseenBelow=false;
    this.editingId=null;this.editingDraft='';this.searchRecheckBusy=false;this.clearSearch();
    this.reactionVersion++;this.reactionsById={};this.feedReactionPickerId=null;
    this.activeActionMessageId=null;this.clearFiles();
    this.clearPreviews();this.attachmentsEnabled=false;this.syncError='';
    this.error=this.blockedReason;
    return true;
  }
  private invalidatePendingRead(): void {
    this.writeVersion++;
    this.readRequestId++;
    this.readingGeneration = null;
    this.readQueued = false;
  }

  constructor(private readonly api: SportsTeamsService,
    private readonly realtime: DirectChatRealtimeService,
    private readonly profiles: CommunityService,
    private readonly cdr: ChangeDetectorRef,
    private readonly inbox: InboxApiService,
    private readonly mutes: ConversationMuteService) {}

  /** Team chats are group chats: polls are sent as their own message. */
  pollOpen = false;
  readonly readPoll = readPoll;
  sendPoll(text: string): void {
    if (this.kind !== 'chat' || this.sending || this.accessRevoked) return;
    this.pollOpen = false;
    this.sending = true; this.error = '';
    this.api.sendContent(this.teamId, this.kind, text, null).pipe(timeout(20000)).subscribe({
      next: item => { if (!this.items.some(p => p.id === item.id)) this.items = [...this.items, item].sort((a, b) => a.id - b.id); },
      error: () => { this.error = appTranslate('Não foi possível enviar a sondagem.'); },
    }).add(() => { this.sending = false; this.cdr.markForCheck(); });
  }

  /** Per-conversation mute and read cursor for the team chat, like the other chats. */
  chatMuted = false;
  chatMuteBusy = false;
  private lastMarkedRead = 0;
  private loadChatMute(): void {
    if (this.kind !== 'chat') return;
    this.mutes.list().subscribe({
      next: list => { this.chatMuted = isConversationMuted(list, 'team', this.teamId); this.cdr.markForCheck(); },
      error: () => {},
    });
  }
  toggleChatMute(): void {
    if (this.kind !== 'chat' || this.chatMuteBusy) return;
    this.chatMuteBusy = true;
    const next = !this.chatMuted;
    this.mutes.set('team', this.teamId, next).subscribe({
      next: () => { this.chatMuted = next; this.chatMuteBusy = false; this.cdr.markForCheck(); },
      error: () => { this.chatMuteBusy = false; this.syncError = appTranslate('Não foi possível alterar o silêncio desta conversa.'); this.cdr.markForCheck(); },
    });
  }
  private markChatRead(items: TeamContentEntry[]): void {
    if (this.kind !== 'chat') return;
    const newest = items.reduce((id, item) => Math.max(id, item.id), 0);
    if (newest <= this.lastMarkedRead) return;
    this.lastMarkedRead = newest;
    this.inbox.markTeamChatRead(this.teamId, newest).subscribe({ error: () => { this.lastMarkedRead = 0; } });
  }

  ngOnInit(): void {
    this.read(false);
    this.loadChatMute();
    // ngOnChanges has already started the attachment capability check for
    // the initial required inputs. Avoid a duplicate authenticated request.
    this.realtime.connect();
    this.subscriptions.add(this.realtime.teamContentInvalidated$.subscribe(event => {
      if (event.teamId === this.teamId && event.kind === this.kind
          && document.visibilityState === 'visible') this.read(true,true);
    }));
    this.subscriptions.add(this.realtime.connected$.subscribe(connected => {
      if (connected && document.visibilityState === 'visible') this.read(true,true);
    }));
    // WebSocket invalidation is authoritative while connected.
    // This occasional reconciliation is a safety net after missed events,
    // not the transport used to deliver new messages.
    this.subscriptions.add(interval(60000).subscribe(() => {
      if (document.visibilityState === 'visible') this.read(true,true);
    }));
    this.subscriptions.add(merge(fromEvent(window, 'focus'),
      fromEvent(document, 'visibilitychange')).subscribe(() => {
      if (document.visibilityState === 'visible') this.read(true,true);
    }));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['teamId'] || changes['kind']) {
      this.generation++;
      this.invalidatePendingRead();
      this.accessRevoked = false;this.blockedReason=appTranslate('Já não tens acesso a esta conversa.');
      // Old requests may still complete, but their UI locks belong to the old conversation.
      this.sending=false;this.downloading=false;this.reactionBusyId=null;this.loading=true;
      this.items = [];this.olderEntries=[];this.feedCombined=[];
      this.hasOlderPosts=false;this.olderLoading=false;this.olderError='';
      this.olderReconcileInFlight=false;this.olderReconcileAt=0;this.olderReconcileOffset=0;
      this.error = '';this.syncError = '';this.draft = '';
      if(this.mentionTimer)clearTimeout(this.mentionTimer);
      this.mentionVersion++;this.mentionOptions=[];this.mentionBusy=false;
      this.mentionOpen=false;this.mentionQuery='';this.mentionActiveIndex=0;
      this.brokenAuthorAvatars.clear();this.collapsedFeedPosts.clear();
      this.nearLatest=true;this.unseenBelow=false;
      this.replyTargetId = null;this.editingId = null;this.editingDraft='';
      this.feedRootDraft='';this.feedRootFiles=[];this.feedCommentDrafts.clear();
      this.searchRecheckBusy=false;this.clearSearch();this.searchTerm = '';this.searchOpen=false;
      this.reactionVersion++;this.reactionsById={};this.feedReactionPickerId=null;
      this.activeActionMessageId=null;
      this.releaseSelectedFiles();this.clearFiles();this.clearPreviews();this.attachmentsEnabled=false;
      this.checkAttachmentsAvailable();
      if (!changes['teamId']?.firstChange && !changes['kind']?.firstChange) this.read(false);
    }
  }

  trackMessage(_:number, entry:TeamContentEntry):number { return entry.id; }
  authorAvatarSrc(item:TeamContentEntry):string|null {return this.api.playerAvatarSrc(item.profilePicUrl); }
  showFeedComposerAtTop():boolean {
    return this.kind==='feed' && (this.replyTargetId===null
      || !this.visibleEntries().some(item=>item.id===this.replyTargetId));
  }
  visibleEntries():TeamContentEntry[] {
    const entries=this.searchActive?this.searchResults:(this.kind==='feed'?(this.feedCombined.length?this.feedCombined:this.items):this.items);
    if(this.kind!=='feed')return entries;
    const collapsed=[...this.collapsedFeedPosts].sort((a,b)=>a-b).join(',');
    const cached=this.visibleCache;
    if(cached&&cached.source===entries&&cached.searchActive===this.searchActive&&cached.collapsed===collapsed
        &&cached.replyTo===this.replyTargetId)return cached.visible;
    // Group replies beneath the original publication rather than treating
    // every comment as an unrelated post. Missing parents remain visible.
    const byId=new Map(entries.map(item=>[item.id,item]));
    const rootOf=(item:TeamContentEntry):number=>{
      let current=item;
      const seen=new Set<number>([item.id]);
      while(current.replyToId!=null && byId.has(current.replyToId)
            && !seen.has(current.replyToId)){
        current=byId.get(current.replyToId)!;
        seen.add(current.id);
      }
      return current.id;
    };
    const groups=new Map<number,TeamContentEntry[]>();
    for(const item of entries){
      const root=rootOf(item),group=groups.get(root)||[];
      group.push(item);groups.set(root,group);
    }
    const visible=[...groups.entries()].sort((a,b)=>b[0]-a[0])
      .flatMap(([root,items])=>items.slice().sort((a,b)=>
        a.id===root?-1:b.id===root?1:a.id-b.id)
        .filter(item=>this.searchActive || item.id===root
          || !this.collapsedFeedPosts.has(root) || this.replyTargetId===item.id));
    this.visibleCache={source:entries,searchActive:this.searchActive,collapsed,replyTo:this.replyTargetId,visible};
    return visible;
  }
  commentCount(postId:number):number {
    if(this.kind!=='feed')return 0;
    const entries=this.searchActive?this.searchResults:(this.feedCombined.length?this.feedCombined:this.items);
    // Angular checks each card repeatedly: count all threads once per history update.
    if(this.commentCountSource!==entries){
      this.commentCountSource=entries;
      this.cachedCommentCounts.clear();
      const byId=new Map(entries.map(item=>[item.id,item]));
      for(const item of entries){
        if(item.replyToId==null)continue;
        const visited=new Set<number>([item.id]);
        let parent:number|null=item.replyToId;
        while(parent!=null&&!visited.has(parent)){
          const ancestor=byId.get(parent);
          if(!ancestor)break;
          if(ancestor.replyToId==null){
            this.cachedCommentCounts.set(parent,(this.cachedCommentCounts.get(parent)||0)+1);
            break;
          }
          visited.add(parent);
          parent=ancestor.replyToId;
        }
      }
    }
    return this.cachedCommentCounts.get(postId)||0;
  }
  toggleComments(postId:number):void {
    if(this.collapsedFeedPosts.has(postId))this.collapsedFeedPosts.delete(postId);
    else this.collapsedFeedPosts.add(postId);
  }
  loadOlderPosts():void {
    if(this.kind!=='feed'||this.accessRevoked||this.olderLoading||!this.hasOlderPosts||this.sending)return;
    const before=this.feedCombined.length?Math.min(...this.feedCombined.map(item=>item.id)):null;
    if(before===null||before<=0){this.hasOlderPosts=false;return;}
    const generation=this.generation;
    this.olderLoading=true;this.olderError='';
    this.api.olderFeed(this.teamId,before,30).subscribe({
      next:page=>{
        if(generation!==this.generation||this.accessRevoked)return;
        const knownIds=new Set(this.feedCombined.map(item=>item.id));
        const older=page.filter(item=>item.id<before&&!knownIds.has(item.id));
        this.olderEntries=[...older,...this.olderEntries];
        this.feedCombined=[...this.olderEntries,...this.items];
        this.hasOlderPosts=page.length===30 && older.length>0;
        this.loadReactions(older);
      },
      error:failure=>{
        if(generation!==this.generation||this.accessRevoked)return;
        if(!this.blockUnavailable(failure))
          this.olderError=appTranslate('Não foi possível carregar publicações antigas. Tenta novamente.');
      }
    }).add(()=>{if(generation===this.generation)this.olderLoading=false;});
  }
  /** Reconcile one bounded page of previously loaded feed posts, rotating through older pages. */
  private reconcileOlderPosts():void {
    if(this.kind!=='feed'||this.accessRevoked||this.olderReconcileInFlight||this.sending
        ||this.olderLoading||!this.olderEntries.length
        ||Date.now()-this.olderReconcileAt<30000)return;
    this.olderReconcileAt=Date.now();
    const start=this.olderReconcileOffset%this.olderEntries.length;
    const ids=this.olderEntries.slice(start,start+100).map(item=>item.id);
    this.olderReconcileOffset=start+ids.length>=this.olderEntries.length?0:start+ids.length;
    if(!ids.length)return;
    const generation=this.generation;
    const writeVersion=this.writeVersion;
    this.olderReconcileInFlight=true;
    this.api.feedEntries(this.teamId,ids).subscribe({
      next:updated=>{
        if(generation!==this.generation||this.accessRevoked)return;
        if(writeVersion!==this.writeVersion){this.olderReconcileAt=0;return;}
        const fresh=new Map(updated.map(item=>[item.id,item]));
        const requested=new Set(ids);
        this.olderEntries=this.olderEntries
          .filter(item=>!requested.has(item.id)||fresh.has(item.id))
          .map(item=>fresh.get(item.id)||item);
        this.feedCombined=[...this.olderEntries,...this.items];
        for(const key of Object.keys(this.previews)){
          const [message,index]=key.split(':').map(Number);
          if(!requested.has(message)||this.currentAttachment(message,index))continue;
          URL.revokeObjectURL(this.previews[key].url);
          delete this.previews[key];
          const position=this.previewOrder.indexOf(key);
          if(position!==-1)this.previewOrder.splice(position,1);
        }
        this.loadReactions(updated);
      },
      error:failure=>{
        if(generation===this.generation&&!this.accessRevoked)this.blockUnavailable(failure);
      }
    }).add(()=>{if(generation===this.generation)this.olderReconcileInFlight=false;});
  }
  isFeedComment(item:TeamContentEntry):boolean {
    if(this.kind!=='feed'||item.replyToId==null)return false;
    const entries=this.searchActive?this.searchResults
      :(this.feedCombined.length?this.feedCombined:this.items);
    // A feed with hundreds of comments must not scan its entire history for
    // every rendered card on every Angular change-detection pass.
    if(this.feedParentIdsSource!==entries){
      this.feedParentIdsSource=entries;
      this.feedParentIds=new Set(entries.map(entry=>entry.id));
    }
    return this.feedParentIds.has(item.replyToId);
  }
  bodyMentionParts(value:string):Array<{text:string;username:string|null}> {
    const parts:Array<{text:string;username:string|null}>=[];
    const tokens=/(^|\s)(@[\p{L}\p{N}_.-]{2,32})/gu;
    let position=0,match:RegExpExecArray|null;
    while((match=tokens.exec(value))!==null){
      const start=match.index+match[1].length;
      if(start>position)parts.push({text:value.slice(position,start),username:null});
      parts.push({text:match[2],username:match[2].slice(1)});
      position=start+match[2].length;
    }
    if(position<value.length)parts.push({text:value.slice(position),username:null});
    return parts.length?parts:[{text:value,username:null}];
  }
    replyPreview(id:number|null):string {
    const original=(this.searchActive?this.searchResults:[]).find(item=>item.id===id)
      || this.feedCombined.find(item=>item.id===id)
      || this.items.find(item=>item.id===id);
    if(!original)return appTranslate('uma mensagem anterior');
    if(original.deleted)return appTranslate('uma mensagem eliminada');
    return '@'+original.username+': '+original.body.slice(0,110);
  }


  read(silent:boolean, revalidateBlocked=false):void {
    if (this.readingGeneration === this.generation) {
      // A pending initial GET already supersedes socket reconnect notices.
      // Reserve one follow-up read only when we have displayed history.
      if (this.items.length || this.kind==='feed' && this.feedCombined.length) this.readQueued=true;
      return;
    }
    // Reopening a disabled chat requires a successful authenticated HTTP read.
    // Only background reconciliation may probe a blocked conversation.
    if (this.sending || (this.accessRevoked && !revalidateBlocked)
        || !Number.isSafeInteger(this.teamId) || this.teamId<=0) return;
    const version = this.generation;
    const requestId = ++this.readRequestId;
    const writeVersion = this.writeVersion;
    this.readingGeneration = version;
    if (!silent) {this.loading=true;this.error='';}
    // Opening a conversation must never depend on pressing Search or Retry.
    // Retry one transient initial GET automatically; never retry 401/403/409.
    this.api.content(this.teamId,this.kind).pipe(
      timeout(12000),
      retry({count: silent ? 0 : 1, delay: failure => {
        if(failure instanceof HttpErrorResponse && failure.status >= 400 && failure.status < 500)
          return throwError(() => failure);
        return timer(450);
      }})
    ).subscribe({
      next:items => {
        if(version!==this.generation || writeVersion!==this.writeVersion
            || requestId!==this.readRequestId)return;
        const wasBlocked=this.accessRevoked;
        this.accessRevoked=false;
        this.blockedReason=appTranslate('Já não tens acesso a esta conversa.');
        this.error='';
        const oldLatest=this.items.reduce((id,item)=>Math.max(id,item.id),0);
        const newLatest=items.reduce((id,item)=>Math.max(id,item.id),0);
        if(this.kind==='chat'&&!this.nearLatest&&oldLatest>0&&newLatest>oldLatest)
          this.unseenBelow=true;
        this.items=items;
        this.markChatRead(items);
        if(this.kind==='feed'){
          this.olderEntries=this.olderEntries.filter(old=>!items.some(item=>item.id===old.id));
          this.feedCombined=[...this.olderEntries,...items];
          if(!this.olderEntries.length)this.hasOlderPosts=items.length===100;
        }
        this.loadRecentFeedImages();
        if(this.accessRevoked)return;
        this.scrollIfReadingLatest();
        // Keep visible search hits consistent with live edits/deletions, without
        // unexpectedly discarding the user's search or scroll position.
        if(this.searchActive && this.searchResults.length){
          const latest=new Map(items.map(item=>[item.id,item]));
          this.searchResults=this.searchResults.map(item=>latest.get(item.id) || item);
        }
        // Remove already-displayed private blobs as soon as authenticated
        // reconciliation reports deletion or an attachment removal.
        for(const key of Object.keys(this.previews)){
          const [idText,indexText]=key.split(':');
          const messageId=Number(idText),index=Number(indexText);
          if(this.currentAttachment(messageId,index))continue;
          URL.revokeObjectURL(this.previews[key].url);
          delete this.previews[key];
          const position=this.previewOrder.indexOf(key);
          if(position!==-1)this.previewOrder.splice(position,1);
        }
        this.syncError='';this.loadReactions(items);
        this.reconcileOlderPosts();
        this.revalidateVisibleSearch();
        if(wasBlocked)this.checkAttachmentsAvailable();
        this.cdr.markForCheck();
      },
      error:(failure:unknown) => {
        if(version!==this.generation || writeVersion!==this.writeVersion
            || requestId!==this.readRequestId)return;
        if(this.blockUnavailable(failure))return;
        if(silent)this.syncError=appTranslate('A sincronização falhou. O histórico pode estar desatualizado.');
        else this.error=appTranslate('Não foi possível carregar automaticamente. Podes tentar novamente.');
        this.cdr.markForCheck();
      }
    }).add(() => {
      if(requestId!==this.readRequestId)return;
      this.readingGeneration=null;
      if(version===this.generation && !silent)this.loading=false;
      if(this.readQueued){this.readQueued=false;this.read(true);}
      this.cdr.markForCheck();
    });
  }

  onComposerKeydown(event:KeyboardEvent):void {
    if(this.mentionOpen && this.mentionOptions.length && (event.key==='ArrowDown'||event.key==='ArrowUp')){
      event.preventDefault();
      const delta=event.key==='ArrowDown'?1:-1;
      this.mentionActiveIndex=(this.mentionActiveIndex+delta+this.mentionOptions.length)%this.mentionOptions.length;
      return;
    }
    if(event.key==='Escape' && this.mentionOpen){
      event.preventDefault();
      if(this.mentionTimer)clearTimeout(this.mentionTimer);
      this.mentionVersion++;this.mentionOpen=false;this.mentionBusy=false;
      this.mentionOptions=[];this.mentionQuery='';this.mentionActiveIndex=0;
      return;
    }
    if(event.key==='Enter' && this.mentionOpen && !event.shiftKey && !event.isComposing){
      event.preventDefault();
      if(this.mentionOptions.length)this.chooseMention(this.mentionOptions[this.mentionActiveIndex]?.username || this.mentionOptions[0].username);
      return;
    }
    if(this.kind!=='chat'||event.key!=='Enter'||event.shiftKey||event.altKey||
       event.ctrlKey||event.metaKey||event.isComposing)return;
    event.preventDefault();
    this.send();
  }

  send():void {
    const text=this.draft.trim();
    // An attachment can be sent without a caption, matching Mobile and backend.
    if(this.sending || this.accessRevoked || (!text && !this.files.length) || text.length>2000)return;
    const version=this.generation;
    this.invalidatePendingRead();
    this.sending=true;this.error='';
    const uploads=[...this.files];
    const submittedReply=this.replyTargetId;
    const operation=uploads.length
      ? this.api.uploadContentFiles(this.teamId,this.kind,uploads,text,submittedReply)
      : this.api.sendContent(this.teamId,this.kind,text,submittedReply);
    operation.pipe(timeout(20000)).subscribe({
      next:item => {
        if(version!==this.generation||this.accessRevoked)return;
        if(!this.items.some(previous=>previous.id===item.id))
          this.items=[...this.items,item].sort((a,b)=>a.id-b.id);
        if(this.draft.trim()===text)this.draft='';
        if(uploads.length)this.clearFiles();
        if(this.replyTargetId===submittedReply && submittedReply!==null){
          if(this.kind==='feed'){
            this.feedCommentDrafts.delete(submittedReply);
            this.replyTargetId=null;
            this.draft=this.feedRootDraft;this.files=this.feedRootFiles;
            this.feedRootDraft='';this.feedRootFiles=[];
          }else this.replyTargetId=null;
        }
      },
      error:failure => {
        if(version===this.generation&&!this.accessRevoked&&!this.blockUnavailable(failure))
          this.error=appTranslate('Envio não confirmado. Verifica o histórico antes de tentares novamente.');
      }
    }).add(() => {if(version===this.generation){this.sending=false;this.read(true);}});
  }


  private checkAttachmentsAvailable():void {
    const current=++this.attachmentProbeVersion;
    const version=this.generation;
    if(!Number.isSafeInteger(this.teamId)||this.teamId<=0)return;
    this.api.attachmentsAvailable(this.teamId,this.kind).subscribe({
      next:result=>{
        if(current===this.attachmentProbeVersion&&version===this.generation&&!this.accessRevoked)
          this.attachmentsEnabled=result.available===true;
      },
      error:failure=>{if(current===this.attachmentProbeVersion&&version===this.generation&&!this.accessRevoked){
        this.attachmentsEnabled=false;this.blockUnavailable(failure);
      }}
    });
  }
  chooseFiles(event:Event):void {
    const input=event.target as HTMLInputElement;
    const selected=Array.from(input.files||[]);
    input.value='';
    this.addFiles(selected);
  }
  onComposerPaste(event:ClipboardEvent):void {
    const images=Array.from(event.clipboardData?.files||[]).filter(file=>file.type.startsWith('image/'));
    if(!images.length)return;
    if(!this.attachmentsEnabled||this.sending||this.accessRevoked){
      this.error=appTranslate('Os anexos não estão disponíveis nesta conversa.');
      return;
    }
    event.preventDefault();
    this.addFiles(images);
  }
  private addFiles(selected:File[]):void {
    if(!selected.length||this.sending||this.accessRevoked||!this.attachmentsEnabled)return;
    const allowed=new Set(['image/jpeg','image/png','image/webp','image/gif',
      'video/mp4','video/webm','application/pdf']);
    const combined=[...this.files,...selected];
    if(combined.length>4 || combined.some(file=>!allowed.has(file.type)||!file.size
      || file.size>(file.type.startsWith('video/')?20:5)*1024*1024)
      || combined.reduce((sum,file)=>sum+file.size,0)>40*1024*1024){
      this.error=appTranslate('Até 4 anexos e 40 MB no total: fotos/PDF até 5 MB e vídeos até 20 MB.');
      return;
    }
    this.files=combined;this.error='';
  }
  filePreviewUrl(file:File):string {
    let url=this.selectedFileUrls.get(file);
    if(!url){url=URL.createObjectURL(file);this.selectedFileUrls.set(file,url);}
    return url;
  }
  removeSelectedFile(index:number):void {
    if(this.sending||index<0||index>=this.files.length)return;
    const file=this.files[index];
    this.files=this.files.filter((_,i)=>i!==index);
    this.releaseSelectedFile(file);
  }
  private releaseSelectedFile(file:File):void {
    const url=this.selectedFileUrls.get(file);
    if(url){URL.revokeObjectURL(url);this.selectedFileUrls.delete(file);}
  }
  private releaseSelectedFiles():void {
    for(const url of this.selectedFileUrls.values())URL.revokeObjectURL(url);
    this.selectedFileUrls.clear();
  }
  clearFiles():void {for(const file of this.files)this.releaseSelectedFile(file);this.files=[];}
  filesLabel():string {return this.files.map(file=>file.name).join(', ');}
  previewKey(messageId:number,index:number):string{return messageId+':'+index;}
  private currentAttachment(messageId:number,index:number,mimeType?:string):boolean {
    // A late media response must never resurrect a preview after a message is
    // deleted or its attachments have been removed by a realtime refresh.
    // The authenticated live history takes precedence over potentially stale
    // search hits. Search-only older messages remain available when absent
    // from the latest-history window.
    const known=this.items.find(item=>item.id===messageId)
      ?? this.olderEntries.find(item=>item.id===messageId)
      ?? this.searchResults.find(item=>item.id===messageId);
    if(!known||known.deleted)return false;
    return (known.attachments||[]).some(file=>file.index===index
      && (!mimeType||file.mimeType===mimeType));
  }
  canPreview(mime:string):boolean {
    return ['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'].includes(mime);
  }
  preview(entry:TeamContentEntry,file:{index:number;mimeType:string;filename:string}):void {
    if(this.downloading||entry.deleted||!this.canPreview(file.mimeType)
      ||file.index<0||file.index>=4)return;
    const key=this.previewKey(entry.id,file.index);
    if(this.previews[key]){
      URL.revokeObjectURL(this.previews[key].url);
      delete this.previews[key];
      const position=this.previewOrder.indexOf(key);
      if(position!==-1)this.previewOrder.splice(position,1);
      return;
    }
    this.downloading=true;this.error='';
    const generation=this.generation;
    this.api.downloadContentFile(this.teamId,this.kind,entry.id,file.index).subscribe({
      next:blob=>{
        if(generation!==this.generation||this.accessRevoked
          ||!this.currentAttachment(entry.id,file.index,file.mimeType))return;
        if(blob.type!==file.mimeType){
          this.error=appTranslate('O tipo do ficheiro recebido não corresponde ao anexo.');
          return;
        }
        if(this.previewOrder.length>=8){
          const first=this.previewOrder.shift();
          if(first && this.previews[first]){
            URL.revokeObjectURL(this.previews[first].url);
            delete this.previews[first];
          }
        }
        const url=URL.createObjectURL(blob);
        this.previews[key]={url,type:file.mimeType.startsWith('image/')?'image':'video'};
        this.previewOrder.push(key);
      },
      error:failure=>{if(generation===this.generation&&!this.blockUnavailable(failure))
        this.error=appTranslate('Não foi possível abrir o anexo. Confirma a tua participação.');}
    }).add(()=>{if(generation===this.generation)this.downloading=false;});
  }
  /** Preload only four recent private post photos: no publicly addressable URLs. */
  private loadRecentFeedImages():void {
    if(this.kind!=='feed'||this.accessRevoked)return;
    const recent=this.items.filter(item=>!item.deleted&&item.replyToId==null)
      .slice().reverse().slice(0,4);
    for(const item of recent){
      if(this.accessRevoked)return;
      const file=(item.attachments||[]).find(attachment=>
        ['image/jpeg','image/png','image/webp','image/gif'].includes(attachment.mimeType));
      if(!file)continue;
      const key=this.previewKey(item.id,file.index);
      if(this.autoFeedPreviewRequested.has(key)||this.previews[key])continue;
      this.autoFeedPreviewRequested.add(key);
      const generation=this.generation;
      this.api.downloadContentFile(this.teamId,'feed',item.id,file.index).subscribe({
        next:blob=>{
          if(generation!==this.generation||this.accessRevoked
              ||!this.currentAttachment(item.id,file.index,file.mimeType)
              ||blob.type!==file.mimeType||this.previews[key])return;
          if(this.previewOrder.length>=8){
            const old=this.previewOrder.shift();
            if(old&&this.previews[old]){
              URL.revokeObjectURL(this.previews[old].url);
              delete this.previews[old];
            }
          }
          const url=URL.createObjectURL(blob);
          this.previews[key]={url,type:'image'};
          this.previewOrder.push(key);
        },
        error:failure=>{
          // Do not auto-retry transient media failures; the manual action remains available.
          this.blockUnavailable(failure);
        }
      });
    }
  }
  private clearPreviews():void {
    this.autoFeedPreviewRequested.clear();
    for(const preview of Object.values(this.previews))URL.revokeObjectURL(preview.url);
    this.previews={};this.previewOrder.length=0;
  }
  download(entry:TeamContentEntry,index:number,filename:string):void {
    if(this.downloading||entry.deleted||!Number.isSafeInteger(index)||index<0||index>=4
      ||!this.currentAttachment(entry.id,index))return;
    this.downloading=true;this.error='';
    const generation=this.generation;
    this.api.downloadContentFile(this.teamId,this.kind,entry.id,index).subscribe({
      next:blob=>{
        if(generation!==this.generation||this.accessRevoked
          ||!this.currentAttachment(entry.id,index))return;
        const url=URL.createObjectURL(blob);
        try {
          const link=document.createElement('a');
          link.href=url;
          link.download=filename.replace(/[\\/\x00-\x1f\x7f]/g,'_').slice(0,160)||'anexo';
          link.click();
        }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
      },
      error:failure=>{if(generation===this.generation&&!this.blockUnavailable(failure))
        this.error=appTranslate('Não foi possível descarregar o ficheiro. Confirma a tua participação.');}
    }).add(()=>{if(generation===this.generation)this.downloading=false;});
  }

  private loadReactions(items:TeamContentEntry[]):void {
    // A background refresh must not replace an optimistic reaction still being saved.
    const ids=items.filter(item=>!item.deleted&&item.id!==this.reactionBusyId).slice(-100).map(item=>item.id);
    if(!ids.length)return;
    const version=this.reactionVersion;
    const generation=this.generation;
    const request=++this.reactionRequestSequence;
    for(const id of ids)this.latestReactionRequestById.set(id,request);
    this.api.reactions(this.teamId,this.kind,ids).subscribe({
      next:reactions=>{
        if(version!==this.reactionVersion||generation!==this.generation||this.accessRevoked)return;
        const latest:Record<number,TeamReactionState>={};
        for(const id of ids){
          if(this.latestReactionRequestById.get(id)===request
              &&id!==this.reactionBusyId&&reactions[id])latest[id]=reactions[id];
        }
        if(Object.keys(latest).length)
          this.reactionsById={...this.reactionsById,...latest};
      },
      error:failure=>{
        if(version===this.reactionVersion && generation===this.generation)
          this.blockUnavailable(failure);
      }
    });
  }
  private optimisticReaction(contentId:number,emoji:string):TeamReactionState {
    const original:TeamReactionState=this.reactionsById[contentId]??{counts:{},mine:null};
    const counts:Record<string,number>={...original.counts};
    if(original.mine){counts[original.mine]=Math.max(0,(counts[original.mine]||0)-1);}
    const mine=original.mine===emoji?null:emoji;
    if(mine){counts[mine]=(counts[mine]||0)+1;}
    return {counts,mine};
  }
  react(item:TeamContentEntry,emoji:string):void {
    if(item.deleted || this.reactionBusyId!==null || !this.emojis.includes(emoji))return;
    if(this.kind==='feed')this.feedReactionPickerId=null;
    this.reactionBusyId=item.id;
    const generation=this.generation;
    const previous=this.reactionsById[item.id]??{counts:{},mine:null};
    // Ignore reaction summaries fetched before this mutation.
    this.reactionVersion++;
    const same=previous.mine===emoji;
    this.reactionsById={...this.reactionsById,[item.id]:this.optimisticReaction(item.id,emoji)};
    const request=same
      ? this.api.removeReaction(this.teamId,this.kind,item.id)
      : this.api.setReaction(this.teamId,this.kind,item.id,emoji);
    request.subscribe({
      error:failure=>{
        if(generation!==this.generation||this.accessRevoked)return;
        if(this.blockUnavailable(failure))return;
        this.reactionsById={...this.reactionsById,[item.id]:previous};
        this.error=appTranslate('Não foi possível confirmar a reação. Consulta o histórico antes de repetir.');
      }
    }).add(()=>{if(generation===this.generation){this.reactionBusyId=null;if(!this.accessRevoked)this.loadReactions([item]);}});
  }

  private revalidateVisibleSearch():void {
    // Search hits may be older than the bounded 100-message timeline. A
    // content-free WebSocket hint must also reconcile those older results.
    if(!this.searchActive||this.searching||this.searchRecheckBusy||this.accessRevoked)return;
    const query=this.searchTerm.trim();
    if(query.length<2||query.length>80)return;
    const generation=this.generation,searchVersion=this.searchVersion;
    this.searchRecheckBusy=true;
    this.api.searchContent(this.teamId,this.kind,query).subscribe({
      next:results=>{
        if(generation!==this.generation||searchVersion!==this.searchVersion||!this.searchActive||this.accessRevoked)return;
        this.searchResults=results;
        for(const key of Object.keys(this.previews)){
          const [id,index]=key.split(':').map(Number);
          // A result disappearing from the search does not revoke a still-visible,
          // authorized attachment in a separately paginated feed page.
          if(this.currentAttachment(id,index))continue;
          URL.revokeObjectURL(this.previews[key].url);
          delete this.previews[key];
          const previewPosition=this.previewOrder.indexOf(key);
          if(previewPosition!==-1)this.previewOrder.splice(previewPosition,1);
        }
        this.loadReactions(results);
      },
      error:failure=>{
        if(generation===this.generation&&searchVersion===this.searchVersion){
          if(!this.blockUnavailable(failure))
            this.syncError=appTranslate('Não foi possível atualizar os resultados da pesquisa.');
        }
      }
    }).add(()=>{if(generation===this.generation)this.searchRecheckBusy=false;});
  }

  search():void {
    const query=this.searchTerm.trim();
    if(query.length<2 || query.length>80 || this.searching)return;
    const version=++this.searchVersion;
    const generation=this.generation;
    this.searchOpen=true;this.searching=true;this.searchActive=true;this.error='';
    this.api.searchContent(this.teamId,this.kind,query).subscribe({
      next:results=>{
        if(version===this.searchVersion && generation===this.generation&&!this.accessRevoked){this.searchResults=results;this.loadReactions(results);}
      },
      error:failure=>{
        if(version===this.searchVersion && generation===this.generation&&!this.blockUnavailable(failure))
          this.error=appTranslate('Não foi possível pesquisar as mensagens.');
      }
    }).add(()=>{if(version===this.searchVersion)this.searching=false;});
  }
  onSearchTermChanged():void {
    this.clearSearch();
  }
  clearSearch():void {
    this.searchVersion++;this.searchActive=false;this.searching=false;this.searchResults=[];
  }

  cancelReply():void {
    if(this.sending||this.replyTargetId===null)return;
    if(this.kind==='feed'){
      this.feedCommentDrafts.set(this.replyTargetId,{draft:this.draft,files:this.files});
      this.draft=this.feedRootDraft;this.files=this.feedRootFiles;
      this.feedRootDraft='';this.feedRootFiles=[];
    }
    this.replyTargetId=null;
  }
  jumpToReply(id:number|null):void {
    if(id===null)return;
    const pane=this.historyPane?.nativeElement;
    if(!pane)return;
    const target=Array.from(pane.querySelectorAll<HTMLElement>('[data-team-message-id]'))
      .find(element=>element.dataset['teamMessageId']===String(id));
    if(target){target.scrollIntoView({block:'nearest',behavior:'smooth'});target.focus({preventScroll:true});}
    else this.error=appTranslate('A mensagem original já não está no histórico carregado.');
  }
  reply(entry:TeamContentEntry):void {
    if(entry.deleted||this.sending)return;
    if(this.kind==='feed')this.collapsedFeedPosts.delete(entry.id);
    if(this.replyTargetId===entry.id){this.cancelReply();return;}
    if(this.kind==='feed'){
      if(this.replyTargetId===null){
        this.feedRootDraft=this.draft;this.feedRootFiles=this.files;
      }else{
        this.feedCommentDrafts.set(this.replyTargetId,{draft:this.draft,files:this.files});
      }
      const restored=this.feedCommentDrafts.get(entry.id);
      this.draft=restored?.draft||'';this.files=restored?.files||[];
    }
    this.replyTargetId=entry.id;
    // The reply composer stays in the same conversation, as in unified messages.
    // Render the inline feed composer before focusing it.
    const generation=this.generation;
    setTimeout(() => {
      if(generation===this.generation && !this.accessRevoked && this.replyTargetId===entry.id)
        this.teamComposerInput?.nativeElement.focus({preventScroll:true});
    }, 0);
  }
  beginEdit(entry:TeamContentEntry):void {
    if(entry.deleted || !entry.canEdit)return;
    this.editingId=entry.id;this.editingDraft=entry.body;this.error='';
  }
  saveEdit(entry:TeamContentEntry):void {
    const body=this.editingDraft.trim();
    if(this.sending || !entry.canEdit || !body)return;
    this.invalidatePendingRead();
    this.sending=true;this.error='';
    const version=this.generation;
    this.api.editContent(this.teamId,this.kind,entry.id,body).subscribe({
      next:updated=>{
        if(version!==this.generation||this.accessRevoked)return;
        this.items=this.items.map(item=>item.id===updated.id?updated:item);
        this.olderEntries=this.olderEntries.map(item=>item.id===updated.id?updated:item);
        if(this.kind==='feed')this.feedCombined=[...this.olderEntries,...this.items];
        this.searchResults=this.searchResults.map(item=>item.id===updated.id?updated:item);
        this.editingId=null;
      },
      error:failure=>{if(version===this.generation){
        // Editing a concurrently deleted message returns 409 too. Only the
        // authenticated history read can decide if the chat was disabled.
        if(failure instanceof HttpErrorResponse&&failure.status===409)
          this.error=appTranslate('Esta mensagem pode ter sido eliminada. A verificar o histórico.');
        else if(!this.blockUnavailable(failure))
          this.error=appTranslate('Edição não confirmada. Consulta o histórico antes de repetir.');
      }}
    }).add(()=>{if(version===this.generation){this.sending=false;this.read(true);}});
  }
  remove(entry:TeamContentEntry):void {
    if(this.sending || !entry.canManage || entry.deleted)return;
    void this.appDialog.confirm(appTranslate('Eliminar esta mensagem da equipa?'),{confirmLabel:'Eliminar',danger:true}).then(ok=>{if(ok)this.removeConfirmed(entry);});
  }

  private removeConfirmed(entry:TeamContentEntry):void {
    if(this.sending || !entry.canManage || entry.deleted)return;
    this.invalidatePendingRead();
    this.sending=true;this.error='';
    const version=this.generation;
    this.api.deleteContent(this.teamId,this.kind,entry.id).subscribe({
      next:()=>{
        if(version!==this.generation||this.accessRevoked)return;
        const tombstone=(item:TeamContentEntry):TeamContentEntry=>item.id===entry.id
          ?{...item,body:'',deleted:true,attachments:[]}:item;
        this.items=this.items.map(tombstone);
        this.olderEntries=this.olderEntries.map(tombstone);
        if(this.kind==='feed')this.feedCombined=[...this.olderEntries,...this.items];
        this.searchResults=this.searchResults.map(tombstone);
        // An attachment preview must not remain on screen after removal.
        for(const key of Object.keys(this.previews)){
          if(!key.startsWith(entry.id+':'))continue;
          URL.revokeObjectURL(this.previews[key].url);
          delete this.previews[key];
          const index=this.previewOrder.indexOf(key);
          if(index!==-1)this.previewOrder.splice(index,1);
        }
      },
      error:failure=>{if(version===this.generation){
        if(failure instanceof HttpErrorResponse&&failure.status===409)
          this.error=appTranslate('A mensagem já pode ter sido eliminada. A verificar o histórico.');
        else if(!this.blockUnavailable(failure))
          this.error=appTranslate('Eliminação não confirmada. Consulta o histórico antes de repetir.');
      }}
    }).add(()=>{if(version===this.generation){this.sending=false;this.read(true);}});
  }

  ngOnDestroy():void {if(this.mentionTimer)clearTimeout(this.mentionTimer);this.mentionVersion++;this.generation++;this.attachmentProbeVersion++;this.invalidatePendingRead();this.releaseSelectedFiles();this.clearPreviews();this.subscriptions.unsubscribe();}
}
