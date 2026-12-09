import { pickText } from '../../i18n/i18n.service';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, Input, OnChanges, OnDestroy, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Room, RoomEvent, Track, RemoteTrack, RemoteParticipant } from 'livekit-client';
import { Subscription, EMPTY, finalize, firstValueFrom, interval, startWith, switchMap, catchError, of, timeout } from 'rxjs';
import { CommunityLiveEvent, CommunityLiveService } from '../../services/community-live.service';
import { I18nService, appTranslate } from '../../i18n/i18n.service';

/**
 * Community-scoped live video. The host publishes; viewers always subscribe
 * only. Unlike the private-call client this component never alters call state.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-community-live-panel',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule],
  template: `
    <section class="live-panel" [hidden]="!enabled" [attr.aria-label]="'Transmissões em direto da comunidade' | t">
      <div class="live-panel-heading">
        <div><strong>{{tr('Diretos da comunidade','Community live streams')}}</strong><p>{{tr('Jogos, treinos e eventos em direto','Live games, training and events')}}</p></div>
        <button type="button" class="live-refresh" (click)="load()" [disabled]="busy">{{tr('Atualizar','Refresh')}}</button>
      </div>
      @if (error) { <p role="alert" class="live-error">{{ error }}</p> }
      @if (events.length) {
        <div class="live-event-list">
          @for (event of events; track event.id) {
            <article class="live-event">
              <div>
                <span class="live-status" [class.is-live]="event.status === 'LIVE'">
                  {{ event.status === 'LIVE' ? tr('● Em direto','● LIVE') : event.status === 'SCHEDULED' ? tr('Agendado','Scheduled') : tr('Terminado','Ended') }}
                </span>
                <strong>{{ event.title }}</strong>
                <small>{{ event.scheduledAt | date:('dd/MM/yyyy HH:mm' | t) }}</small>
                @if (event.description) { <p>{{ event.description }}</p> }
              </div>
              <div class="live-event-actions">
                @if (event.status === 'LIVE') {
                  <button type="button" (click)="join(event)" [disabled]="busy || !!room">
                    {{ event.canManage ? tr('Entrar como apresentador','Join as host') : tr('Assistir','Watch') }}
                  </button>
                  @if (event.canManage) {
                    <button type="button" class="secondary" (click)="end(event)" [disabled]="busy">{{tr('Terminar','End')}}</button>
                  }
                } @else if (event.status === 'SCHEDULED' && event.canManage) {
                  <button type="button" (click)="start(event)" [disabled]="busy">{{tr('Iniciar direto','Go live')}}</button>
                }
              </div>
            </article>
          }
        </div>
      }
      @if (canManage && !room) {
        <form class="live-schedule" (ngSubmit)="schedule()">
          <label>{{ 'Título do direto' | t }}
            <input name="liveTitle" [(ngModel)]="title" maxlength="120" required [disabled]="busy"
              [placeholder]="tr('Ex.: Jogo de futebol de sábado','e.g. Saturday football match')"/>
          </label>
          <label>{{ 'Descrição (opcional)' | t }}
            <textarea name="liveDescription" [(ngModel)]="description" maxlength="1000" rows="2"
              [disabled]="busy"></textarea>
          </label>
          <label>{{ 'Data e hora' | t }}
            <input name="liveDate" type="datetime-local" [(ngModel)]="date" required [disabled]="busy"/>
          </label>
          <div class="live-create-actions">
            <button type="submit" class="secondary" [disabled]="busy || !title.trim() || !date">
              {{ 'Agendar transmissão' | t }}
            </button>
            <button type="button" class="live-go-now" [disabled]="busy || !!room || hasActiveBroadcast"
                    (click)="goLiveNow()">
              {{ '● Entrar em direto agora' | t }}
            </button>
          </div>
          <p class="live-create-help">{{ 'O direto usa a tua câmara e microfone após clicares em iniciar. Podes desligá-los durante a transmissão. Apenas os responsáveis da comunidade podem transmitir.' | t }}</p>
        </form>
      }
      @if (room) {
        <div class="live-player" role="region" [attr.aria-label]="'Transmissão em direto' | t">
          <div class="live-player-header">
            <strong>{{ active?.title }}</strong>
            <span>{{ hosting ? tr('A transmitir','Broadcasting') : tr('A assistir','Watching') }}</span>
            <span class="live-viewer-count" aria-live="polite">
              {{ participantCount }} {{ participantCount === 1 ? tr('pessoa ligada','viewer') : tr('pessoas ligadas','viewers') }}
            </span>
            @if (reconnecting) {
              <span class="live-reconnect" role="status">{{tr('A restabelecer ligação…','Reconnecting…')}}</span>
            }
            @if (hosting && active) {
              <button type="button" class="live-end-button"
                [disabled]="busy" (click)="end(active)">{{tr('Terminar direto para todos','End live for everyone')}}</button>
            } @else {
              <button type="button" (click)="leave()">{{tr('Sair da transmissão','Leave broadcast')}}</button>
            }
          </div>
          <div class="live-media" #stage [attr.aria-label]="'Vídeo e áudio da transmissão' | t"></div>
          @if (!hosting) {
            <button type="button" class="live-audio-unlock" (click)="unlockAudio()">
              {{ 'Ativar som da transmissão' | t }}
            </button>
          }
          @if (hosting) {
            <div class="live-host-tools">
              <button type="button" (click)="toggleCamera()"> {{ cameraOn ? tr('Desligar câmara','Turn off camera') : tr('Ligar câmara','Enable camera') }} </button>
              <button type="button" (click)="toggleMic()"> {{ micOn ? tr('Silenciar microfone','Mute microphone') : tr('Ligar microfone','Enable microphone') }} </button>
            </div>
          }
        </div>
      }
    </section>
  `,
  styles: [`
    .live-panel{border:1px solid #2c6c70;border-radius:16px;background:#092632;padding:16px;color:#e8f8f7;display:grid;gap:16px}
    .live-panel[hidden]{display:none!important}
    .live-panel-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .live-panel-heading strong{font-size:1.1rem}
    .live-panel-heading p,.live-event p{font-size:.82rem;color:#b1cbcd;margin:4px 0}
    .live-panel button{border-radius:9px;padding:9px 12px;background:#17675f;border:1px solid #56aea4;color:#f1fffc;cursor:pointer;font:inherit;font-size:.85rem}
    .live-panel button.secondary,.live-panel .live-refresh{background:transparent}
    .live-panel button:disabled{opacity:.55;cursor:not-allowed}
    .live-panel input,.live-panel textarea{width:100%;box-sizing:border-box;padding:9px;border:1px solid #337379;background:#061c29;border-radius:8px;color:#fff;font:inherit}
    .live-event-list{display:grid;gap:9px}
    .live-event{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px;background:#0c303e;border:1px solid #24525d;border-radius:10px}
    .live-event>div:first-child{display:grid;gap:5px}
    .live-event small{color:#bed3d5}
    .live-event-actions{display:flex;flex-wrap:wrap;gap:8px}
    .live-status{font-size:.73rem;color:#d2dce1}.live-status.is-live{color:#69edc8}
    .live-schedule{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .live-schedule label{display:grid;gap:5px;font-size:.81rem}
    .live-schedule label:first-child,.live-schedule label:nth-child(2){grid-column:1/-1}
    .live-create-actions{grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap}
    .live-create-actions button{flex:1 1 190px;min-height:44px}
    .live-create-actions .live-go-now{background:#0c8b70;border-color:#5eead4;font-weight:750}
    .live-create-help{grid-column:1/-1;color:#b1cbcd;font-size:.75rem;margin:0}

    .live-error{background:#3c2331;color:#ffd1df;padding:9px;border-radius:8px}
    .live-player{display:grid;gap:10px}
    .live-player-header,.live-host-tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .live-player-header>button{margin-left:auto}
    .live-end-button{background:#77313d!important;border-color:#d07485!important}
    .live-viewer-count{font-size:.76rem;color:#b3eadc}
    .live-reconnect{font-size:.76rem;color:#ffce83}
    .live-media{min-height:220px;background:#020e16;border-radius:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;overflow:hidden}
    .live-media video{display:block;object-fit:contain;max-width:100%;max-height:65vh}
    @media(max-width:680px){.live-event{align-items:stretch;flex-direction:column}.live-schedule{grid-template-columns:minmax(0,1fr)}}
  `]
})
export class CommunityLivePanelComponent implements OnChanges, OnDestroy {
  @Input({required:true}) communityId!: number;
  private stageElement?: HTMLElement;
  private readonly queuedTracks: Array<{kind: Track.Kind; attach: () => HTMLMediaElement}> = [];
  @ViewChild('stage') set stage(ref: ElementRef<HTMLElement> | undefined) {
    this.stageElement = ref?.nativeElement;
    if (this.stageElement) {
      const tracks = this.queuedTracks.splice(0);
      for (const track of tracks) this.attach(track);
    }
  }
  private readonly api = inject(CommunityLiveService);
  private readonly i18n = inject(I18nService);
  tr(pt: string, en: string): string { return pickText(pt, en); }
  private readonly route = inject(ActivatedRoute);
  private attemptedDeepLinkedLiveId: number | null = null;

  private tryJoinDeepLinkedLive(events: CommunityLiveEvent[]): void {
    const raw = this.route.snapshot.queryParamMap.get('liveEvent');
    if (!raw || !/^[1-9][0-9]{0,12}$/.test(raw)) return;
    const id = Number(raw);
    if (this.attemptedDeepLinkedLiveId === id || !this.canManage || !this.enabled ||
        this.room || this.busy) return;
    const event = events.find(entry => entry.id === id &&
      entry.communityId === this.communityId && entry.status === 'LIVE' && entry.canManage);
    if (!event) return;
    this.attemptedDeepLinkedLiveId = id;
    // The explicit start action happened in the feed; prompt for camera
    // permissions only when the host joins this matching room.
    queueMicrotask(() => void this.join(event));
  }

  private updates = new Subscription();
  private hostHeartbeatSubscription?: Subscription;
  private readonly attached = new Set<HTMLMediaElement>();
  private requestVersion = 0;
  events: CommunityLiveEvent[] = [];
  enabled = false;
  canManage = false;
  title = '';
  description = '';
  date = '';
  error = '';
  busy = false;
  active: CommunityLiveEvent | null = null;
  room: Room | null = null;
  hosting = false;
  cameraOn = false;
  micOn = false;
  participantCount = 0;
  reconnecting = false;
  ngOnChanges(): void {
    this.leave();
    this.events = [];
    this.enabled = false;
    this.canManage = false;
    this.requestVersion++;
    this.updates.unsubscribe();
    this.updates = new Subscription();
    const current = this.communityId;
    if (!current) return;
    const version = this.requestVersion;
    this.updates.add(this.api.capabilities(current).pipe(timeout(10000),
      catchError(() => of({enabled:false,canManage:false})))
      .subscribe(capabilities => {
        if (version !== this.requestVersion) return;
        this.enabled = capabilities.enabled;
        this.canManage = capabilities.canManage;
        if (!this.enabled) return;
        // Refresh visible live events without page reload; permission is
        // revalidated on every REST request.
        this.updates.add(interval(15000).pipe(startWith(0), switchMap(() =>
          this.api.list(current).pipe(timeout(10000),
            catchError((error: unknown) => {
              // Network outages are not an empty event list. A temporary
              // timeout must not disconnect an active spectator or presenter.
              // An explicit authorization failure, however, must stop playback.
              if (error instanceof HttpErrorResponse
                  && (error.status === 401 || error.status === 403 || error.status === 404)) {
                this.leave();
                this.events = [];
                this.enabled = false;
              }
              return of(null as CommunityLiveEvent[] | null);
            }))
        )).subscribe(events => {
          if (version !== this.requestVersion || events === null) return;
          this.events = events;
          this.tryJoinDeepLinkedLive(events);
          if (this.active && !events.some(e =>
              e.id === this.active?.id && e.status === 'LIVE')) this.leave();
        }));
      }));
  }

  load(): void {
    // Mutations call load() before finalize() releases the busy flag.
    // Refreshing data is safe even while a button remains temporarily busy.
    if (!this.communityId) return;
    const version = this.requestVersion;
    this.api.list(this.communityId).pipe(timeout(10000)).subscribe({
      next: events => { if (version === this.requestVersion) { this.events = events; this.error = ''; } },
      error: () => { this.error = appTranslate('Não foi possível atualizar as transmissões.'); }
    });
  }

  get hasActiveBroadcast(): boolean {
    return this.events.some(event => event.status === 'LIVE');
  }

  /** One deliberate click schedules for now, starts the authorized room, then
   * enters as presenter; browser capture never begins just by opening a page. */
  goLiveNow(): void {
    if (this.busy || this.room || !this.communityId || !this.canManage || !this.enabled
        || this.hasActiveBroadcast) return;
    const communityId = this.communityId;
    const title = this.title.trim() || appTranslate('Direto da comunidade');
    const description = this.description.trim();
    this.busy = true;
    this.error = '';
    this.api.schedule(communityId, title, description, new Date().toISOString()).pipe(
      timeout(12000),
      switchMap(scheduled => this.api.start(communityId, scheduled.id).pipe(timeout(12000))),
      finalize(() => this.busy = false)
    ).subscribe({
      next: started => {
        if (this.communityId !== communityId) return;
        this.title = '';
        this.description = '';
        this.date = '';
        this.load();
        // finalize runs after next; let it release the scheduling lock first
        // so join() can safely acquire its own lock for LiveKit connection.
        queueMicrotask(() => {
          if (this.communityId === communityId) void this.join(started);
        });
      },
      error: () => {
        this.error = appTranslate('Não foi possível iniciar o direto. Verifica as permissões e a disponibilidade do vídeo.');
        this.load();
      }
    });
  }

  schedule(): void {
    if (this.busy || !this.title.trim() || !this.date || !this.communityId) return;
    const startsAt = new Date(this.date);
    if (!Number.isFinite(startsAt.getTime())) { this.error = appTranslate('Data inválida.'); return; }
    this.busy = true;
    this.api.schedule(this.communityId, this.title.trim(), this.description.trim(),
      startsAt.toISOString()).pipe(finalize(() => this.busy = false)).subscribe({
      next: () => { this.title=''; this.description=''; this.date=''; this.error=''; this.load(); },
      error: () => this.error = appTranslate('Não foi possível agendar. Confirma as permissões e a data.')
    });
  }

  start(event: CommunityLiveEvent): void {
    if (this.busy) return;
    this.busy = true;
    const communityId = this.communityId;
    this.api.start(communityId, event.id).pipe(finalize(() => this.busy = false)).subscribe({
      next: started => {
        if (this.communityId !== communityId) return;
        this.load();
        // Start and join are distinct operations with separate busy locks.
        queueMicrotask(() => {
          if (this.communityId === communityId) void this.join(started);
        });
      },
      error: () => this.error = appTranslate('Não foi possível iniciar. Verifica a ligação e a disponibilidade do vídeo.')
    });
  }

  end(event: CommunityLiveEvent): void {
    if (this.busy) return;
    this.busy = true;
    this.api.end(this.communityId, event.id).pipe(finalize(() => this.busy = false)).subscribe({
      next: () => { this.leave(); this.load(); },
      error: () => this.error = appTranslate('Não foi possível terminar a transmissão.')
    });
  }

  async join(event: CommunityLiveEvent): Promise<void> {
    if (this.busy || this.room) return;
    this.busy = true;
    this.error = '';
    const origin = this.communityId;
    try {
      const access = await firstValueFrom(this.api.join(origin, event.id).pipe(timeout(12000)));
      if (origin !== this.communityId) return;
      const room = new Room({ adaptiveStream:true, dynacast:true });
      this.room = room;
      this.hosting = access.role === 'HOST';
      this.active = event;
      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _publication, _participant: RemoteParticipant) => {
        if (this.room !== room) return;
        this.attach(track);
      });
      room.on(RoomEvent.TrackUnsubscribed, track => {
        for (const element of track.detach()) {
          this.attached.delete(element);
          element.remove();
        }
      });
      room.on(RoomEvent.LocalTrackPublished, publication => {
        if (this.room === room && publication.source === Track.Source.Camera
            && publication.track) this.attach(publication.track);
      });
      room.on(RoomEvent.LocalTrackUnpublished, publication => {
        if (this.room !== room || !publication.track) return;
        for (const element of publication.track.detach()) {
          this.attached.delete(element);
          element.remove();
        }
      });
      const updateParticipants = () => {
        if (this.room === room) this.participantCount = room.remoteParticipants.size + 1;
      };
      room.on(RoomEvent.ParticipantConnected, updateParticipants);
      room.on(RoomEvent.ParticipantDisconnected, updateParticipants);
      room.on(RoomEvent.Reconnecting, () => {
        if (this.room === room) this.reconnecting = true;
      });
      room.on(RoomEvent.Reconnected, () => {
        if (this.room === room) {
          this.reconnecting = false;
          updateParticipants();
        }
      });
      room.on(RoomEvent.Disconnected, () => { if (this.room === room) this.leave(); });
      await room.connect(access.serverUrl, access.token);
      updateParticipants();
      if (this.room !== room || origin !== this.communityId) {
        await room.disconnect();
        return;
      }
      if (this.hosting) {
        // A host explicitly chose to enter. Never start capture for spectators.
        await room.localParticipant.setCameraEnabled(true);
        if (this.room !== room) return;
        this.cameraOn = true;
        await room.localParticipant.setMicrophoneEnabled(true);
        if (this.room !== room) return;
        this.micOn = true;
        this.startPresenterHeartbeat(room, origin, event.id);
        // LocalTrackPublished already attaches the self-preview, including
        // camera changes during a running broadcast.
      }
    } catch {
      this.error = appTranslate('Não foi possível entrar no direto. Verifica as permissões da câmara e do microfone.');
      this.leave();
    } finally { this.busy = false; }
  }

  /** Keep the event alive only while the presenter is actually connected.
   * A dropped mobile browser will stop sending heartbeats; the backend
   * expires abandoned streams after a two-minute grace period.
   */
  private startPresenterHeartbeat(room: Room, communityId: number, eventId: number): void {
    this.hostHeartbeatSubscription?.unsubscribe();
    this.hostHeartbeatSubscription = interval(20_000).pipe(startWith(0), switchMap(() => {
      if (this.room !== room || !this.hosting || this.communityId !== communityId) return EMPTY;
      return this.api.heartbeat(communityId, eventId).pipe(
        timeout(8_000),
        catchError((error: unknown) => {
          if (error instanceof HttpErrorResponse
              && [401, 403, 404, 409].includes(error.status)) {
            this.error = appTranslate('O direto terminou ou deixaste de ter permissão para transmitir.');
            this.leave();
          }
          // Ordinary network errors are retried by the next heartbeat.
          return EMPTY;
        })
      );
    })).subscribe();
  }

  private attach(track: {kind: Track.Kind; attach: () => HTMLMediaElement}): void {
    const stage = this.stageElement;
    if (!stage) {
      this.queuedTracks.push(track);
      return;
    }
    const element = track.attach();
    if (track.kind === Track.Kind.Video) {
      // Audio is separate; muted video can autoplay on mobile browsers.
      element.muted = true;
      element.setAttribute('playsinline','');
      element.setAttribute('aria-label', appTranslate('Vídeo em direto'));
    } else {
      element.setAttribute('aria-label', appTranslate('Áudio do direto'));
    }
    this.attached.add(element);
    stage.appendChild(element);
  }

  /** Mobile Safari may block autoplay until the viewer explicitly taps.
   * This action is always triggered directly by a user gesture.
   */
  unlockAudio(): void {
    if (!this.room) return;
    for (const element of this.attached) {
      if (element instanceof HTMLAudioElement) {
        try { void element.play().catch(() => {
          this.error = appTranslate('Não foi possível iniciar o áudio. Verifica o som do dispositivo.');
        }); } catch {
          this.error = appTranslate('O navegador bloqueou o áudio. Verifica as permissões.');
        }
      }
    }
  }

  async toggleCamera(): Promise<void> {
    if (!this.hosting || !this.room) return;
    try {
      await this.room.localParticipant.setCameraEnabled(!this.cameraOn);
      this.cameraOn = !this.cameraOn;
    } catch { this.error = appTranslate('Não foi possível alterar a câmara.'); }
  }

  async toggleMic(): Promise<void> {
    if (!this.hosting || !this.room) return;
    try {
      await this.room.localParticipant.setMicrophoneEnabled(!this.micOn);
      this.micOn = !this.micOn;
    } catch { this.error = appTranslate('Não foi possível alterar o microfone.'); }
  }

  leave(): void {
    this.hostHeartbeatSubscription?.unsubscribe();
    this.hostHeartbeatSubscription = undefined;
    const room = this.room;
    this.room = null;
    this.active = null;
    this.hosting = false;
    this.cameraOn = false;
    this.micOn = false;
    this.participantCount = 0;
    this.reconnecting = false;
    room?.disconnect();
    for (const element of this.attached) element.remove();
    this.attached.clear();
    this.queuedTracks.length = 0;
  }

  ngOnDestroy(): void {
    this.requestVersion++;
    this.updates.unsubscribe();
    this.leave();
  }
}
