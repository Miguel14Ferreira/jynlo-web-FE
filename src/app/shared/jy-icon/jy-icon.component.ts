import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { JY_ICON_PATHS } from './jy-icon-paths';
import { sportIconName } from './sport-icon';

/**
 * A drawn icon (the same drawings as the app), in the current text colour.
 * Use `name` ("ion:trophy-outline", "mdi:soccer") or `sport` ("Futebol"). Decorative: hidden from screen readers.
 */
@Component({
  selector: 'jy-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (icon; as i) {<svg [attr.width]="size" [attr.height]="size" [attr.viewBox]="'0 0 ' + i.w + ' ' + i.h" fill="currentColor" aria-hidden="true" focusable="false"><path [attr.d]="i.d"/></svg>}`,
  styles: [`:host{display:inline-flex;align-items:center;justify-content:center;line-height:0;flex:none;vertical-align:-0.15em}`],
})
export class JyIconComponent {
  @Input() name = '';
  @Input() sport: string | null | undefined = undefined;
  @Input() size: number | string = 18;
  get icon() { return JY_ICON_PATHS[this.sport !== undefined ? sportIconName(this.sport) : this.name] ?? null; }
}
