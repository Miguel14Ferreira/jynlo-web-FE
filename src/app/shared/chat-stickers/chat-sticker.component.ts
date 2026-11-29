import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ChatSticker } from './chat-stickers';

/** One sticker as it appears in a chat bubble or in the picker. */
@Component({
  selector: 'app-chat-sticker',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="jynlo-sticker" [class.jynlo-sticker--small]="small"
      [style.--from]="sticker.from" [style.--to]="sticker.to" role="img"
      [attr.aria-label]="'Sticker' + ': ' + (sticker.label | t)">
    <span class="jynlo-sticker__emoji" aria-hidden="true">{{ sticker.emoji }}</span>
    <span class="jynlo-sticker__label" aria-hidden="true">{{ sticker.label | t }}</span>
  </span>`,
  styles: [`
    :host{display:inline-block}
    .jynlo-sticker{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
      width:118px;height:118px;border-radius:28px;transform:rotate(-4deg);
      background:linear-gradient(145deg,var(--from),var(--to));border:4px solid #fff;
      box-shadow:0 6px 16px rgba(0,0,0,.35);animation:stickerPop .35s cubic-bezier(.2,1.6,.4,1)}
    .jynlo-sticker__emoji{font-size:46px;line-height:1;filter:drop-shadow(0 2px 2px rgba(0,0,0,.25))}
    .jynlo-sticker__label{font-weight:900;font-size:13px;letter-spacing:.02em;color:#fff;text-align:center;
      text-shadow:0 2px 0 rgba(0,0,0,.3);padding:0 6px;line-height:1.1}
    .jynlo-sticker--small{width:72px;height:72px;border-radius:18px;border-width:3px;animation:none}
    .jynlo-sticker--small .jynlo-sticker__emoji{font-size:28px}
    .jynlo-sticker--small .jynlo-sticker__label{font-size:9px}
    @keyframes stickerPop{from{transform:scale(.4) rotate(-12deg)}to{transform:scale(1) rotate(-4deg)}}
    @media (prefers-reduced-motion:reduce){.jynlo-sticker{animation:none}}
  `]
})
export class ChatStickerComponent {
  @Input({ required: true }) sticker!: ChatSticker;
  @Input() small = false;
}
