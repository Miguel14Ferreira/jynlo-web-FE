import { pickText } from '../../i18n/i18n.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, ViewChild, inject } from '@angular/core';
import { firstValueFrom, interval, Subscription, timeout, finalize, Subject, takeUntil } from 'rxjs';
import { Room, RoomEvent, RemoteTrack, Track } from 'livekit-client';
import { I18nService, appTranslate } from '../../i18n/i18n.service';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';
import { PersonalLiveEvent, PersonalLiveService, PersonalLiveChatMessage,
  PersonalLiveControls, PersonalLiveGuestRequest, PersonalLiveExtras, PersonalLiveScore, LIVE_REACTIONS } from '../../services/personal-live.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector:'app-personal-live-room',
  standalone:true,
  imports:[TranslatePipe, CommonModule,FormsModule],
  template:`
    <section class="personal-live" [attr.aria-label]="tr('Transmissão pessoal','Personal broadcast')">
      <header>
        <div><strong><span class="live-dot">●</span> {{event.title}}</strong>
          <small>{{tr('Direto de','Live by')}} @{{event.username}} · {{participantCount}} {{tr('participantes','participants')}}</small></div>
        <button type="button" class="close" [disabled]="ending"
          (click)="event.canManage ? requestEnd() : leave()"
          [attr.aria-label]="event.canManage ? tr('Terminar direto','End live') : tr('Sair do direto','Leave live')">×</button>
      </header>
      @if (error) {<p role="alert">{{error}}</p>}
      @if (connecting) {<p role="status">{{ tr(connectionStatus, 'Connecting to the stream…') }}</p>}
      @if (!connecting && room && !reconnecting) {
        <p class="live-connection-status" role="status">● {{tr('Transmissão ligada','Stream connected')}}</p>
      }
      @if (reconnecting) {
        <p class="live-reconnection-status" role="status">{{tr('A recuperar a ligação ao direto… Os controlos ficam temporariamente indisponíveis.','Reconnecting to the stream… Controls are temporarily unavailable.')}}</p>
      }
      @if (switchingRole) {
        <p class="live-reconnection-status" role="status">{{tr('A atualizar a participação no direto…','Updating your live role…')}}</p>
      }
      <div class="live-toolbar" [attr.aria-label]="tr('Ações da transmissão','Broadcast actions')">
        <button type="button" class="live-tool-icon" [title]="tr('Partilhar direto','Share live')" [attr.aria-label]="tr('Partilhar direto','Share live')"  (click)="shareLive()" [disabled]="closing || ending"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5"/><path d="M5 13v7h14v-7"/></svg></button>
        <button type="button" class="live-tool-icon" [title]="tr('Ampliar vídeo','Fullscreen video')" [attr.aria-label]="tr('Ampliar vídeo','Fullscreen video')"  (click)="toggleFullscreen()" [disabled]="!room"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg></button>
        <button type="button" class="live-tool-icon" [title]="tr('Ocupar tela','Theater mode')" [attr.aria-label]="tr('Ocupar tela','Theater mode')"  [attr.aria-pressed]="theaterMode"
          (click)="theaterMode=!theaterMode"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8h8v8H8z"/></svg></button>
        <button type="button" class="live-tool-icon" [title]="tr('Mostrar ou esconder chat','Toggle chat')" [attr.aria-label]="tr('Mostrar ou esconder chat','Toggle chat')"  [attr.aria-expanded]="chatVisible" aria-controls="personal-live-chat"
          (click)="chatVisible=!chatVisible"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M14 4v16M6 8h5m-5 4h5"/></svg></button>
        @if (audioBlocked) {
          <button type="button" (click)="enableAudio()" [disabled]="!room">
            {{ 'Ativar som da transmissão' | t }}
          </button>
        }
        @if (shareFeedback) { <span role="status">{{shareFeedback}}</span> }
      </div>
      <div class="personal-live-layout" [class.live-layout-theater]="theaterMode"
           [class.live-layout-no-chat]="!chatVisible">
        <div class="live-stage-container">
          <div #stageWrap class="live-stage-wrap">
          <div #stage class="personal-live-stage" [attr.aria-label]="tr('Vídeo da transmissão','Broadcast video')">
            @if (!videoTiles) {
              <div class="live-stage-empty" role="status">
                <strong>{{tr('À espera da imagem…','Waiting for video…')}}</strong>
                <span>{{role === 'VIEWER' ? tr('O vídeo aparece quando o apresentador ligar a câmara.','Video appears when the host enables their camera.') : tr('Liga a câmara para começares a transmitir vídeo.','Enable your camera to start broadcasting video.')}}</span>
              </div>
            }
          </div>
          <!-- Over the video: AO VIVO, how many are watching, the score and floating reactions. -->
          <div class="live-overlay-top">
            <span class="live-pill">{{ 'AO VIVO' | t }}</span>
            @if (extras) { <span class="live-viewers" [attr.aria-label]="tr('Pessoas a ver','People watching')">👁 {{extras.viewers}}</span> }
          </div>
          @if (extras?.score; as score) {
            <div class="live-scoreboard" [attr.aria-label]="tr('Resultado ao vivo','Live score')">
              <span>{{score.nameA}}</span><strong>{{score.a}} - {{score.b}}</strong><span>{{score.nameB}}</span>
            </div>
          }
          <div class="live-floating" aria-hidden="true">
            @for (item of floating; track item.key) {
              <span class="live-float" [style.right.px]="12+(item.key*13 % 30)" [style.--drift]="((item.key*37 % 40)-20)+'px'">{{item.emoji}}</span>
            }
          </div>
          <div class="live-reaction-bar" [attr.aria-label]="tr('Reações','Reactions')">
            @for (emoji of reactions; track emoji) {
              <button type="button" (click)="react(emoji)" [attr.aria-label]="tr('Reagir com','React with')+' '+emoji">{{emoji}}</button>
            }
          </div>
          </div>
          <div class="live-stage-info">
            <span>● {{participantCount}} {{participantCount === 1 ? tr('pessoa na sala','person in room') : tr('pessoas na sala','people in room')}}</span>
            @if (role==='GUEST') { <strong>{{ 'Estás como convidado' | t }}</strong> }
          </div>
        </div>
        @if (chatVisible) {
        <aside id="personal-live-chat" class="live-chat" [attr.aria-label]="tr('Chat da transmissão em direto','Live stream chat')">
          <header><strong>{{tr('Chat em direto','Live chat')}}</strong>
            <small>{{messages.length}} {{tr('mensagens recentes','recent messages')}}</small></header>
          @if (controls && !controls.chatEnabled) {
            <p class="chat-notice" role="status">{{tr('O apresentador desativou as mensagens dos espectadores.','The host has disabled viewer messages.')}}</p>
          }
          @if (controls?.mutedByHost) {
            <p class="chat-notice" role="status">{{tr('O apresentador silenciou as tuas mensagens.','The host has muted your messages.')}}</p>
          }
          <div #chatHistory class="live-chat-history" aria-live="polite" [attr.aria-label]="'Mensagens recentes do direto' | t">
            @for (message of messages; track message.id) {
              <div class="live-chat-message">
                <strong>@{{message.username}}</strong>
                <span>{{message.message}}</span>
                <time [attr.datetime]="message.createdAt" [title]="message.createdAt | date:'medium'">
                  {{message.createdAt | date:('HH:mm' | t)}}
                </time>
                @if (event.canManage && message.username.toLowerCase() !== event.username.toLowerCase()) {
                  <button type="button" [disabled]="moderationBusy"
                    (click)="toggleViewerMute(message.username,!isViewerMuted(message.username))">
                    {{isViewerMuted(message.username)?tr('Permitir','Unmute'):tr('Silenciar','Mute')}}
                  </button>
                }
              </div>
            }
            @if (!messages.length) { <p>{{tr('As mensagens vão aparecer aqui.','Messages will appear here.')}}</p> }
          </div>
          @if (emojiPickerOpen) {
            <div class="live-emoji-picker" [attr.aria-label]="tr('Emojis para o chat','Chat emojis')">
              @for (emoji of chatEmojis; track emoji) {
                <button type="button" (click)="appendEmoji(emoji)" [attr.aria-label]="tr('Inserir','Insert') + ' ' + emoji">
                  {{emoji}}
                </button>
              }
            </div>
          }
          @if (chatSendError) { <p class="chat-notice" role="alert">{{chatSendError}}</p> }
          <form class="live-chat-input" (ngSubmit)="sendMessage()">
            <button type="button" class="live-emoji-toggle" [attr.aria-label]="tr('Escolher emoji','Choose emoji')"
              [attr.aria-expanded]="emojiPickerOpen" (click)="emojiPickerOpen=!emojiPickerOpen">☺</button>
            <textarea name="liveMessage" [(ngModel)]="draft" maxlength="500" rows="2"
              [placeholder]="tr('Escrever mensagem…','Write a message…')" [attr.aria-label]="tr('Mensagem para o direto','Live chat message')"
              (focus)="onChatFocus()" (keydown.enter)="onChatEnter($event)" [disabled]="!room || connecting || reconnecting || switchingRole ||
                (!event.canManage && (controls?.chatEnabled === false || !!controls?.mutedByHost))"></textarea>
            <button type="submit" [disabled]="!room || connecting || reconnecting || switchingRole ||
              sending || !draft.trim() ||
              (!event.canManage && (controls?.chatEnabled === false || !!controls?.mutedByHost))" class="live-send-icon" [title]="tr('Enviar mensagem','Send message')" [attr.aria-label]="tr('Enviar mensagem','Send message')">➤</button>
          </form>
          @if (!event.canManage) {
            <div class="live-guest-request">
              @if (controls?.requestStatus === 'PENDING') {
                <p>{{tr('Pedido para participar enviado. Aguarda a aprovação.','Your request was sent. Await host approval.')}}</p>
              } @else if (controls?.isGuest) {
                <p>{{tr('Pedido aprovado! Liga a câmara e/ou o microfone quando estiveres preparado.','Request approved! Enable your camera or microphone when ready.')}}</p>
              } @else {
                <button type="button" [disabled]="moderationBusy || !room || connecting || reconnecting"
                  (click)="requestGuest()">{{tr('Pedir para entrar no direto','Request to join live')}}</button>
              }
            </div>
          }
          @if (event.canManage && controls) {
            <div class="live-moderation">
              <button type="button" [disabled]="moderationBusy"
                (click)="toggleChat()">{{controls.chatEnabled?tr('Desativar chat','Disable chat'):tr('Ativar chat','Enable chat')}}</button>
              <div class="live-score-editor" [attr.aria-label]="tr('Resultado ao vivo','Live score')">
                <strong>{{ 'Resultado ao vivo' | t }}</strong>
                <div class="live-score-names">
                  <input [(ngModel)]="scoreDraft.nameA" name="scoreNameA" maxlength="24" [placeholder]="tr('Equipa A','Team A')">
                  <input [(ngModel)]="scoreDraft.nameB" name="scoreNameB" maxlength="24" [placeholder]="tr('Equipa B','Team B')">
                </div>
                @if (extras?.score) {
                  <div class="live-score-buttons">
                    <button type="button" (click)="bump('a',1)">+1 {{extras!.score!.nameA}}</button>
                    <button type="button" (click)="bump('b',1)">+1 {{extras!.score!.nameB}}</button>
                    <button type="button" (click)="bump('a',-1)">−1 {{extras!.score!.nameA}}</button>
                    <button type="button" (click)="bump('b',-1)">−1 {{extras!.score!.nameB}}</button>
                  </div>
                  <button type="button" (click)="saveScore(null)">{{ 'Esconder o resultado' | t }}</button>
                } @else {
                  <button type="button" (click)="showScore()">{{ 'Mostrar o resultado' | t }}</button>
                }
              </div>
              @for (request of controls.pendingRequests;track request.id) {
                <div class="live-guest-row">
                  <span>@{{request.username}} {{tr('quer participar','wants to join')}}</span>
                  <button type="button" [disabled]="moderationBusy" (click)="decideGuest(request,true)">{{tr('Aceitar','Accept')}}</button>
                  <button type="button" [disabled]="moderationBusy" (click)="decideGuest(request,false)">{{tr('Recusar','Decline')}}</button>
                </div>
              }
              @if (controls.guestUsername) {
                <div class="live-guest-row">
                  <span>{{tr('Convidado','Guest')}}: @{{controls.guestUsername}}</span>
                  <button type="button" [disabled]="moderationBusy" (click)="removeGuest()">{{tr('Retirar do direto','Remove guest')}}</button>
                </div>
              }
            </div>
          }
        </aside>
        }
      </div>
      @if (event.canManage || role==='GUEST') {
        <footer [attr.aria-label]="'Controlos do direto' | t">
          <button type="button" [disabled]="!room || connecting || reconnecting || deviceBusy"
            [attr.aria-pressed]="micOn" (click)="toggleMic()" class="live-device-icon" [class.live-device-off]="!micOn" [title]="micOn ? tr('Silenciar microfone','Mute microphone') : tr('Ligar microfone','Enable microphone')" [attr.aria-label]="micOn ? tr('Silenciar microfone','Mute microphone') : tr('Ligar microfone','Enable microphone')"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5m-4 0h8"/>@if (!micOn) {<path d="M3 3l18 18" stroke-width="2.2"/>}</svg></button>
          <button type="button" [disabled]="!room || connecting || reconnecting || deviceBusy"
            [attr.aria-pressed]="cameraOn" (click)="toggleCamera()" class="live-device-icon" [class.live-device-off]="!cameraOn" [title]="cameraOn ? tr('Desligar câmara','Turn off camera') : tr('Ligar câmara','Enable camera')" [attr.aria-label]="cameraOn ? tr('Desligar câmara','Turn off camera') : tr('Ligar câmara','Enable camera')"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="14" height="12" rx="2"/><path d="m17 10 4-3v10l-4-3"/>@if (!cameraOn) {<path d="M3 3l18 18" stroke-width="2.2"/>}</svg></button>
          <button type="button" [disabled]="!room || connecting || reconnecting || deviceBusy"
            [attr.aria-pressed]="screenOn" (click)="toggleScreenShare()" class="live-device-icon" [class.live-device-active]="screenOn" [title]="screenOn ? tr('Parar partilha de ecrã','Stop screen share') : tr('Partilhar ecrã','Share screen')" [attr.aria-label]="screenOn ? tr('Parar partilha de ecrã','Stop screen share') : tr('Partilhar ecrã','Share screen')"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 22h8m-4-4v4"/></svg></button>
          @if (event.canManage) {
            <button type="button" class="end" [disabled]="ending"
              (click)="requestEnd()">{{ending ? tr('A terminar…','Ending…') : tr('Terminar direto','End live')}}</button>
          }
        </footer>
      }
      @if (!room && !connecting && error && !ended && !controlsUnavailable && !closing) {
        <button type="button" (click)="connect()">{{tr('Tentar novamente','Try again')}}</button>
      }
      @if (confirmingEnd) {
        <div class="live-confirm-backdrop" role="presentation">
          <section class="live-confirm-dialog" role="alertdialog" aria-modal="true"
            aria-labelledby="personal-live-end-title" aria-describedby="personal-live-end-desc">
            <h3 id="personal-live-end-title">{{tr('Terminar o direto?','End this live?')}}</h3>
            <p id="personal-live-end-desc">{{tr('A transmissão vai terminar para todos os espectadores e convidados.','This broadcast will end for all viewers and guests.')}}</p>
            <div class="live-confirm-actions">
              <button type="button" [disabled]="ending" (click)="confirmingEnd=false">{{ 'Continuar em direto' | t }}</button>
              <button type="button" class="end" [disabled]="ending"
                (click)="end()">{{ending ? ('A terminar…' | t) : ('Terminar para todos' | t)}}</button>
            </div>
          </section>
        </div>
      }
    </section>
  `,
  styles:[`
    .personal-live{display:grid;gap:.8rem;width:min(1650px,calc(100vw - 32px));max-width:100%;max-height:96dvh;
      padding:clamp(.7rem,1.6vw,1.25rem);border-radius:1rem;background:#0b1925;
      border:1px solid #2d5862;color:#f2fffc;overflow:auto;box-sizing:border-box}
    header{display:flex;align-items:flex-start;justify-content:space-between;gap:1rem}
    header div{display:grid;gap:.3rem}header small{color:#a7c6ce}
    .live-dot{color:#fb7185}.close{background:transparent;border:0;border-radius:0;
      color:#fff;font-size:1.6rem;cursor:pointer}
    .personal-live-layout{display:grid;grid-template-columns:minmax(0,1fr) clamp(320px,27vw,440px);
      gap:clamp(12px,1.2vw,20px);min-width:0;min-height:0}
    .personal-live-layout.live-layout-theater{grid-template-columns:minmax(0,1fr) clamp(260px,23vw,370px)}
    .personal-live-layout.live-layout-no-chat{grid-template-columns:minmax(0,1fr)}
    .live-layout-theater .personal-live-stage{min-height:clamp(370px,70dvh,790px)}
    .live-layout-no-chat .personal-live-stage{min-height:clamp(420px,78dvh,860px)}
    .live-layout-theater .live-chat{min-width:0}
    .live-stage-container{display:flex;flex-direction:column;gap:.5rem;min-width:0}
    .live-stage-wrap{position:relative;border-radius:.8rem;overflow:hidden}
    .live-stage-wrap:fullscreen{background:#020b14;display:grid}
    .live-stage-wrap:fullscreen .personal-live-stage{min-height:100dvh;border-radius:0}
    .live-overlay-top{position:absolute;top:12px;left:12px;display:flex;gap:8px;pointer-events:none}
    .live-pill{background:#e24b4a;color:#fff;font-weight:900;font-size:.75rem;letter-spacing:.04em;padding:4px 9px;border-radius:6px}
    .live-viewers{background:rgba(0,0,0,.5);color:#fff;font-weight:800;font-size:.75rem;padding:4px 9px;border-radius:6px}
    .live-scoreboard{position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:12px;
      background:rgba(0,0,0,.62);color:#fff;padding:7px 16px;border-radius:12px;font-weight:800;max-width:70%}
    .live-scoreboard span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:140px}
    .live-scoreboard strong{color:#5fe3c0;font-size:1.3rem}
    .live-floating{position:absolute;right:0;bottom:70px;width:90px;height:60%;pointer-events:none}
    .live-float{position:absolute;bottom:0;font-size:30px;animation:liveFloat 2.6s ease-out forwards}
    @keyframes liveFloat{0%{transform:translateY(0) scale(.6);opacity:1}15%{transform:translateY(-30px) scale(1.2)}
      75%{opacity:1}100%{transform:translate(var(--drift,0),-320px) scale(1);opacity:0}}
    .live-reaction-bar{position:absolute;right:12px;bottom:12px;display:flex;gap:6px}
    .live-reaction-bar button{width:40px;height:40px;border-radius:50%;border:0;background:rgba(0,0,0,.42);font-size:1.15rem;cursor:pointer;
      transition:transform .12s}
    .live-reaction-bar button:hover{transform:scale(1.15)}
    .live-score-editor{display:grid;gap:8px;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.12)}
    .live-score-names,.live-score-buttons{display:flex;gap:6px;flex-wrap:wrap}
    .live-score-names input{flex:1;min-width:0;padding:7px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.3);color:inherit}
    .personal-live-stage{min-height:clamp(350px,60dvh,760px);background:#020b14;border-radius:.8rem;
      display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));
      gap:8px;align-content:center;overflow:hidden;padding:8px;box-sizing:border-box}
    .personal-live-stage:fullscreen{align-content:center;padding:20px;background:#020b14}
    :host ::ng-deep .personal-live-stage .live-video-tile{min-width:0;position:relative;display:grid;
      place-items:center;overflow:hidden;background:#0a2531;border-radius:10px;min-height:180px}
    :host ::ng-deep .personal-live-stage .live-video-tile video{width:100%;height:100%;max-height:64dvh;
      object-fit:contain;display:block}
    /* Give a shared screen priority over face-camera tiles, Discord-style. */
    :host ::ng-deep .personal-live-stage .live-screen-tile{
      grid-column:1 / -1;min-height:clamp(240px,48dvh,650px);
      background:#020b14}
    :host ::ng-deep .personal-live-stage .live-screen-tile video{
      max-height:70dvh;object-fit:contain}
    :host ::ng-deep .personal-live-stage:fullscreen .live-screen-tile{
      min-height:75dvh}
    :host ::ng-deep .personal-live-stage .live-video-label{position:absolute;left:9px;bottom:9px;
      padding:5px 9px;border-radius:20px;background:#051b27d9;color:white;font-size:.76rem}
    .live-stage-empty{display:grid;gap:.5rem;text-align:center;justify-items:center;
      padding:2rem;color:#adc9cf}
    .live-stage-empty strong{color:#fff}
    .live-stage-info{display:flex;gap:.7rem;flex-wrap:wrap;align-items:center;
      font-size:.78rem;color:#9ecbd0}
    .live-stage-info strong{color:#5eead4}
    .live-toolbar{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
    .live-toolbar button{border:1px solid #376c73;background:#163943;color:#effffd;
      padding:.48rem .75rem;border-radius:.6rem;cursor:pointer;font:inherit;font-size:.82rem}
    .live-toolbar button:disabled{opacity:.5;cursor:not-allowed}
    .live-toolbar span{font-size:.79rem;color:#5eead4}
     .live-toolbar .live-tool-icon{min-width:44px;min-height:44px;font-size:1.3rem;padding:.35rem;display:grid;place-items:center}
    @media(min-width:761px) and (max-width:1100px){
      .personal-live-layout,.personal-live-layout.live-layout-theater{grid-template-columns:minmax(0,1fr) minmax(280px,32%)}
      .personal-live-stage,.live-chat{min-height:min(55dvh,570px)}
    }
    @media(max-width:760px){
      .personal-live{max-height:calc(100dvh - 12px);overflow-y:auto;overscroll-behavior:contain}
      .personal-live-layout,.personal-live-layout.live-layout-theater,.personal-live-layout.live-layout-no-chat{
        grid-template-columns:minmax(0,1fr)
      }
      .personal-live-stage,.live-chat{min-height:220px}
      .live-layout-theater .personal-live-stage,
      .live-layout-no-chat .personal-live-stage{min-height:min(52dvh,480px)}
      .live-chat{max-height:42dvh}
      .live-chat-history{max-height:22dvh}
      .live-chat{min-height:0}
      .live-chat-history{max-height:min(25dvh,220px)}
      .live-chat-input{position:sticky;bottom:0;z-index:2;padding:8px 0;
        background:#0b202b;scroll-margin-bottom:32px}
      .live-chat-input textarea{min-height:40px;font-size:16px}
    }
    footer{display:flex;flex-wrap:wrap;gap:.6rem}footer button{background:#184451;color:#fff;
      padding:.65rem;border:1px solid #47767e;border-radius:.6rem;cursor:pointer}
    footer .end{background:#932d42}footer button:disabled{opacity:.5;cursor:not-allowed}
    p[role="alert"]{color:#fecaca}.live-connection-status{color:#5eead4;margin:0;font-size:.82rem}
    .live-reconnection-status{color:#fde68a;margin:0;font-size:.85rem}
    footer .live-device-icon{width:46px;height:46px;display:grid;place-items:center;font-size:1.3rem;padding:.4rem}
    /* Switched off: light button with a slashed icon, so the person streaming sees it at a glance. */
    footer .live-device-icon.live-device-off{background:#fff;color:#c43a3a;border-color:#fff}
    footer .live-device-icon.live-device-active{background:#5fe3c0;color:#04161e;border-color:#5fe3c0}
     .live-chat{min-width:0;min-height:clamp(350px,60dvh,760px);display:flex;flex-direction:column;gap:9px;
      border:1px solid #285c66;border-radius:10px;padding:10px;background:#0b202b}
    .live-chat header{align-items:center;flex-wrap:wrap}
    .live-chat-history{display:grid;align-content:start;gap:9px;min-height:0;flex:1 1 auto;
      max-height:min(57dvh,680px);overflow:auto;overflow-wrap:anywhere}
    .live-chat-message{display:flex;flex-wrap:wrap;align-items:baseline;gap:5px;font-size:.79rem}
    .live-chat-message strong{color:#64dfcb}
    .live-chat-message time{color:#8caeb6;font-size:.68rem;margin-left:auto}
    .live-chat-message button{border:0;
      color:#ffb9c5;background:transparent;cursor:pointer;font-size:.72rem}
    .live-chat-input{display:flex;gap:8px;scroll-margin-bottom:24px;margin-top:auto;align-items:stretch}
    .live-chat-input textarea{min-height:44px;font-size:16px}
    .live-chat-input button{min-width:44px;min-height:44px}
    .live-chat-input .live-emoji-toggle{min-width:42px;min-height:44px;font-size:1.3rem;
      background:#123842;border:1px solid #398f88;border-radius:8px;color:#f0fffc}
    .live-emoji-picker{display:grid;grid-template-columns:repeat(auto-fill,minmax(34px,1fr));max-height:180px;overflow-y:auto;gap:5px;padding:8px;
      background:#0b303b;border:1px solid #398f88;border-radius:10px}
    .live-emoji-picker button{font-size:1.25rem;border:0;border-radius:7px;
      background:transparent;cursor:pointer;padding:6px}
    .live-emoji-picker button:hover,.live-emoji-picker button:focus-visible{background:#24616a}
    .live-chat-input textarea{flex:1;min-width:0;max-height:140px;resize:vertical;line-height:1.4;box-sizing:border-box;
      border:1px solid #437783;border-radius:7px;padding:8px;background:#092a36;color:#fff}
    .live-chat-input .live-send-icon{min-width:44px;font-size:1.2rem}
     .live-chat-input button,.live-moderation button,.live-guest-request button{
      border:1px solid #398f88;border-radius:7px;padding:6px 9px;
      background:#15504d;color:white;cursor:pointer;font-size:.79rem}
    .live-chat button:disabled{opacity:.55;cursor:not-allowed}
    .live-chat .chat-notice{font-size:.76rem;color:#ffd9ad;margin:0}
    .live-guest-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;
      border-top:1px solid #41616b;padding-top:7px}
    .live-guest-row span{flex:1 1 100%;font-size:.78rem}
    .live-moderation,.live-guest-request{display:grid;gap:8px}
    .slow-mode-control{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:.8rem}
    .slow-mode-control select{min-width:120px;color:#eefefa;background:#123842;border:1px solid #398f88;
      border-radius:7px;padding:8px;cursor:pointer}
    .live-guest-request p{font-size:.78rem;color:#7fe8d7}
    .live-confirm-backdrop{position:fixed;inset:0;background:rgba(0,5,12,.78);
      z-index:4000;display:grid;place-items:center;padding:1rem}
    .live-confirm-dialog{background:#0b2631;border:1px solid #47767e;color:#f2fffc;
      padding:1.3rem;border-radius:1rem;width:min(420px,100%);
      box-shadow:0 18px 65px rgba(0,0,0,.6);box-sizing:border-box}
    .live-confirm-dialog h3{margin:0 0 .75rem;font-size:1.15rem}
    .live-confirm-dialog p{color:#c4d7dc;line-height:1.5}
    .live-confirm-actions{display:flex;gap:.6rem;justify-content:flex-end;flex-wrap:wrap}
    .live-confirm-actions button{background:#184451;color:#fff;border:1px solid #47767e;
      border-radius:.6rem;padding:.65rem .85rem;cursor:pointer}
    .live-confirm-actions .end{background:#932d42}
    .live-confirm-actions button:disabled{opacity:.5}


    /* Wide-screen LIVE theater: larger stream while preserving optional chat. */
    .personal-live{width:min(1780px,calc(100vw - 24px));border-color:#398a83;
      background:linear-gradient(145deg,#092a37,#061a28 68%);box-shadow:0 24px 65px #0005}
    .personal-live-layout{grid-template-columns:minmax(0,1fr) clamp(300px,24vw,410px)}
    .personal-live-layout.live-layout-theater{grid-template-columns:minmax(0,1fr) clamp(260px,20vw,340px)}
    .personal-live-stage{min-height:clamp(410px,67dvh,900px)}
    .live-layout-theater .personal-live-stage{min-height:clamp(470px,75dvh,950px)}
    .live-layout-no-chat .personal-live-stage{min-height:clamp(500px,82dvh,980px)}
    .personal-live :is(button,textarea,select):focus-visible{outline:3px solid #79f5d6;outline-offset:3px}
    .personal-live :is(header,footer,.live-toolbar){min-width:0}
    .personal-live header strong{overflow-wrap:anywhere}
    .live-chat{border-color:#367b7a;background:linear-gradient(155deg,#0c3340,#082530)}
    .live-chat-history{scrollbar-width:thin;overscroll-behavior:contain}
    .live-toolbar button:not(:disabled):hover,.live-chat button:not(:disabled):hover{border-color:#79f5d6}
    @media(max-width:1100px) and (min-width:761px){
      .personal-live-layout,.personal-live-layout.live-layout-theater{grid-template-columns:minmax(0,1fr) minmax(260px,30%)}
      .personal-live-stage,.live-layout-theater .personal-live-stage{min-height:min(65dvh,690px)}
    }
    @media(max-width:760px){
      .personal-live{width:100%;max-width:100%;border-radius:14px;padding:.75rem}
      .personal-live-layout,.personal-live-layout.live-layout-theater,.personal-live-layout.live-layout-no-chat{grid-template-columns:minmax(0,1fr)}
      .personal-live-stage,.live-layout-theater .personal-live-stage,.live-layout-no-chat .personal-live-stage{min-height:min(52dvh,490px)}
      .live-chat{min-height:0;max-height:42dvh}
      .live-chat-history{max-height:23dvh}
      .live-toolbar{gap:.4rem}
    }
    @media(prefers-reduced-motion:reduce){.personal-live *, .personal-live *::before, .personal-live *::after{transition:none;animation:none}}

  `]
})
export class PersonalLiveRoomComponent implements OnInit, OnDestroy {
  @Input({required:true}) event!:PersonalLiveEvent;
  @Output() closed=new EventEmitter<'LEFT'|'ENDED'>();
  @ViewChild('stage') stage?:ElementRef<HTMLElement>;
  @ViewChild('stageWrap') stageWrap?:ElementRef<HTMLElement>;
  // Viewers, floating reactions and the scoreboard: polled every 2 seconds while watching.
  readonly reactions=LIVE_REACTIONS;
  extras:PersonalLiveExtras|null=null;
  floating:{key:number;emoji:string}[]=[];
  scoreDraft:PersonalLiveScore={nameA:'',nameB:'',a:0,b:0};
  private extrasPoll?:Subscription;
  private readonly seenReactions=new Set<number>();
  private localReactionKey=-1;
  private addFloating(emoji:string,key:number):void {
    this.floating=[...this.floating.slice(-14),{key,emoji}];
    setTimeout(()=>{this.floating=this.floating.filter(item=>item.key!==key);this.cdr.markForCheck();},2800);
  }
  refreshExtras():void {
    if(!this.event||(typeof document!=='undefined'&&document.hidden))return;
    this.service.extras(this.event.id).subscribe({next:value=>{
      this.extras=value;
      for(const reaction of value.reactions){
        if(this.seenReactions.has(reaction.id))continue;
        this.seenReactions.add(reaction.id);this.addFloating(reaction.emoji,reaction.id);
      }
      this.cdr.markForCheck();
    },error:()=>{}});
  }
  react(emoji:string):void {
    if(!this.event)return;
    this.addFloating(emoji,this.localReactionKey--);
    this.service.react(this.event.id,emoji).subscribe({next:r=>this.seenReactions.add(r.id),error:()=>{}});
  }
  saveScore(next:PersonalLiveScore|null):void {
    if(!this.event?.canManage)return;
    this.service.setScore(this.event.id,next).subscribe({
      next:value=>{this.extras=this.extras?{...this.extras,score:value??null}:this.extras;this.cdr.markForCheck();},
      error:()=>{this.error=appTranslate('Não foi possível atualizar o resultado.');this.cdr.markForCheck();}});
  }
  showScore():void {
    this.saveScore({nameA:this.scoreDraft.nameA.trim()||appTranslate('Equipa A'),nameB:this.scoreDraft.nameB.trim()||appTranslate('Equipa B'),a:0,b:0});
  }
  bump(side:'a'|'b',delta:number):void {
    const base=this.extras?.score;if(!base)return;
    const nameA=this.scoreDraft.nameA.trim()||base.nameA,nameB=this.scoreDraft.nameB.trim()||base.nameB;
    this.saveScore({...base,nameA,nameB,[side]:Math.max(0,base[side]+delta)});
  }
  @ViewChild('chatHistory') chatHistory?:ElementRef<HTMLElement>;
  private readonly service=inject(PersonalLiveService);
  private readonly i18n=inject(I18nService);
  private readonly cdr=inject(ChangeDetectorRef);
  tr(pt:string,en:string):string{return pickText(pt,en);}
  private readonly realtime=inject(DirectChatRealtimeService);
  private readonly destroy$=new Subject<void>();
  closing=false;
  private heartbeats?:Subscription;
  private interactionPoll?:Subscription;
  private rejoining=false;
  switchingRole=false;
  private attached:HTMLMediaElement[]=[];
  private readonly trackOwners=new Map<HTMLMediaElement,string>();
  private lastMessageId:number|null=null;
  videoTiles=0;
  audioBlocked=false;
  shareFeedback='';
  room:Room|null=null;
  connecting=false;
  connectionStatus=appTranslate('A ligar à transmissão…');
  deviceBusy=false;
  reconnecting=false;
  ending=false;
  confirmingEnd=false;
  private heartbeatFailures=0;
  private heartbeatBusy=false;
  error='';
  cameraOn=false;
  micOn=false;
  screenOn=false;
  participantCount=0;
  private destroyed=false;
  private ended=false;
  messages:PersonalLiveChatMessage[]=[];
  controls:PersonalLiveControls|null=null;
  draft='';
  chatVisible=true;
  theaterMode=false;
  chatSendError='';
  emojiPickerOpen=false;
  readonly chatEmojis=['⚽','🔥','👏','❤️','😂','💪','🏆','😍','🙌','🎾','🏀','🎮','🥳','😀','😎','🤩','😊','😭','😮','😡','👍','👎','💚','💙','💯','🎉','⭐','🏅','🥇','🏐','🏓','🏸','🏃','🚴','🏊','🎯','👀','🤝','💥','🙏','🫶','🧡','💜'];
  onChatEnter(event: Event):void {
    const keyboard = event as KeyboardEvent;
    if(keyboard.shiftKey || keyboard.isComposing)return;
    event.preventDefault();
    this.sendMessage();
  }
  appendEmoji(emoji:string):void {
    if(!this.chatEmojis.includes(emoji) || this.draft.length+emoji.length>500)return;
    this.draft+=emoji;
    this.emojiPickerOpen=false;
  }
  role:'HOST'|'GUEST'|'VIEWER'='VIEWER';
  sending=false;
  moderationBusy=false;
  private optimisticMessageId=-1;
  private readonly confirmedWaitingForPoll=new Map<number,{message:PersonalLiveChatMessage,at:number}>();

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event:Event):void {
    if(!this.confirmingEnd || this.ending)return;
    event.preventDefault();
    this.confirmingEnd=false;
  }

  ngOnInit():void {
    void this.connect();
    this.refreshInteractions();
    // The authenticated chat socket signals newly committed changes.
    // Keep a slow HTTP recovery poll for reconnects or WebSocket outages.
    this.realtime.connect();
    this.realtime.personalLiveInvalidated$.pipe(takeUntil(this.destroy$))
      .subscribe(()=>this.refreshInteractions(true));
    this.interactionPoll=interval(15000).pipe(takeUntil(this.destroy$))
      .subscribe(()=>this.refreshInteractions());
    this.refreshExtras();
    this.extrasPoll=interval(2000).pipe(takeUntil(this.destroy$)).subscribe(()=>this.refreshExtras());
  }

  async connect(roleChange=false):Promise<void> {
    if (this.room || this.connecting || this.destroyed || this.closing ||
        (this.rejoining && !roleChange)) return;
    this.connecting=true;this.connectionStatus=appTranslate('A ligar à transmissão…');this.error='';
    let next:Room|null=null;
    try {
      const credentials=await firstValueFrom(this.service.join(this.event.id).pipe(timeout(12000)));
      if (this.destroyed || this.closing) return;
      next=new Room({adaptiveStream:true,dynacast:true});
      const activeRoom=next;
      activeRoom.on(RoomEvent.TrackSubscribed,(track:RemoteTrack,publication,participant)=>{
        if (this.room===activeRoom)
          this.attach(track,participant.name || participant.identity,false,participant.identity,
            publication.source===Track.Source.ScreenShare);
      });
      activeRoom.on(RoomEvent.TrackUnsubscribed,track=>{
        for (const element of track.detach()) {
          if(this.room===activeRoom)this.detachElement(element);
          else element.remove();
        }
      });
      activeRoom.on(RoomEvent.LocalTrackPublished,publication=>{
        if (this.room!==activeRoom || !publication.track)return;
        if(publication.source===Track.Source.Camera)
          this.attach(publication.track,'Tu',true);
        if(publication.source===Track.Source.ScreenShare) {
          this.screenOn=true;
          this.attach(publication.track,appTranslate('O teu ecrã'),true,undefined,true);
        }
      });
      activeRoom.on(RoomEvent.LocalTrackUnpublished,publication=>{
        if(publication.track)for(const el of publication.track.detach()){
          if(this.room===activeRoom)this.detachElement(el);
          else el.remove();
        }
        if(this.room===activeRoom){
          if(publication.source===Track.Source.ScreenShare)this.screenOn=false;
          if(publication.source===Track.Source.Camera)this.cameraOn=false;
          if(publication.source===Track.Source.Microphone)this.micOn=false;
        }
      });
      activeRoom.on(RoomEvent.Reconnecting,()=>{
        if(this.room===activeRoom&&!this.closing) {
          this.reconnecting=true;
          this.connectionStatus=appTranslate('A recuperar a ligação…');
        }
      });
      activeRoom.on(RoomEvent.Reconnected,()=>{
        if(this.room===activeRoom&&!this.closing) {
          this.reconnecting=false;
          this.countParticipants();
          this.syncLocalMedia(activeRoom);
          this.refreshInteractions();
        }
      });
      activeRoom.on(RoomEvent.ParticipantConnected,()=>{
        if(this.room===activeRoom){this.countParticipants();this.cdr.markForCheck();}
      });
      activeRoom.on(RoomEvent.ParticipantDisconnected,participant=>{
        if(this.room!==activeRoom)return;
        // LiveKit may disconnect a participant before TrackUnsubscribed arrives.
        // Remove any media owned by that identity so no frozen tile remains.
        for(const [element,owner] of this.trackOwners)
          if(owner===participant.identity)this.detachElement(element);
        this.countParticipants();
      });
      activeRoom.on(RoomEvent.Disconnected,()=>{
        if(this.room!==activeRoom || this.rejoining || this.destroyed || this.closing)return;
        void this.recoverDisconnectedRoom(activeRoom);
      });
      this.room=activeRoom;
      await activeRoom.connect(credentials.serverUrl,credentials.token);
      if (this.destroyed || this.closing || this.room!==activeRoom) {
        await activeRoom.disconnect();return;
      }
      this.countParticipants();
      this.role=credentials.role;
       this.cdr.markForCheck();
      this.reconnecting=false;
      this.connecting=false;
      if (credentials.role==='HOST' || credentials.role==='GUEST') {
        if (credentials.role==='HOST') {
          this.heartbeats?.unsubscribe();
          this.heartbeatFailures=0;
          this.heartbeatBusy=false;
          this.heartbeats=interval(20000).pipe(takeUntil(this.destroy$)).subscribe(()=>{
            if(this.heartbeatBusy||this.closing||this.destroyed||this.reconnecting)return;
            this.heartbeatBusy=true;
            this.service.heartbeat(this.event.id).pipe(
              timeout(10000),takeUntil(this.destroy$),
              finalize(()=>this.heartbeatBusy=false)
            ).subscribe({
              next:()=>{
                if(this.heartbeatFailures>0 && this.error.includes('servidor instável'))
                  this.error='';
                this.heartbeatFailures=0;
              },
              error:()=>{
                if(this.destroyed||this.closing||this.room!==activeRoom)return;
                this.heartbeatFailures++;
                // A failed HTTP heartbeat is not proof that the LiveKit stream
                // ended. Keep the host's media active and retry on the next tick.
                this.error=this.heartbeatFailures>=3
                  ? appTranslate('A ligação ao servidor continua instável. O direto mantém-se aberto enquanto recuperamos.')
                  : appTranslate('Ligação ao servidor instável. Vamos tentar novamente.');
              }
            });
          });
        }
        // A newly admitted guest must choose when to activate their devices.
        // Hosts retain the existing auto-start behaviour for their broadcasts.
        if (credentials.role==='HOST') {
          this.deviceBusy=true;
          try {
            await activeRoom.localParticipant.setCameraEnabled(true);
            if(this.room===activeRoom&&!this.destroyed&&!this.closing)this.cameraOn=true;
          } catch {
            this.error=appTranslate('Não foi possível ativar a câmara. Podes tentar novamente nos controlos.');
          }
          try {
            if(this.room===activeRoom&&!this.destroyed&&!this.closing) {
              await activeRoom.localParticipant.setMicrophoneEnabled(true);
              if(this.room===activeRoom&&!this.destroyed&&!this.closing)this.micOn=true;
            }
          } catch {
            this.error=appTranslate('Não foi possível ativar o microfone. Podes tentar novamente nos controlos.');
          } finally {
            if(this.room===activeRoom)this.deviceBusy=false;
          }
          if(this.room===activeRoom)this.syncLocalMedia(activeRoom);
        }
      }
    } catch(error:unknown) {
      if(next && this.room===next)await this.disconnectForRetry(next);
      else if(next)await next.disconnect().catch(()=>{});
      if(this.destroyed||this.closing)return;
      if(error instanceof HttpErrorResponse && (error.status===404 || error.status===410)){
        // A previously shared broadcast may already have ended by the time
        // the viewer joins. Do not advertise a retry or end it a second time.
        this.handleBroadcastEnded();
      } else {
        this.error=appTranslate('Não foi possível entrar no direto. Verifica a ligação e as permissões.');
      }
    } finally {this.connecting=false;this.cdr.markForCheck();}
  }
  private async recoverDisconnectedRoom(activeRoom:Room):Promise<void> {
    if(this.room!==activeRoom || this.destroyed || this.closing)return;
    const previousRole=this.role;
    this.error=appTranslate('A ligação ao direto foi interrompida. A verificar o estado da transmissão…');
    await this.disconnectForRetry(activeRoom);
    if(this.destroyed || this.closing)return;
    try {
      const state=await firstValueFrom(this.service.controls(this.event.id).pipe(timeout(10000)));
      if(this.destroyed || this.closing || this.room)return;
      this.controls=state;
      // A host may revoke a guest's publishing token, requiring a fresh
      // spectator token. Rejoin only on an actual role change, not on an outage.
      if(previousRole==='GUEST' && !state.isGuest){
        this.lastRoleChangeAt=Date.now();
        await this.connect();
      } else {
        this.error=appTranslate('A ligação ao direto foi interrompida. Podes tentar entrar novamente.');
      }
    } catch(error:unknown) {
      if(this.destroyed || this.closing || this.room)return;
      if(error instanceof HttpErrorResponse && (error.status===404 || error.status===410))
        this.handleBroadcastEnded();
      else this.error=appTranslate('A ligação ao direto foi interrompida. Podes tentar entrar novamente.');
    }
  }
  private handleBroadcastEnded():void {
    if(this.destroyed || this.closing || this.ended)return;
    this.ended=true;
    this.controlsUnavailable=true;
    this.error=appTranslate('Este direto terminou ou já não está disponível.');
    this.leave('ENDED');
  }
  private syncLocalMedia(activeRoom:Room):void {
    if(this.room!==activeRoom||this.destroyed||this.closing)return;
    const local=activeRoom.localParticipant;
    const camera=local.getTrackPublication(Track.Source.Camera);
    const microphone=local.getTrackPublication(Track.Source.Microphone);
    const screen=local.getTrackPublication(Track.Source.ScreenShare);
    this.cameraOn=!!camera && !camera.isMuted;
    this.micOn=!!microphone && !microphone.isMuted;
    this.screenOn=!!screen && !screen.isMuted;
  }
  private async disconnectForRetry(activeRoom:Room):Promise<void> {
    if(this.room!==activeRoom || this.destroyed || this.closing)return;
    // Invalidate the room immediately so old LiveKit events cannot affect
    // replacement media or permissions during an asynchronous disconnect.
    this.room=null;
    this.reconnecting=false;
    this.heartbeats?.unsubscribe();this.heartbeats=undefined;
    this.cameraOn=false;this.micOn=false;this.screenOn=false;
    this.deviceBusy=false;
    this.role='VIEWER';
    this.participantCount=0;
    for(const element of [...this.attached])this.detachElement(element);
    this.trackOwners.clear();
    await activeRoom.disconnect().catch(()=>{});
  }
  private messagesLoading=false;
  private controlsLoading=false;
  private refreshQueued=false;
  private controlsRevision=0;
  private controlsMutation=false;
  private lastRoleChangeAt=0;
  controlsUnavailable=false;

  refreshInteractions(fromSocket=false):void {
    if(this.destroyed||this.closing||this.controlsUnavailable)return;
    if(fromSocket && (this.messagesLoading || this.controlsLoading || this.controlsMutation)) {
      this.refreshQueued=true;
      return;
    }
    // Polling runs every three seconds, while a request may take ten.
    // Never overlap polls of the same resource: an older response could
    // otherwise overwrite fresh chat messages or guest permissions.
    if(!this.messagesLoading){
      this.messagesLoading=true;
      this.service.messages(this.event.id).pipe(
        timeout(10000),takeUntil(this.destroy$),finalize(()=>{
          this.messagesLoading=false;
          this.flushQueuedRefresh();
        })
      ).subscribe({
        next:entries=>{
          if(this.destroyed||this.closing)return;
          const history=this.chatHistory?.nativeElement;
          const nearBottom=!history || history.scrollHeight-history.scrollTop-history.clientHeight<80;
          const newest=entries.length?entries[entries.length-1].id:null;
          const changed=newest!==this.lastMessageId;
          // Retain pending local messages while the server is processing them.
          const pending=this.messages.filter(message=>message.id<0);
          const serverIds=new Set(entries.map(message=>message.id));
          const now=Date.now();
          // An eventually consistent GET may lag behind a successful POST.
          for(const [id,waiting] of this.confirmedWaitingForPoll){
            if(serverIds.has(id)||now-waiting.at>15000)this.confirmedWaitingForPoll.delete(id);
          }
          this.messages=[
            ...entries,
            ...Array.from(this.confirmedWaitingForPoll.values(),item=>item.message),
            ...pending
          ];
          this.lastMessageId=newest;
          // Preserve a viewer's scroll position while reading older messages.
          if(changed && nearBottom && history)
            requestAnimationFrame(()=>{
              if(!this.destroyed&&!this.closing && history.isConnected)
                history.scrollTop=history.scrollHeight;
            });
        },
        error:()=>{}
      });
    }
    if(!this.controlsLoading && !this.controlsMutation){
      const revision=this.controlsRevision;
      this.controlsLoading=true;
      this.service.controls(this.event.id).pipe(
        timeout(10000),takeUntil(this.destroy$),finalize(()=>{
          this.controlsLoading=false;
          this.flushQueuedRefresh();
        })
      ).subscribe({
        next:state=>{
          if(this.destroyed||this.closing||revision!==this.controlsRevision)return;
          this.controls=state;
          if(this.room && !this.connecting && !this.rejoining && !this.reconnecting &&
              ((state.isGuest && this.role==='VIEWER') ||
               (!state.isGuest && this.role==='GUEST'))) {
            // Avoid repeated token requests when the API and LiveKit briefly
            // disagree about the assigned guest role.
            const now=Date.now();
            if(now-this.lastRoleChangeAt>=5000){
              this.lastRoleChangeAt=now;
              void this.reconnectRole();
            }
          }
        },
        error:(error:unknown)=>{
          if(this.destroyed||this.closing)return;
          if(error instanceof HttpErrorResponse &&
             (error.status===404 || error.status===410)){
            // The broadcast was removed or has ended on the server.
            this.handleBroadcastEnded();
          }
          // Do not disconnect on transient network, auth or server failures.
        }
      });
    }
  }
  private flushQueuedRefresh():void {
    if (!this.refreshQueued || this.messagesLoading || this.controlsLoading ||
        this.controlsMutation || this.closing || this.destroyed) return;
    this.refreshQueued=false;
    this.refreshInteractions();
  }
  private async reconnectRole():Promise<void> {
    if(this.rejoining||this.destroyed||this.closing)return;
    this.lastRoleChangeAt=Date.now();
    this.rejoining=true;
    this.switchingRole=true;
    this.controlsRevision++;
    const current=this.room;
    try {
      // Wait for the old identity to leave LiveKit before joining with the
      // upgraded/downgraded token. Otherwise two connections may compete.
      if(current)await this.disconnectForRetry(current);
      if(!this.destroyed&&!this.closing)await this.connect(true);
    } finally {
      this.rejoining=false;
      this.switchingRole=false;
    }
  }
  isViewerMuted(username:string):boolean {
    return !!this.controls?.mutedUsernames.some(
      value=>value.toLowerCase()===username.toLowerCase());
  }
  onChatFocus():void {
    // Mobile virtual keyboards reduce the visual viewport. Keep the composer
    // in sight after focus without resetting the viewer's message history.
    requestAnimationFrame(()=>{
      if(this.destroyed||this.closing)return;
      const input=this.chatHistory?.nativeElement.parentElement?.querySelector('input[name="liveMessage"]');
      input?.scrollIntoView({block:'nearest',behavior:'smooth'});
    });
  }
  sendMessage():void {
    const content=this.draft.trim();
    if(!content||this.sending||!this.room||this.connecting||this.reconnecting||
       this.switchingRole||content.length>500||
       (!this.event.canManage && (this.controls?.chatEnabled === false || !!this.controls?.mutedByHost)))return;
    this.sending=true;this.chatSendError='';
    // Optimistic rendering makes the message visible immediately, without waiting
    // for the three-second polling cycle or the HTTP response.
    const temporaryId=this.optimisticMessageId--;
    this.messages=[...this.messages,{id:temporaryId,username:'Tu',
      message:content,createdAt:new Date().toISOString()}];
    this.draft='';
    this.service.sendMessage(this.event.id,content).pipe(timeout(10000),takeUntil(this.destroy$),
      finalize(()=>this.sending=false)).subscribe({
      next:confirmed=>{
        this.confirmedWaitingForPoll.set(confirmed.id,{message:confirmed,at:Date.now()});
        this.messages=this.messages.map(message=>message.id===temporaryId?confirmed:message)
          .filter((message,index,all)=>all.findIndex(item=>item.id===message.id)===index);
        this.refreshInteractions();
      },
      error:(error:unknown)=>{
        this.messages=this.messages.filter(message=>message.id!==temporaryId);
        if(!this.draft.trim())this.draft=content;
        this.chatSendError=error instanceof HttpErrorResponse && error.status===429
          ? appTranslate('Modo lento ativo. Aguarda antes de enviares outra mensagem.')
          : appTranslate('Não foi possível enviar. A mensagem foi mantida para tentares novamente.');
      }
    });
  }
  changeSlowMode(seconds:number):void {
    if(!this.event.canManage||!this.controls||this.moderationBusy)return;
    if(![0,5,10,30,60].includes(seconds))return;
    this.moderationBusy=true;this.controlsMutation=true;this.controlsRevision++;
    this.service.setSlowMode(this.event.id,seconds).pipe(timeout(10000),takeUntil(this.destroy$),
      finalize(()=>{
        this.moderationBusy=false;this.controlsMutation=false;this.refreshInteractions();
      })).subscribe({
      next:state=>this.controls=state,
      error:()=>this.error=appTranslate('Não foi possível alterar o modo lento do chat.')
    });
  }
  toggleChat():void {
    if(!this.event.canManage||!this.controls||this.moderationBusy)return;
    this.moderationBusy=true;this.controlsMutation=true;this.controlsRevision++;
    this.service.setChatEnabled(this.event.id,!this.controls.chatEnabled).pipe(timeout(10000),takeUntil(this.destroy$),
      finalize(()=>{
        this.moderationBusy=false;this.controlsMutation=false;this.refreshInteractions();
      })).subscribe({
      next:state=>this.controls=state,
      error:()=>this.error=appTranslate('Não foi possível alterar a moderação do chat.')
    });
  }
  toggleViewerMute(username:string,muted:boolean):void {
    if(!this.event.canManage||this.moderationBusy)return;
    this.moderationBusy=true;this.controlsMutation=true;this.controlsRevision++;
    this.service.muteViewer(this.event.id,username,muted).pipe(timeout(10000),takeUntil(this.destroy$),
      finalize(()=>{
        this.moderationBusy=false;this.controlsMutation=false;this.refreshInteractions();
      })).subscribe({
      next:state=>this.controls=state,
      error:()=>this.error=appTranslate('Não foi possível alterar o silêncio do espectador.')
    });
  }
  requestGuest():void {
    if(this.event.canManage||this.moderationBusy||!this.room||this.connecting||
       this.reconnecting||this.switchingRole||
       this.controls?.isGuest||this.controls?.requestStatus==='PENDING')return;
    this.moderationBusy=true;this.controlsMutation=true;this.controlsRevision++;
    this.service.requestToJoin(this.event.id).pipe(timeout(10000),takeUntil(this.destroy$),
      finalize(()=>{
        this.moderationBusy=false;this.controlsMutation=false;this.refreshInteractions();
      })).subscribe({
      next:()=>{},
      error:()=>this.error=appTranslate('Não foi possível enviar o pedido para participar.')
    });
  }
  decideGuest(request:PersonalLiveGuestRequest,approve:boolean):void {
    if(!this.event.canManage||this.moderationBusy)return;
    this.moderationBusy=true;this.controlsMutation=true;this.controlsRevision++;
    this.service.decideGuest(this.event.id,request.id,approve).pipe(timeout(10000),takeUntil(this.destroy$),
      finalize(()=>{
        this.moderationBusy=false;this.controlsMutation=false;this.refreshInteractions();
      })).subscribe({
      next:()=>{},
      error:()=>this.error=appTranslate('Não foi possível responder ao pedido.')
    });
  }
  removeGuest():void {
    if(!this.event.canManage||this.moderationBusy)return;
    this.moderationBusy=true;this.controlsMutation=true;this.controlsRevision++;
    this.service.removeGuest(this.event.id).pipe(timeout(10000),takeUntil(this.destroy$),
      finalize(()=>{
        this.moderationBusy=false;this.controlsMutation=false;this.refreshInteractions();
      })).subscribe({
      next:()=>{},
      error:()=>this.error=appTranslate('Não foi possível retirar o convidado.')
    });
  }

  private countParticipants():void {
    if(this.room)this.participantCount=this.room.remoteParticipants.size+1;
  }
  private detachElement(element:HTMLMediaElement):void {
    // Idempotent: both a disconnect and TrackUnsubscribed can report the same track.
    if(!this.attached.includes(element))return;
    this.trackOwners.delete(element);
    if(element instanceof HTMLVideoElement && element.parentElement?.classList.contains('live-video-tile')){
      element.parentElement.remove();
      this.videoTiles=Math.max(0,this.videoTiles-1);
    } else element.remove();
    this.attached=this.attached.filter(item=>item!==element);
    if(!this.attached.some(item=>item instanceof HTMLAudioElement))
      this.audioBlocked=false;
  }
  private attach(track:{attach:()=>HTMLMediaElement},label:string,isLocal:boolean,
    owner?:string,isScreen=false):void {
    const stage=this.stage?.nativeElement;
    if(!stage || this.destroyed || this.closing)return;
    const element=track.attach();
    element.autoplay=true;
    if(element instanceof HTMLVideoElement) {
      element.playsInline=true;
      // Audio is provided by separate LiveKit audio tracks; always mute video
      // elements so they can autoplay without browser audio restrictions.
      element.muted=true;
      const tile=document.createElement('div');
      tile.className=isScreen?'live-video-tile live-screen-tile':'live-video-tile';
      const name=document.createElement('span');
      name.className='live-video-label';
      name.textContent=isScreen
        ? (isLocal?appTranslate('O teu ecrã'):appTranslate('Ecrã de @{{user}}',{user:label.replace(/^@/,'')}))
        : (isLocal?label:'@'+label.replace(/^@/,''));
      tile.append(element,name);
      stage.appendChild(tile);
      this.attached.push(element);
      if(owner)this.trackOwners.set(element,owner);
      this.videoTiles++;
    } else if(element instanceof HTMLAudioElement && !isLocal) {
      element.style.display='none';
      stage.appendChild(element);
      this.attached.push(element);
      if(owner)this.trackOwners.set(element,owner);
      // Browsers can refuse automatic remote audio; offer a user-gesture retry.
      void element.play().catch(()=>{
        if(this.attached.includes(element) && !this.closing)this.audioBlocked=true;
      });
    } else element.remove();
  }
  async enableAudio():Promise<void> {
    const remoteAudio=this.attached.filter(
      (item):item is HTMLAudioElement=>item instanceof HTMLAudioElement
    );
    if(!remoteAudio.length){this.audioBlocked=false;return;}
    const results=await Promise.allSettled(remoteAudio.map(element=>element.play()));
    this.audioBlocked=results.some(result=>result.status==='rejected');
    if(this.audioBlocked)this.error=appTranslate('O navegador bloqueou o áudio. Verifica as permissões de som.');
    else if(this.error.includes('bloqueou o áudio'))this.error='';
  }
  async shareLive():Promise<void> {
    const url=new URL('/menu/feed',window.location.origin);
    url.searchParams.set('personalLive',String(this.event.id));
    try {
      if(typeof navigator.share==='function') {
        await navigator.share({title:this.event.title,url:url.href});
        this.shareFeedback='Direto partilhado.';
      } else {
        await navigator.clipboard.writeText(url.href);
        this.shareFeedback=appTranslate('Link do direto copiado.');
      }
    } catch(error) {
      if(error instanceof DOMException && error.name==='AbortError')return;
      this.shareFeedback=appTranslate('Não foi possível partilhar. Copia o endereço do direto.');
    }
  }
  async toggleFullscreen():Promise<void> {
    // The wrapper goes full screen so the AO VIVO badge, score and reactions stay over the video.
    const stage=this.stageWrap?.nativeElement??this.stage?.nativeElement;
    if(!stage)return;
    try {
      if(document.fullscreenElement)await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {this.error=appTranslate('Não foi possível ampliar o vídeo neste dispositivo.');}
  }
  async toggleScreenShare():Promise<void> {
    if(!this.room || this.connecting || this.reconnecting || this.rejoining || this.deviceBusy ||
       (this.role!=='HOST' && this.role!=='GUEST'))return;
    const activeRoom=this.room;
    this.deviceBusy=true;
    try {
      const enabled=!this.screenOn;
      await activeRoom.localParticipant.setScreenShareEnabled(enabled);
      if(this.room===activeRoom&&!this.destroyed&&!this.closing)this.syncLocalMedia(activeRoom);
    } catch {
      if(this.room===activeRoom&&!this.closing)
        this.error=appTranslate('Não foi possível partilhar o ecrã. Verifica as permissões do navegador.');
    } finally {if(this.room===activeRoom)this.deviceBusy=false;}
  }
  async toggleCamera():Promise<void> {
    // Guests accepted by the host may publish their own media, just like the host.
    if(!this.room || this.connecting || this.reconnecting || this.rejoining || this.deviceBusy ||
       (this.role!=='HOST' && this.role!=='GUEST'))return;
    const activeRoom=this.room;
    this.deviceBusy=true;
    try{
      const enabled=!this.cameraOn;
      await activeRoom.localParticipant.setCameraEnabled(enabled);
      if(this.room===activeRoom && !this.destroyed && !this.closing)this.syncLocalMedia(activeRoom);
    }catch{
      if(this.room===activeRoom)this.error=appTranslate('Não foi possível alterar a câmara.');
    }finally{if(this.room===activeRoom)this.deviceBusy=false;}
  }
  async toggleMic():Promise<void> {
    if(!this.room || this.connecting || this.reconnecting || this.rejoining || this.deviceBusy ||
       (this.role!=='HOST' && this.role!=='GUEST'))return;
    const activeRoom=this.room;
    this.deviceBusy=true;
    try{
      const enabled=!this.micOn;
      await activeRoom.localParticipant.setMicrophoneEnabled(enabled);
      if(this.room===activeRoom && !this.destroyed && !this.closing)this.syncLocalMedia(activeRoom);
    }catch{
      if(this.room===activeRoom)this.error=appTranslate('Não foi possível alterar o microfone.');
    }finally{if(this.room===activeRoom)this.deviceBusy=false;}
  }
  requestEnd():void {
    if(!this.event.canManage || this.ended || this.ending || this.closing)return;
    this.confirmingEnd=true;
  }
  end():void {
    if(!this.event.canManage || !this.confirmingEnd || this.ended || this.ending)return;
    this.ending=true;
    this.service.end(this.event.id).pipe(timeout(10000)).subscribe({
      next:()=>{this.ended=true;this.confirmingEnd=false;this.leave('ENDED');},
      error:(error:unknown)=>{
        // A repeated end can legitimately report "already ended".
        if(error instanceof HttpErrorResponse && (error.status===404 || error.status===410)){
          this.handleBroadcastEnded();
          return;
        }
        if(!this.destroyed&&!this.closing){
          this.ending=false;
          this.error=appTranslate('Não foi possível terminar o direto. Tenta novamente.');
        }
      }
    });
  }
  leave(reason:'LEFT'|'ENDED'='LEFT'):void {
    if(this.closing)return;
    this.closing=true;
    this.lastMessageId=null;
    this.confirmedWaitingForPoll.clear();
    this.controlsUnavailable=true;
    this.confirmingEnd=false;
    this.heartbeats?.unsubscribe();this.heartbeats=undefined;
    this.interactionPoll?.unsubscribe();this.interactionPoll=undefined;
    this.extrasPoll?.unsubscribe();this.extrasPoll=undefined;
    this.reconnecting=false;
    this.switchingRole=false;
    this.deviceBusy=false;
    this.screenOn=false;
    this.audioBlocked=false;
    this.destroy$.next();
    const active=this.room;this.room=null;
    this.role='VIEWER';
    if(active)void active.disconnect().catch(()=>{});
    for(const el of [...this.attached])this.detachElement(el);
    this.attached=[];
    this.trackOwners.clear();
    this.videoTiles=0;
    this.participantCount=0;
    this.closed.emit(reason);
  }
  ngOnDestroy():void {
    this.destroyed=true;
    this.switchingRole=false;
    this.deviceBusy=false;
    this.screenOn=false;
    this.audioBlocked=false;
    this.destroy$.next();this.destroy$.complete();
    if(this.event?.canManage && !this.ended) {
      // A pending end request can fail after navigation. Retry the idempotent
      // server-side end operation on teardown to avoid orphaned broadcasts.
      // The API may return "already ended" for a duplicate request.
      this.service.end(this.event.id).pipe(timeout(10000)).subscribe({error:()=>{}});
    }
    this.heartbeats?.unsubscribe();
    this.interactionPoll?.unsubscribe();
    const activeRoom=this.room;
    this.room=null; // Ignore late LiveKit callbacks from a destroyed component.
    if(activeRoom)void activeRoom.disconnect().catch(()=>{});
    for(const el of [...this.attached])this.detachElement(el);
    this.attached=[];
    this.trackOwners.clear();
    this.videoTiles=0;
    this.participantCount=0;
  }
}
