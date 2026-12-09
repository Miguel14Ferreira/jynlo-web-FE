import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { InboxConversation, InboxKind } from './inbox.model';

/** All formatting and read/unread decisions are delegated to the existing inbox page. */
export interface InboxListFormatters {
  date(value: string): string;
  time(value: string): string;
  kind(kind: InboxKind): string;
  preview(value: string): string;
  unread(conversation: InboxConversation): string;
}

export type InboxRowAction = 'pin' | 'unpin' | 'mute' | 'unmute' | 'archive' | 'unarchive' | 'delete' | 'read' | 'unread';

/** Scrollable read-only conversation list with a single selection intention. */
const SENT_OPEN_KEY = 'jynlo.inbox.sentRequestsOpen';
function readSentOpen(): boolean {
  try { return localStorage.getItem(SENT_OPEN_KEY) === '1'; } catch { return false; }
}

@Component({
  selector: 'app-inbox-conversation-list',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './inbox-conversation-list.component.html',
  styleUrls: ['./inbox-conversation-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InboxConversationListComponent {
  /** A broken or removed image never hides the conversation's fallback icon. */
  readonly failedAvatars = new Set<string>();
  @Input() conversations: readonly InboxConversation[] = [];
  @Input() selectedKey: string | null = null;
  @Input({ required: true }) formatters!: InboxListFormatters;
  @Output() conversationSelected = new EventEmitter<InboxConversation>();
  /** Message requests this account sent and that are still waiting (Instagram style, at the top). */
  @Input() sentRequests: readonly { id: number; username: string; profilePicUrl: string | null; text: string }[] = [];
  @Output() sentSelected = new EventEmitter<string>();
  /** The sender takes back a request (the menu asks first). */
  @Output() sentWithdraw = new EventEmitter<number>();
  /** WhatsApp-style choices, decided and saved by the inbox page (same as the app). */
  @Input() pinnedKeys: ReadonlySet<string> = new Set();
  @Input() mutedKeys: ReadonlySet<string> = new Set();
  @Input() archivedView = false;
  @Input() actionsBusy = false;
  @Input() unreadFor: (conversation: InboxConversation) => number = c => c.unreadCount ?? c.newThisVisit;
  @Output() rowAction = new EventEmitter<{ conversation: InboxConversation; action: InboxRowAction }>();
  menuKey: string | null = null;
  confirmDeleteKey: string | null = null;

  toggleMenu(key: string, event: Event): void {
    event.stopPropagation();
    this.confirmDeleteKey = null;
    this.menuKey = this.menuKey === key ? null : key;
  }

  act(conversation: InboxConversation, action: InboxRowAction): void {
    if (action === 'delete' && this.confirmDeleteKey !== conversation.key) {
      this.confirmDeleteKey = conversation.key;
      return;
    }
    this.menuKey = null;
    this.confirmDeleteKey = null;
    this.rowAction.emit({ conversation, action });
  }

  closeMenu(): void {
    this.menuKey = null;
    this.confirmDeleteKey = null;
  }
  /** Requests you sent to people you do not know yet stay folded away until you open them. */
  sentOpen = readSentOpen();

  toggleSent(): void {
    this.sentOpen = !this.sentOpen;
    try { localStorage.setItem(SENT_OPEN_KEY, this.sentOpen ? '1' : '0'); } catch { /* private mode */ }
  }
}
