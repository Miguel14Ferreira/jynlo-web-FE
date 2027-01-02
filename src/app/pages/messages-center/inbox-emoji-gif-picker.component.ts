import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { GifChoice } from './gif-picker.client';
import { CHAT_STICKERS } from '../../shared/chat-stickers/chat-stickers';
import { ChatStickerComponent } from '../../shared/chat-stickers/chat-sticker.component';
import { EmojiCatalogComponent } from '../../shared/emoji-catalog/emoji-catalog.component';

/**
 * Presentational picker only. All GIPHY network searches, fallback catalog,
 * attachment permissions, composer state and GIF selection checks stay in the parent.
 * Attribute selector keeps the original section/dialog and absolute positioning.
 */
@Component({
  selector: 'section[app-inbox-emoji-gif-picker]',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ChatStickerComponent, EmojiCatalogComponent],
  templateUrl: './inbox-emoji-gif-picker.component.html',
  styleUrls: ['./inbox-emoji-gif-picker.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InboxEmojiGifPickerComponent {
  @Input() pickerTab: 'emoji' | 'gif' | 'sticker' = 'emoji';
  @Input() attachmentControlsReady = false;
  @Input() composerEmojis: readonly string[] = [];
  @Input() gifQuery = '';
  @Input() gifCategories: readonly { phrase: string; icon: string }[] = [];
  @Input() gifAvailable: boolean | null = null;
  @Input() gifSelectingId: string | null = null;
  @Input() gifResults: readonly GifChoice[] = [];
  @Input() gifLoading = false;
  @Input() gifError = '';
  @Input() gifHasMore = false;
  @Output() tabSelected = new EventEmitter<'emoji' | 'gif' | 'sticker'>();
  @Output() closeRequested = new EventEmitter<void>();
  @Output() emojiSelected = new EventEmitter<string>();
  @Output() queryChanged = new EventEmitter<string>();
  @Output() categorySelected = new EventEmitter<string>();
  @Output() gifSelected = new EventEmitter<GifChoice>();
  @Output() moreRequested = new EventEmitter<number>();
  @Output() uploadRequested = new EventEmitter<void>();
  @Output() stickerSelected = new EventEmitter<string>();

  /** Near the end of the GIF list, the next page loads by itself (no need for «Ver mais» in the small window). */
  gridScrolled(event: Event): void {
    const el = event.target as HTMLElement | null;
    if (!el || !this.gifHasMore || this.gifLoading || this.gifSelectingId) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 60) this.moreRequested.emit(this.gifResults.length);
  }
  readonly stickers = CHAT_STICKERS;
}
