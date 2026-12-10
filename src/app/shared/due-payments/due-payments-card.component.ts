import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { timeout } from 'rxjs';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appLocale } from '../../i18n/i18n.service';
import { environment } from '../../../environment/environment';

export interface DuePayment { sessionId: number; sport: string | null; gameDate: string; amount: number; method: string; }

/** «Tens jogos por pagar»: shown at the top of the feed once payment opens (1h after the start). */
@Component({
  selector: 'app-due-payments-card',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (due.length) {
      <section class="dp" [attr.aria-label]="'Jogos por pagar' | t">
        <strong class="dp__title">💳 {{ (due.length === 1 ? 'Tens 1 jogo por pagar' : 'Tens {{n}} jogos por pagar') | t:{ n: due.length } }}</strong>
        @for (d of due; track d.sessionId) {
          <div class="dp__row">
            <span>{{ (d.sport || 'Jogo') | t }} · {{ when(d.gameDate) }} · <strong>{{ euros(d.amount) }}</strong></span>
            <a class="jynlo-action jynlo-action--primary" [routerLink]="['/menu/events', d.sessionId]">{{ 'Pagar' | t }}</a>
          </div>
        }
      </section>
    }
  `,
  styles: [`
    .dp{display:grid;gap:8px;margin:0 0 14px;padding:14px 16px;border:1px solid rgba(252,211,77,.45);border-radius:16px;background:rgba(60,45,5,.25)}
    .dp__title{color:#fde68a}
    .dp__row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;color:#eafffb}
  `],
})
export class DuePaymentsCardComponent implements OnInit {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly cdr = inject(ChangeDetectorRef);
  due: DuePayment[] = [];

  ngOnInit(): void {
    this.http?.get<DuePayment[]>(environment.apiUrl + '/api/payments/due').pipe(timeout(15000)).subscribe({
      next: list => { this.due = list ?? []; this.cdr.markForCheck(); },
      error: () => { /* the card is optional */ }
    });
  }

  when(iso: string): string {
    return new Intl.DateTimeFormat(appLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  }
  euros(n: number): string {
    return new Intl.NumberFormat(appLocale(), { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
  }
}
