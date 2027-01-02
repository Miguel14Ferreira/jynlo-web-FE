import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { provideRouter } from '@angular/router';
import { SessionPayments, SessionPaymentService } from '../../services/session-payment.service';
import { SessionPaymentsPanelComponent } from './session-payments-panel.component';

describe('SessionPaymentsPanelComponent', () => {
  // The organiser list is collapsible; these tests look at it open.
  beforeEach(() => localStorage.setItem('jynlo:payments-open', '1'));
  afterEach(() => localStorage.removeItem('jynlo:payments-open'));
  const base: SessionPayments = { priceAmount: 4, organiser: false, method: 'MBWAY', mbwayPhone: '912345678', lastReminderAt: null,
    me: { claimedAt: null, confirmedAt: null }, confirmedCount: 1, playerCount: 3, players: [] };

  function create(data: SessionPayments, after?: SessionPayments, online = { available: false, connected: false, chargesEnabled: false }) {
    const service = jasmine.createSpyObj<SessionPaymentService>('SessionPaymentService', ['get', 'setMethod', 'claim', 'confirm', 'confirmMany', 'remind', 'setAutoReminders', 'onlineStatus', 'onlineOnboarding', 'checkout']);
    service.confirmMany.and.returnValue(of(after ?? data));
    service.onlineStatus.and.returnValue(of(online));
    service.get.and.returnValue(of(data));
    service.claim.and.returnValue(of(after ?? data));
    service.confirm.and.returnValue(of(after ?? data));
    service.setMethod.and.returnValue(of(after ?? data));
    service.remind.and.returnValue(of(after ?? data));
    service.setAutoReminders.and.returnValue(of(after ?? data));
    TestBed.configureTestingModule({ imports: [SessionPaymentsPanelComponent],
      providers: [provideRouter([]), { provide: SessionPaymentService, useValue: service }] });
    const fixture = TestBed.createComponent(SessionPaymentsPanelComponent);
    fixture.componentRef.setInput('sessionId', 903);
    fixture.componentRef.setInput('priceAmount', 4);
    fixture.detectChanges();
    return { fixture, service, el: fixture.nativeElement as HTMLElement };
  }

  it('shows a player where to pay and lets them say they paid', () => {
    const { fixture, service, el } = create(base, { ...base, me: { claimedAt: '2026-11-21T10:00:00Z', confirmedAt: null } });
    expect(el.textContent).toContain('912 345 678');
    expect(el.textContent).toContain('1 de 3 pagos');
    const button = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Já paguei'))!;
    button.click();
    fixture.detectChanges();
    expect(service.claim).toHaveBeenCalledWith(903, true);
    expect(el.textContent).toContain('Falta o organizador confirmar');
  });

  it('marks everyone still unpaid in one go and undoes only those', () => {
    const players = [
      { username: 'ana', profilePicUrl: null, claimedAt: null, confirmedAt: null },
      { username: 'guest:7', displayName: 'Vasquinho', guest: true, profilePicUrl: null, claimedAt: null, confirmedAt: null },
      { username: 'rui', profilePicUrl: null, claimedAt: null, confirmedAt: '2026-11-21T10:00:00Z' }] as SessionPayments['players'];
    const organiser: SessionPayments = { ...base, organiser: true, me: null, playerCount: 3, confirmedCount: 1, players };
    const allPaid: SessionPayments = { ...organiser, confirmedCount: 3,
      players: players.map(p => ({ ...p, confirmedAt: p.confirmedAt ?? '2026-11-29T13:50:00Z' })) };
    const { fixture, service, el } = create(organiser, allPaid);
    const all = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Marcar todos como pago (2)'))!;
    all.click();
    fixture.detectChanges();
    expect(service.confirmMany).toHaveBeenCalledWith(903, ['ana', 'guest:7'], true);
    const undo = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Desfazer'))!;
    undo.click();
    expect(service.confirmMany).toHaveBeenCalledWith(903, ['ana', 'guest:7'], false);
  });

  it('shows the organiser everyone and confirms one player', () => {
    const organiser: SessionPayments = { ...base, organiser: true, me: null, method: 'IN_PERSON', mbwayPhone: null, players: [
      { username: 'ana', profilePicUrl: null, claimedAt: '2026-11-21T10:00:00Z', confirmedAt: null },
      { username: 'rui', profilePicUrl: null, claimedAt: null, confirmedAt: '2026-11-21T10:00:00Z' }] };
    const { service, el } = create(organiser);
    expect(el.textContent).toContain('Diz que pagou');
    expect(el.textContent).toContain('✅ Pago');
    const mark = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Marcar como pago'))!;
    mark.click();
    expect(service.confirm).toHaveBeenCalledWith(903, 'ana', true);
    const remind = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Lembrar quem falta'))!;
    remind.click();
    expect(service.remind).toHaveBeenCalledWith(903);
  });

  it('lets the organiser turn the automatic payment reminders off for this game', () => {
    const organiser: SessionPayments = { ...base, organiser: true, me: null, autoRemindersOff: false,
      players: [{ username: 'ana', profilePicUrl: null, claimedAt: null, confirmedAt: null }] };
    const { fixture, service, el } = create(organiser, { ...organiser, autoRemindersOff: true });
    const box = el.querySelector('.session-payments__auto input') as HTMLInputElement;
    expect(box.checked).toBeTrue();
    expect(el.textContent).toContain('Lembrar automaticamente quem falta pagar');
    box.click();
    fixture.detectChanges();
    expect(service.setAutoReminders).toHaveBeenCalledWith(903, true);
    expect((el.querySelector('.session-payments__auto input') as HTMLInputElement).checked).toBeFalse();
  });

  it('does not show the automatic reminders switch to players', () => {
    const { el } = create(base);
    expect(el.querySelector('.session-payments__auto')).toBeNull();
  });

  it('tells players to pay in person when the organiser chose that', () => {
    const { el } = create({ ...base, method: 'IN_PERSON', mbwayPhone: null });
    expect(el.textContent).toContain('ao organizador no dia do jogo');
    expect(el.textContent).not.toContain('Copiar número');
  });

  it('loads only once per session even if inputs are set again', () => {
    const { fixture, service } = create(base);
    fixture.componentRef.setInput('priceAmount', 5);
    fixture.detectChanges();
    expect(service.get).toHaveBeenCalledTimes(1);
  });
  it('offers organisers in-app payments only when they are available', () => {
    const organiser: SessionPayments = { ...base, organiser: true, me: null, method: 'IN_PERSON', mbwayPhone: null, players: [] };
    expect(create(organiser).el.textContent).not.toContain('Na app (MB WAY ou cartão)');
    TestBed.resetTestingModule();
    const { fixture, service, el } = create(organiser, { ...organiser, method: 'ONLINE' }, { available: true, connected: true, chargesEnabled: true });
    fixture.detectChanges();
    const online = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Na app (MB WAY ou cartão)'))!;
    online.click();
    expect(service.setMethod).toHaveBeenCalledWith(903, 'ONLINE', null);
  });

  it('asks organisers without a Stripe account to activate it first', () => {
    const organiser: SessionPayments = { ...base, organiser: true, me: null, method: null, mbwayPhone: null, players: [] };
    const { fixture, service, el } = create(organiser, undefined, { available: true, connected: false, chargesEnabled: false });
    fixture.detectChanges();
    Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Na app (MB WAY ou cartão)'))!.click();
    fixture.detectChanges();
    expect(service.setMethod).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Ativar pagamentos na app');
  });

  it('asks "Já pagaste?" after copying the MB WAY number', () => {
    const { fixture, service, el } = create(base);
    Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Copiar'))!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Já pagaste 4,00 € no MB WAY?');
    Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Sim, já paguei'))!.click();
    expect(service.claim).toHaveBeenCalledWith(903, true);
  });

  it('lets players pay in the app without a "Já paguei" button', () => {
    const { el } = create({ ...base, method: 'ONLINE', mbwayPhone: null });
    expect(el.textContent).toContain('Pagar 4,00 € na app');
    expect(el.textContent).not.toContain('Já paguei');
  });


  describe('in-app payments suggestion', () => {
    const unpaid = (n: number) => Array.from({ length: n }, (_, i) => ({ username: 'p' + i, profilePicUrl: null, claimedAt: null, confirmedAt: null })) as SessionPayments['players'];
    const chasing: SessionPayments = { ...base, organiser: true, me: null, playerCount: 4, confirmedCount: 0, players: unpaid(4), payOpensAt: '2026-01-01T10:00:00Z' };
    const available = { available: true, connected: false, chargesEnabled: false };
    afterEach(() => localStorage.removeItem(SessionPaymentsPanelComponent.NUDGE_KEY));

    it('suggests it to an organiser still chasing 3+ payments by hand, and hides it for 30 days on «Agora não»', () => {
      const { fixture, el } = create(chasing, undefined, available);
      expect(el.querySelector('.session-payments__nudge')?.textContent).toContain('Ainda faltam 4 pagamentos');
      expect(el.querySelector('.session-payments__nudge a')?.getAttribute('href')).toBe('/menu/edit-profile#online-payments-heading');
      Array.from(el.querySelectorAll<HTMLButtonElement>('.session-payments__nudge button')).find(b => b.textContent?.includes('Agora não'))!.dispatchEvent(new Event('click'));
      fixture.detectChanges();
      expect(el.querySelector('.session-payments__nudge')).toBeNull();
      expect(Number(localStorage.getItem(SessionPaymentsPanelComponent.NUDGE_KEY))).toBeGreaterThan(Date.now() + 29 * 86400000);
    });

    it('stays away when in-app payments are on, fewer than 3 owe, or payment has not opened', () => {
      expect(create(chasing, undefined, { ...available, chargesEnabled: true }).el.querySelector('.session-payments__nudge')).toBeNull();
      TestBed.resetTestingModule();
      expect(create({ ...chasing, confirmedCount: 2 }, undefined, available).el.querySelector('.session-payments__nudge')).toBeNull();
      TestBed.resetTestingModule();
      expect(create({ ...chasing, payOpensAt: '2999-01-01T10:00:00Z' }, undefined, available).el.querySelector('.session-payments__nudge')).toBeNull();
      TestBed.resetTestingModule();
      expect(create({ ...chasing, method: 'ONLINE' }, undefined, available).el.querySelector('.session-payments__nudge')).toBeNull();
    });
  });
});

import { PreviousUnpaidWarningComponent } from './previous-unpaid-warning.component';

describe('PreviousUnpaidWarningComponent', () => {
  it('lists who still owes the previous game', () => {
    const service = jasmine.createSpyObj<SessionPaymentService>('SessionPaymentService', ['previousUnpaid']);
    service.previousUnpaid.and.returnValue(of({ sessionId: 6, gameDate: null, sport: 'Futsal', unpaid: ['rui', 'bea'] }));
    TestBed.configureTestingModule({ imports: [PreviousUnpaidWarningComponent],
      providers: [{ provide: SessionPaymentService, useValue: service }, provideRouter([])] });
    const fixture = TestBed.createComponent(PreviousUnpaidWarningComponent);
    fixture.componentRef.setInput('sessionId', 7);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('rui, bea');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/menu/events/6');
  });

  it('stays hidden when nobody owes the previous game', () => {
    const service = jasmine.createSpyObj<SessionPaymentService>('SessionPaymentService', ['previousUnpaid']);
    service.previousUnpaid.and.returnValue(of({ sessionId: 6, gameDate: null, sport: 'Futsal', unpaid: [] }));
    TestBed.configureTestingModule({ imports: [PreviousUnpaidWarningComponent],
      providers: [{ provide: SessionPaymentService, useValue: service }, provideRouter([])] });
    const fixture = TestBed.createComponent(PreviousUnpaidWarningComponent);
    fixture.componentRef.setInput('sessionId', 7);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
  });

  it('starts closed for the organiser and opens on demand', () => {
    localStorage.setItem('jynlo:payments-open', '0');
    const fixture = TestBed.createComponent(SessionPaymentsPanelComponent);
    expect(fixture.componentInstance.expanded).toBeFalse();
    fixture.componentInstance.toggle();
    expect(fixture.componentInstance.expanded).toBeTrue();
    expect(localStorage.getItem('jynlo:payments-open')).toBe('1');
  });
});
