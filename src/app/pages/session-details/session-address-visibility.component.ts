import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs/operators';
import { environment } from 'src/environment/environment';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate as t } from '../../i18n/i18n.service';

interface AddressVisibility { eligible: boolean; venue: boolean; shownToEveryone: boolean; }

/** Organiser only: show the exact address of a public game away from a catalogue venue to everyone. */
@Component({
  selector: 'app-session-address-visibility',
  standalone: true,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state?.eligible) {
      <div class="sav">
        <small>{{ 'Jogo público fora de um recinto do catálogo: decide se quem procura jogos vê a morada exata.' | t }}</small>
        <button type="button" class="jynlo-action" [class.jynlo-action--primary]="!state!.shownToEveryone"
          [attr.aria-pressed]="state!.shownToEveryone" [disabled]="busy" (click)="toggle()">
          {{ (state!.shownToEveryone ? '✓ Morada visível a todos · Esconder' : 'Mostrar a morada a todos') | t }}
        </button>
        @if (error) { <p role="alert">{{ error }}</p> }
      </div>
    }
  `,
  styles: [`.sav{display:grid;gap:.45rem;margin-top:.75rem}.sav small{color:#a9c9ce}.sav button{justify-self:start}.sav p{margin:0;color:#ffb4b4}`]
})
export class SessionAddressVisibilityComponent implements OnChanges {
  @Input({ required: true }) sessionId!: number;
  state: AddressVisibility | null = null;
  busy = false;
  error = '';
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);

  private get url(): string { return environment.apiUrl + '/api/sessions/' + this.sessionId + '/address-visibility'; }

  ngOnChanges(): void {
    this.state = null;
    if (!this.sessionId) return;
    this.http.get<AddressVisibility>(this.url).subscribe({
      next: value => { this.state = value; this.cdr.markForCheck(); },
      error: () => { /* the option simply stays hidden */ }
    });
  }

  toggle(): void {
    if (!this.state || this.busy) return;
    this.busy = true;
    this.error = '';
    this.http.put<AddressVisibility>(this.url, { everyone: !this.state.shownToEveryone })
      .pipe(finalize(() => { this.busy = false; this.cdr.markForCheck(); }))
      .subscribe({
        next: value => this.state = value,
        error: () => this.error = t('Não foi possível mudar a visibilidade da morada.')
      });
  }
}
