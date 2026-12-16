import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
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

  /** Where the menu opens: right next to the «···» button (or the mouse, on right click), on top of the list. */
  menuPos: { top: number; left: number } | null = null;
  private static readonly MENU_W = 240;
  private static readonly MENU_H = 250;

  toggleMenu(key: string, event: Event): void {
    event.stopPropagation();
    this.confirmDeleteKey = null;
    if (this.menuKey === key) { this.closeMenu(); return; }
    const box = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect?.();
    this.openMenuAt(key, box ? box.right : null, box ? box.bottom + 6 : null, box ? box.top - 6 : null);
  }

  /** Right click on a conversation opens the same menu where the mouse is (like WhatsApp Web). */
  onContextMenu(key: string, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.confirmDeleteKey = null;
    this.openMenuAt(key, event.clientX + InboxConversationListComponent.MENU_W, event.clientY, event.clientY);
  }

  private openMenuAt(key: string, right: number | null, below: number | null, above: number | null): void {
    this.menuKey = key;
    if (right === null || below === null || above === null || typeof window === 'undefined') { this.menuPos = null; return; }
    const w = InboxConversationListComponent.MENU_W, h = InboxConversationListComponent.MENU_H;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, right - w));
    const top = below + h > window.innerHeight - 8 ? Math.max(8, above - h) : below;
    this.menuPos = { top, left };
  }

  @HostListener('document:click')
  @HostListener('window:resize')
  onOutside(): void { if (this.menuKey !== null) this.closeMenu(); }

  @HostListener('document:keydown.escape')
  onEscape(): void { if (this.menuKey !== null) this.closeMenu(); }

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
    this.menuPos = null;
    this.confirmDeleteKey = null;
  }
  /** Requests you sent to people you do not know yet stay folded away until you open them. */
  sentOpen = readSentOpen();

  toggleSent(): void {
    this.sentOpen = !this.sentOpen;
    try { localStorage.setItem(SENT_OPEN_KEY, this.sentOpen ? '1' : '0'); } catch { /* private mode */ }
  }
}
