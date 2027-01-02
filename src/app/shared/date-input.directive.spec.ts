import { displayToIso, isoToDisplay, maskDigits } from './date-input.directive';

describe('dd/mm/aaaa date fields', () => {
  it('shows stored values in Portuguese order', () => {
    expect(isoToDisplay('2026-12-05', 'date')).toBe('05/12/2026');
    expect(isoToDisplay('2026-12-05T18:30:00', 'datetime-local')).toBe('05/12/2026 18:30');
    expect(isoToDisplay('', 'date')).toBe('');
  });
  it('adds the separators while typing digits', () => {
    expect(maskDigits('0512', 'date')).toBe('05/12');
    expect(maskDigits('051220261830', 'datetime-local')).toBe('05/12/2026 18:30');
    expect(maskDigits('05/12/2026 18:3', 'datetime-local')).toBe('05/12/2026 18:3');
  });
  it('only gives a value for a complete, real date', () => {
    expect(displayToIso('05/12/2026', 'date')).toBe('2026-12-05');
    expect(displayToIso('05/12/2026 18:30', 'datetime-local')).toBe('2026-12-05T18:30');
    expect(displayToIso('31/02/2026', 'date')).toBe('');
    expect(displayToIso('05/12/2026 25:00', 'datetime-local')).toBe('');
    expect(displayToIso('05/12', 'date')).toBe('');
    expect(displayToIso('2026-12-05T09:15', 'datetime-local')).toBe('2026-12-05T09:15');
  });
});

import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { JynloDateInputDirective } from './date-input.directive';

@Component({
  standalone: true,
  imports: [FormsModule, JynloDateInputDirective],
  template: '<label><input type="date" name="d" [(ngModel)]="day"></label>',
})
class DateHost { day = ''; }

describe('dd/mm/aaaa date fields on touch screens', () => {
  function render(coarse: boolean) {
    spyOn(window, 'matchMedia').and.returnValue({ matches: coarse } as MediaQueryList);
    TestBed.configureTestingModule({ imports: [DateHost] });
    const fixture = TestBed.createComponent(DateHost);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input[data-date-kind="date"]') as HTMLInputElement;
    // The calendar helper lives in <body> (see the directive), so it is never inside a transformed card.
    const proxies = document.body.querySelectorAll('.jynlo-date-picker-proxy');
    const proxy = proxies[proxies.length - 1] as HTMLInputElement & { showPicker: () => void };
    expect(proxy.parentElement).toBe(document.body);
    proxy.showPicker = jasmine.createSpy('showPicker');
    return { input, proxy };
  }

  it('opens the calendar from a tap anywhere and shows no number keyboard', () => {
    const { input, proxy } = render(true);
    expect(input.inputMode).toBe('none');
    input.dispatchEvent(new MouseEvent('click'));
    expect(proxy.showPicker).toHaveBeenCalled();
  });

  it('keeps typing on computers: a click on the text does not open the calendar', () => {
    const { input, proxy } = render(false);
    expect(input.inputMode).toBe('numeric');
    input.dispatchEvent(new MouseEvent('click', { clientX: 0 }));
    expect(proxy.showPicker).not.toHaveBeenCalled();
  });
});
