import { TranslatePipe } from '../../i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * A GIF shown straight from GIPHY's CDN (like the app), with the «via GIPHY» credit.
 * Jynlo does not cache, rehost or proxy GIF assets. GIPHY's embed player showed up white and faded.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-giphy-embed',
  standalone: true, imports: [TranslatePipe],
  template: `
    @if (mediaUrl; as url) {
      <div class="giphy-embed" [class.compact]="compact">
        <img [src]="url" [alt]="caption || ('GIPHY GIF' | t)" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        @if (!compact) {
          @if (caption) { <p>{{ caption }}</p> }
          <a [href]="pageUrl" rel="noopener noreferrer" target="_blank">
            via GIPHY · {{ creator }}
          </a>
        }
      </div>
    }
  `,
  styles: [`
    .giphy-embed { display:flex;flex-direction:column;gap:5px;width:min(300px,65vw);margin-top:8px; }
    .giphy-embed img { display:block;width:100%;height:auto;max-height:320px;min-height:90px;object-fit:contain;
      border-radius:12px;background:#102a36; }
    .giphy-embed.compact { display:block;width:100%;height:100%;margin:0;overflow:hidden; }
    .giphy-embed.compact img { width:100%;height:100%;min-height:0;max-height:none;object-fit:cover;border-radius:7px; }
    .giphy-embed p { margin:2px 0;color:#eafaf7;overflow-wrap:anywhere; }
    .giphy-embed a { align-self:flex-end;font-size:.69rem;color:#b0e4d8;text-decoration:none; }
  `]
})
export class GiphyEmbedComponent {
  @Input() compact = false;
  @Input() id = '';
  @Input() pageUrl = '';
  @Input() caption = '';
  @Input() creator = 'GIPHY';

  /** Only an allowlisted ID ever becomes a URL, always on GIPHY's own media host. */
  get mediaUrl(): string | null {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(this.id)) return null;
    return 'https://media.giphy.com/media/' + encodeURIComponent(this.id) + '/giphy.gif';
  }
}
