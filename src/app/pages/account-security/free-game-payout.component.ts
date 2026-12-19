import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { timeout } from 'rxjs';
import { TranslatePipe } from 'src/app/i18n/translate.pipe';
import { appTranslate as t } from 'src/app/i18n/i18n.service';
import { environment } from 'src/environment/environment';

interface PayoutDetails { method: 'MBWAY' | 'TRANSFER'; mbwayPhone: string | null; iban: string | null; ibanHolder: string | null; }
interface MyPayout { details: PayoutDetails | null; owedCents: number; }

/** Organiser: where Jynlo transfers the games it paid for players («jogos por conta da Jynlo»). */
@Component({
  selector: 'app-free-game-payout',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .fgp { margin-top: 1rem; padding-top: .85rem; border-top: 1px solid rgba(255,255,255,.1); display: grid; gap: .55rem; }
    .fgp h3 { margin: 0; font-size: 1rem; }
    .fgp p { margin: 0; }
    .fgp__muted { opacity: .75; font-size: .88rem; }
    .fgp__methods { display: flex; gap: .5rem; flex-wrap: wrap; }
    .fgp input { width: 100%; max-width: 360px; }
  `],
  template: `
    @if (loaded) {
      <div class="fgp" data-test="free-game-payout">
        <h3>🎁 {{ 'Jogos por conta da Jynlo' | t }}</h3>
        <p class="fgp__muted">{{ 'A cada 10 jogos pagos na app, um jogador joga um jogo de graça: a Jynlo paga-te esse lugar no fim do mês.' | t }}</p>
        @if (owedCents > 0) { <p><strong>{{ 'A Jynlo vai transferir-te {{amount}} no fim do mês.' | t:{ amount: eur(owedCents) } }}</strong></p> }
        @if (details && !editing) {
          <p>{{ 'Recebes em' | t }}: {{ details.method === 'MBWAY' ? ('MB WAY ' + details.mbwayPhone) : (groupIban(details.iban) + ' (' + details.ibanHolder + ')') }}</p>
          <div><button type="button" class="jynlo-action jynlo-action--neutral jynlo-action--compact" (click)="editing = true">{{ 'Alterar' | t }}</button></div>
        } @else {
          <p>{{ 'Onde queres receber?' | t }}</p>
          <div class="fgp__methods" role="radiogroup">
            <button type="button" class="jynlo-action jynlo-action--compact" [class.jynlo-action--primary]="method === 'MBWAY'" (click)="method = 'MBWAY'">MB WAY</button>
            <button type="button" class="jynlo-action jynlo-action--compact" [class.jynlo-action--primary]="method === 'TRANSFER'" (click)="method = 'TRANSFER'">{{ 'Transferência (IBAN)' | t }}</button>
          </div>
          @if (method === 'MBWAY') {
            <input type="tel" inputmode="tel" [(ngModel)]="phone" [attr.aria-label]="'Número MB WAY' | t" placeholder="912 345 678" autocomplete="tel">
          } @else {
            <input type="text" [(ngModel)]="iban" [attr.aria-label]="'IBAN' | t" placeholder="PT50 0000 0000 0000 0000 0000 0" autocomplete="off">
            <input type="text" [(ngModel)]="holder" [attr.aria-label]="'Titular da conta' | t" [placeholder]="'Titular da conta' | t" autocomplete="name">
          }
          <div><button type="button" class="jynlo-action jynlo-action--primary jynlo-action--compact" [disabled]="busy" (click)="save()">{{ 'Guardar' | t }}</button></div>
          <p class="fgp__muted">{{ 'Só a equipa da Jynlo vê estes dados, para te fazer a transferência.' | t }}</p>
        }
        @if (error) { <p role="alert">{{ error }}</p> }
      </div>
    }
  `
})
export class FreeGamePayoutComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  loaded = false;
  details: PayoutDetails | null = null;
  owedCents = 0;
  editing = false;
  method: 'MBWAY' | 'TRANSFER' = 'MBWAY';
  phone = '';
  iban = '';
  holder = '';
  busy = false;
  error = '';

  ngOnInit(): void {
    this.http.get<MyPayout>(environment.apiUrl + '/api/payments/payout-details').pipe(timeout(10000)).subscribe({
      next: p => this.apply(p),
      error: () => { this.loaded = false; this.cdr.markForCheck(); }
    });
  }

  save(): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    const body = this.method === 'MBWAY' ? { method: 'MBWAY', mbwayPhone: this.phone } : { method: 'TRANSFER', iban: this.iban, ibanHolder: this.holder };
    this.http.put<MyPayout>(environment.apiUrl + '/api/payments/payout-details', body).pipe(timeout(10000)).subscribe({
      next: p => { this.busy = false; this.editing = false; this.apply(p); },
      error: (e: HttpErrorResponse) => { this.busy = false; this.error = (e?.error?.message as string) || t('Não foi possível guardar. Tenta de novo.'); this.cdr.markForCheck(); }
    });
  }

  private apply(p: MyPayout): void {
    this.details = p?.details ?? null;
    this.owedCents = p?.owedCents ?? 0;
    if (this.details) {
      this.method = this.details.method;
      this.phone = this.details.mbwayPhone ?? '';
      this.iban = this.details.iban ?? '';
      this.holder = this.details.ibanHolder ?? '';
    }
    this.loaded = true;
    this.cdr.markForCheck();
  }

  groupIban(iban: string | null): string { return (iban ?? '').replace(/(.{4})(?!$)/g, '$1 '); }
  eur(cents: number): string { return (cents / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' }); }
}
