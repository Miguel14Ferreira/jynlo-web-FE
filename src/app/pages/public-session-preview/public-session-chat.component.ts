import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, NgZone, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { finalize, Subscription, timeout } from 'rxjs';

import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { SessionMessage } from '../model/session-message';
import { DirectChatRealtimeService } from '../../services/direct-chat-realtime.service';

/**
 * Session chat in signed/public invitations.
 *
 * Organizer invitation alone never grants chat access. Signed-in confirmed
 * players use the existing protected API. Anonymous confirmed guests use only
 * their individual private RSVP receipt on POST-only, server-authorized calls.
 * Do not put receipts in URLs, logs or public realtime subscriptions.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-public-session-chat',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, TranslatePipe],
  templateUrl: './public-session-chat.component.html',
  styleUrls: ['./public-session-chat.component.css']
})
export class PublicSessionChatComponent implements OnInit, OnChanges, OnDestroy {
  @Input({required:true}) sessionId!: number;
  @Input() authenticated = false;
  /** «Confirmar presença» in the locked chat: the page takes the visitor to the RSVP. */
  @Output() confirmRequested = new EventEmitter<void>();
  @Input() guestConfirmed = false;
  @Input() guestReceipt: string | null = null;
  @Input() returnUrl: string | null = null;
  @Input() startsAt: string | null = null;
  /** Signed-in username: own messages go to the right, like in Mensagens. */
  @Input() me: string | null = null;

  messages: SessionMessage[] = [];
  messageText = '';
  allowed = false;
  loading = false;
  sending = false;
  sendError = '';
  readError = '';
  /** A pending login candidate is not proof that the chat API accepted a token. */
  loginRequired = false;
  private messageRequest?: Subscription;
  private readonly subscriptions = new Subscription();
  private interval?: ReturnType<typeof setInterval>;
  private currentId: number | null = null;
  private currentAccessKey: string | null = null;
  private checking = false;
  private disposed = false;

  constructor(
    private readonly http: HttpClient,
    private readonly realtime: DirectChatRealtimeService,
    private readonly zone: NgZone,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(this.realtime.sessionMessages$.subscribe(message => {
      if (!this.allowed || message.sessionId !== this.sessionId) return;
      if (!this.messages.some(existing => existing.id === message.id)) {
        this.messages = [...this.messages, message].sort((a,b) => (a.id < 0 ? Infinity : a.id) - (b.id < 0 ? Infinity : b.id));
      } else {
        this.messages = this.messages.map(existing =>
          existing.id === message.id ? message : existing);
      }
      this.cdr.markForCheck();
    }));
    this.zone.runOutsideAngular(() => {
      this.interval = setInterval(() => {
        if (!this.disposed && this.hasChatCredential && document.visibilityState !== 'hidden') {
          this.zone.run(() => this.loadMessages(false));
        }
      }, 15000);
    });
    this.initForSession();
  }

  ngOnChanges(_changes: SimpleChanges): void {
    if (this.interval) this.initForSession();
  }

  get guestMode(): boolean {
    return this.guestConfirmed && /^[A-Za-z0-9_-]{43}$/.test(this.guestReceipt || '');
  }

  get hasChatCredential(): boolean {
    return this.authenticated || this.guestMode;
  }

  get chatOpen(): boolean {
    const starts = Date.parse(this.startsAt || '');
    return Number.isFinite(starts) && starts > Date.now();
  }

  get canSend(): boolean {
    return this.allowed && this.chatOpen && !this.sending && !this.loading;
  }

  private initForSession(): void {
    if (this.disposed) return;
    const accessKey = this.guestMode ? 'guest:' + this.guestReceipt :
      this.authenticated ? 'member' : null;
    if (!accessKey || !Number.isSafeInteger(this.sessionId) || this.sessionId <= 0) {
      this.stopMessageRequest();
      this.currentId = null;
      this.currentAccessKey = null;
      this.allowed = false;
      this.messages = [];
      this.readError = '';
      this.loginRequired = false;
      // A revoked receipt must also invalidate the already-rendered composer.
      this.cdr.markForCheck();
      return;
    }
    if (this.currentId !== this.sessionId || this.currentAccessKey !== accessKey) {
      // Changing invitations must not be blocked by an old outstanding request.
      this.stopMessageRequest();
      this.currentId = this.sessionId;
      this.currentAccessKey = accessKey;
      this.allowed = false;
      this.messages = [];
      this.readError = '';
      this.messageText = '';
      this.loginRequired = false;
    }
    this.loadMessages(!this.allowed);
  }

  private stopMessageRequest(): void {
    this.messageRequest?.unsubscribe();
    this.messageRequest = undefined;
    this.checking = false;
    this.loading = false;
  }

  /** Locked chat: send the visitor to confirm; a member who already did gets re-checked. */
  askToConfirm(): void {
    this.confirmRequested.emit();
    if (this.hasChatCredential) this.retryChatAccess();
  }

  retryChatAccess(): void {
    if (!this.hasChatCredential || !this.chatOpen || this.checking) return;
    this.loadMessages(true);
  }

  loadMessages(indicateLoading = false): void {
    if (!this.hasChatCredential || !this.chatOpen || !this.currentId || this.checking
        || (this.loginRequired && !indicateLoading)) return;
    const requestId = this.currentId;
    const accessKey = this.currentAccessKey;
    const isGuest = this.guestMode;
    this.checking = true;
    if (indicateLoading) {
      this.loading = true;
      this.readError = '';
    }
    // If network or auth refresh hangs, timeout(10000) always resolves the
    // first-screen loading state. Never imply access before an authorised GET.
    const read$ = isGuest
      ? this.http.post<SessionMessage[]>(environment.apiUrl + '/api/sessions/' +
          requestId + '/messages/guest-chat/read', {receipt: this.guestReceipt})
      : this.http.get<SessionMessage[]>(environment.apiUrl + '/api/sessions/' +
          requestId + '/messages');
    this.messageRequest = read$.pipe(timeout(10000),finalize(() => {
        // Timeout/interceptor callbacks may run outside the change-detection
        // zone. Without a forced check the UI can remain on "checking access"
        // even after loading=false and the request has ended.
        this.zone.run(() => {
          this.checking = false;
          this.loading = false;
          this.cdr.markForCheck();
        });
      })).subscribe({
      next: rows => {
        if (this.disposed || requestId !== this.currentId ||
            accessKey !== this.currentAccessKey) return;
        this.zone.run(() => {
        this.allowed = true;
        this.loginRequired = false;
        this.readError = '';
        this.messages = Array.isArray(rows)
          ? rows.filter(m => m && m.sessionId === requestId && Number.isSafeInteger(m.id))
              .sort((a,b) => (a.id < 0 ? Infinity : a.id) - (b.id < 0 ? Infinity : b.id))
          : [];
        if (!isGuest) this.realtime.connect();
        this.cdr.markForCheck();
        });
      },
      error: (error: unknown) => {
        if (this.disposed || requestId !== this.currentId ||
            accessKey !== this.currentAccessKey) return;
        this.zone.run(() => {
        if (error instanceof HttpErrorResponse && [401,403,404].includes(error.status)) {
          // Never reveal messages to an unauthorised invite holder.
          this.allowed = false;
          this.messages = [];
          this.loginRequired = error.status === 401;
          this.readError = error.status === 404 ? 'publicSession.chatUnavailable' : '';
        } else {
          this.readError = 'publicSession.chatLoadError';
        }
        this.cdr.markForCheck();
        });
      }
    });
  }

  sendMessage(): void {
    const body = this.messageText.trim();
    if (!this.canSend || !body || body.length > 2000) return;
    const id = this.currentId;
    const accessKey = this.currentAccessKey;
    if (!id || !accessKey) return;
    this.sending = true;
    this.sendError = '';
    const isGuest = this.guestMode;
    const url = environment.apiUrl + '/api/sessions/' + id + '/messages';
    const send$ = isGuest
      ? this.http.post<SessionMessage>(url + '/guest-chat/send',
          {receipt: this.guestReceipt, body})
      : this.http.post<SessionMessage>(url, {body});
    // Show it straight away; the server's copy replaces it when it answers.
    const optimisticId = -Date.now();
    this.messages = [...this.messages, { id: optimisticId, sessionId: id, senderUsername: this.me || '', senderGuest: isGuest,
      body, createdAt: new Date().toISOString() } as unknown as SessionMessage];
    this.messageText = '';
    this.cdr.markForCheck();
    send$.pipe(timeout(10000),finalize(() => {
        this.sending = false;
        this.messages = this.messages.filter(m => m.id !== optimisticId);
        this.cdr.markForCheck();
      })).subscribe({
      next: row => {
        if (this.disposed || id !== this.currentId ||
            accessKey !== this.currentAccessKey) return;
        if (row && row.sessionId === id && !this.messages.some(m => m.id === row.id)) {
          this.messages = [...this.messages, row].sort((a,b) => (a.id < 0 ? Infinity : a.id) - (b.id < 0 ? Infinity : b.id));
        }
      },
      error: (error: unknown) => {
        if (this.disposed || id !== this.currentId ||
            accessKey !== this.currentAccessKey) return;
        if (error instanceof HttpErrorResponse && [401,403,404].includes(error.status)) {
          this.allowed = false;
          this.messages = [];
          this.sendError = '';
        } else {
          // Give the draft back; do not automatically retry an uncertain POST.
          if (!this.messageText.trim()) this.messageText = body;
          this.sendError = 'publicSession.chatSendError';
          this.loadMessages(false);
        }
      }
    });
  }

  onMessageKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.sendMessage();
  }

  ngOnDestroy(): void {
    this.disposed = true;
    if (this.interval) clearInterval(this.interval);
    this.stopMessageRequest();
    this.subscriptions.unsubscribe();
  }
}
