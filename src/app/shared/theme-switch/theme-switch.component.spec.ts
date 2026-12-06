import { TestBed } from '@angular/core/testing';
import { ThemeSwitchComponent } from './theme-switch.component';

describe('ThemeSwitchComponent', () => {
  let previous: string | null;
  beforeEach(() => { previous = localStorage.getItem('jynlo-theme'); });
  afterEach(() => {
    if (previous === null) localStorage.removeItem('jynlo-theme'); else localStorage.setItem('jynlo-theme', previous);
    document.documentElement.removeAttribute('data-theme');
  });

  it('offers Automático, Claro, Normal and Escuro and applies the choice right away', () => {
    const fixture = TestBed.configureTestingModule({ imports: [ThemeSwitchComponent] }).createComponent(ThemeSwitchComponent);
    fixture.detectChanges();
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')) as HTMLButtonElement[];
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Automático', 'Claro', 'Normal', 'Escuro']);
    buttons[3].click();
    fixture.detectChanges();
    expect(localStorage.getItem('jynlo-theme')).toBe('black');
    expect(document.documentElement.getAttribute('data-theme')).toBe('black');
    expect(buttons[3].getAttribute('aria-checked')).toBe('true');
  });
});
